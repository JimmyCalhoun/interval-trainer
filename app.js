import {
  MIN_NOTE, MAX_NOTE, INTERVALS, loadSettings, saveSettings, noteName,
  midiForFrequency, centsFromTarget, generateExercises, chooseExercise, HoldTracker,
} from "./lib/music.js";
import { PracticeAudio, microphoneError } from "./lib/audio.js?v=quiet-voice-1";
import { SONG_HINTS } from "./lib/hints.js?v=song-hints-1";

const $ = (id) => document.getElementById(id);
// Accessing localStorage itself can throw in privacy-restricted contexts.
const storage = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};
const loaded = loadSettings(storage);
let settings = loaded.settings;
let exercises = [];
let exercise = null;
let audio = null;
let phase = "idle";
let sessionToken = 0;
let advanceTimer = null;
let completed = 0;
let lastGuidance = "";
let diagnosticTimer = null;
let lastDiagnostics = null;
let stopReason = "No session started";
const hold = new HoldTracker();
if (window.matchMedia("(max-width: 720px)").matches) $("settings-disclosure").open = false;

for (let note = MIN_NOTE; note <= MAX_NOTE; note += 1) {
  for (const id of ["lower", "upper"]) {
    const option = document.createElement("option");
    option.value = note;
    option.textContent = noteName(note);
    $(id).append(option);
  }
}
for (const interval of INTERVALS) {
  const label = document.createElement("label");
  label.className = "interval-choice";
  label.dataset.quality = interval.quality;
  const input = document.createElement("input");
  input.type = "checkbox";
  input.name = "interval";
  input.value = interval.id;
  const span = document.createElement("span");
  span.textContent = interval.name;
  const small = document.createElement("small");
  small.textContent = `${interval.semitones} semitone${interval.semitones === 1 ? "" : "s"}`;
  span.append(small);
  label.append(input, span);
  $("interval-options").append(label);
}

function showNotice(id, message) {
  $(id).textContent = message || "";
  $(id).hidden = !message;
}

function showStorageNotice(message) {
  showNotice("storage-message", message);
  $("saved-label").textContent = message ? "NOT SAVED" : "SAVED LOCALLY";
}

function renderSettings() {
  const direction = settings.direction === "both" ? "Both directions" : settings.direction === "above" ? "Above" : "Below";
  $("settings-summary").textContent = `${noteName(settings.lower)}–${noteName(settings.upper)} · ${direction} · ${settings.tone === "organ" ? "Organ" : "Original tone"}`;
  $("lower").value = settings.lower;
  $("upper").value = settings.upper;
  document.querySelectorAll('input[name="direction"]').forEach((input) => {
    input.checked = input.value === settings.direction;
  });
  document.querySelectorAll('input[name="quality"]').forEach((input) => {
    input.checked = input.value === settings.quality;
  });
  document.querySelectorAll('input[name="tone"]').forEach((input) => {
    input.checked = input.value === settings.tone;
  });
  document.querySelectorAll('input[name="interval"]').forEach((input) => {
    input.checked = settings.intervals.includes(input.value);
    input.closest("label").hidden = settings.quality === "major" &&
      INTERVALS.find((interval) => interval.id === input.value).quality === "minor";
  });
}

function updateConfiguration() {
  exercises = generateExercises(settings);
  let message;
  if (settings.lower > settings.upper) {
    message = "Lowest note must be below the highest note.";
  } else if (!exercises.length) {
    message = "No exercises fit. Select an interval or widen your range.";
  } else {
    const available = new Set(exercises.map((item) => item.interval.id));
    const unavailable = INTERVALS.filter((interval) =>
      settings.intervals.includes(interval.id) &&
      (settings.quality === "both" || interval.quality !== "minor") && !available.has(interval.id));
    message = `${exercises.length} note pair${exercises.length === 1 ? "" : "s"} ready.`;
    if (unavailable.length) message += ` Range too narrow for: ${unavailable.map((item) => item.name.toLowerCase()).join(", ")}.`;
  }
  $("config-message").textContent = message;
  $("config-message").classList.toggle("invalid", !exercises.length);
  $("start").disabled = !exercises.length || phase !== "idle";
}

function renderExercise() {
  const direction = exercise.direction > 0 ? "above" : "below";
  $("exercise-kicker").textContent = `Listen, then sing · ${settings.tone === "organ" ? "Organ" : "Original tone"}`;
  $("exercise-heading").textContent = `Sing a ${exercise.interval.name.toLowerCase()} ${direction}`;
  $("exercise-description").textContent = `From ${noteName(exercise.reference)}, find ${noteName(exercise.target)}. Hold it steady to move on.`;
  $("reference-note").textContent = noteName(exercise.reference);
  $("target-note").textContent = noteName(exercise.target);
  $("direction-arrow").textContent = exercise.direction > 0 ? "↗" : "↘";
  $("semitone-label").textContent = `${exercise.interval.semitones} SEMITONES`;
  renderHint();
}

function clearHint() {
  $("song-hint").hidden = true;
  $("song-hint").replaceChildren();
}

function renderHint() {
  const hint = SONG_HINTS[exercise.interval.id][exercise.direction > 0 ? "above" : "below"];
  const label = document.createElement("p");
  label.className = "eyebrow";
  label.textContent = `SONG HINT · ${exercise.interval.name} ${exercise.direction > 0 ? "up" : "down"}`;
  const title = document.createElement("h3");
  title.textContent = hint.song;
  const cue = document.createElement("p");
  cue.textContent = hint.cue;
  const sources = document.createElement("div");
  for (const [index, url] of hint.sources.entries()) {
    const source = document.createElement("a");
    source.textContent = `Reference ${index + 1}`;
    source.href = url;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    sources.append(source);
  }
  $("song-hint").replaceChildren(label, title, cue, sources);
  $("song-hint").hidden = false;
}

function setProgress(progress) {
  const percent = Math.round(progress * 100);
  $("hold-fill").style.width = `${percent}%`;
  $("hold-percent").textContent = `${percent}%`;
  $("hold-progress").setAttribute("aria-valuenow", percent);
}

function setGuidance(message) {
  // Avoid re-announcing an unchanged instruction on every audio frame.
  if (lastGuidance !== message) {
    $("guidance").textContent = message;
    lastGuidance = message;
  }
}

function clearPitch(message, caption, state = "idle") {
  hold.reset();
  setProgress(0);
  $("live-panel").dataset.state = state;
  $("detected-note").textContent = "—";
  $("frequency").textContent = "Waiting for your voice";
  $("needle").hidden = true;
  $("pitch-meter").dataset.hasPitch = "false";
  $("pitch-meter").setAttribute("aria-valuenow", "0");
  $("pitch-meter").setAttribute("aria-valuetext", "No pitch detected");
  setGuidance(message);
  $("cents").textContent = caption;
}

function setRunningControls(starting = false) {
  const active = phase !== "idle";
  $("settings-fields").disabled = active;
  $("start").hidden = active;
  $("stop").hidden = !active;
  for (const id of ["replay", "play-target", "skip"]) $(id).disabled = !active || starting;
  $("session-status").classList.toggle("active", active && !starting);
  $("session-status").lastChild.textContent = starting ? " Preparing audio…" : active ? " Practice in progress" : " Ready when you are";
  $("input-state").textContent = active ? starting ? "CONNECTING" : "LISTENING ON DEVICE" : "MICROPHONE OFF";
  $("transport-hint").textContent = active
    ? "Settings unlock when you stop. Headphones work best."
    : "Allow your microphone to get started.";
  updateConfiguration();
}

function renderDiagnostics() {
  const data = audio?.getDiagnostics() ?? lastDiagnostics;
  const lines = [`Session: ${phase} | visibility: ${document.visibilityState}`, `Last stop: ${stopReason}`];
  if (data) {
    const number = (value, digits = 0) => value === null || !Number.isFinite(value) ? "unavailable" : value.toFixed(digits);
    const boolean = (value) => value === null ? "unknown" : value ? "yes" : "no";
    const age = data.frameObservedAt === null ? null : performance.now() - data.frameObservedAt;
    lines.push(
      `${audio ? "Current" : "Stopped snapshot"} context: ${data.contextState} | audio clock: ${number(data.contextTime, 2)} s`,
      `Track: ${data.trackState} | enabled: ${boolean(data.trackEnabled)} | muted: ${boolean(data.trackMuted)}`,
      `Context rate: ${number(data.sampleRate)} Hz | capture rate: ${number(data.captureSampleRate)} Hz | channels: ${number(data.channelCount)}`,
      `Raw RMS: ${number(data.rawRms, 6)} | peak: ${number(data.rawPeak, 6)}`,
      `Detector RMS: ${number(data.detectorRms, 6)} | floor: ${number(data.detectorFloor, 6)}`,
      `Detector: ${data.detectorOutcome}`,
      `Frames: ${data.frameCount} | last frame age: ${number(age)} ms`,
      `Frame gate delta: ${number(data.frameDeadlineDelta)} ms | wall gate delta: ${number(data.wallDeadlineDelta)} ms`,
      `Frame error: ${data.error ?? "none"}`,
    );
  } else {
    lines.push("Start practice to collect numeric diagnostics.");
  }
  $("diagnostics-output").textContent = lines.join("\n");
}

function pollDiagnostics() {
  clearInterval(diagnosticTimer);
  diagnosticTimer = null;
  renderDiagnostics();
  if ($("diagnostics-panel").open) diagnosticTimer = setInterval(renderDiagnostics, 500);
}

function stopPractice(reason = "Stop button") {
  clearHint();
  stopReason = reason;
  sessionToken += 1;
  clearTimeout(advanceTimer);
  advanceTimer = null;
  const previousAudio = audio;
  audio = null;
  phase = "idle";
  previousAudio?.stop();
  if (previousAudio) lastDiagnostics = previousAudio.getDiagnostics();
  clearPitch("Ready for another?", "Start when you're comfortable");
  $("hold-label").textContent = "Hold within ±25 cents for 0.5 seconds";
  setRunningControls();
  renderDiagnostics();
}

function failAudio(message) {
  stopPractice(`Audio error: ${message}`);
  showNotice("audio-error", message);
}

function playNote(target = false) {
  if (!audio || !exercise) return;
  clearTimeout(advanceTimer);
  phase = "playing";
  clearPitch("Listen first", target ? "Target note playing" : "Reference note playing");
  $("input-state").textContent = "PLAYBACK · NOT SCORING";
  $("hold-label").textContent = "Hold within ±25 cents for 0.5 seconds";
  try {
    audio.play(target ? exercise.target : exercise.reference);
  } catch (error) {
    failAudio(microphoneError(error));
  }
}

function nextExercise() {
  exercise = chooseExercise(exercises, exercise);
  renderExercise();
  playNote();
}

function onPitch(pitch, time) {
  if (!audio || phase === "idle" || phase === "starting" || phase === "success") return;
  if (time < audio.suppressedUntil) return;
  phase = "listening";
  $("input-state").textContent = "LISTENING ON DEVICE";
  if (!pitch) {
    const quiet = audio.detectorOutcome === "below noise floor";
    clearPitch(
      quiet ? "Input too quiet" : "Pitch not clear",
      quiet ? "Sing comfortably near the mic" : "Use a steady vowel, like “ah”",
      "no-pitch",
    );
    return;
  }
  const cents = centsFromTarget(pitch.frequency, exercise.target);
  const progress = hold.update(cents, time);
  const tuned = Math.abs(cents) <= 25;
  $("live-panel").dataset.state = tuned ? "tuned" : cents < 0 ? "low" : "high";
  $("detected-note").textContent = noteName(Math.round(midiForFrequency(pitch.frequency)));
  $("frequency").textContent = `${pitch.frequency.toFixed(1)} Hz`;
  $("needle").hidden = false;
  $("pitch-meter").dataset.hasPitch = "true";
  $("needle").style.left = `${50 + Math.max(-600, Math.min(600, cents)) / 12}%`;
  $("pitch-meter").setAttribute("aria-valuenow", Math.round(Math.max(-600, Math.min(600, cents))));
  $("pitch-meter").setAttribute("aria-valuetext", `${Math.round(Math.abs(cents))} cents ${cents < 0 ? "below" : "above"} target`);
  setGuidance(tuned ? "Hold it steady" : cents < 0 ? "↑ Sing higher" : "↓ Sing lower");
  $("cents").textContent = tuned ? "You're on target" : `${Math.round(Math.abs(cents))} cents ${cents < 0 ? "below" : "above"} target`;
  setProgress(progress);
  if (progress === 1) {
    phase = "success";
    completed += 1;
    $("completed-count").textContent = completed;
    $("live-panel").dataset.state = "success";
    setGuidance("✓ You landed it!");
    $("cents").textContent = "Next interval coming up";
    $("hold-label").textContent = "Beautiful. Keep that feeling.";
    $("input-state").textContent = "INTERVAL COMPLETE";
    advanceTimer = setTimeout(nextExercise, 1100);
  }
}

$("settings-form").addEventListener("submit", (event) => event.preventDefault());
$("settings-form").addEventListener("change", () => {
  const form = new FormData($("settings-form"));
  settings = {
    lower: Number(form.get("lower")), upper: Number(form.get("upper")),
    direction: form.get("direction"), quality: form.get("quality"), tone: form.get("tone"),
    intervals: form.getAll("interval"),
  };
  showStorageNotice(saveSettings(storage, settings));
  renderSettings();
  updateConfiguration();
});

$("start").addEventListener("click", async () => {
  if (phase !== "idle" || !exercises.length) return;
  showNotice("audio-error", null);
  const token = ++sessionToken;
  phase = "starting";
  stopReason = "None since this start";
  lastDiagnostics = null;
  completed = 0;
  $("completed-count").textContent = "0";
  clearPitch("One moment…", settings.tone === "organ" ? "Loading organ, then requesting microphone" : "Allow microphone access in your browser");
  setRunningControls(true);
  const sessionAudio = new PracticeAudio(onPitch, failAudio, { tone: settings.tone });
  audio = sessionAudio;
  pollDiagnostics();
  try {
    await sessionAudio.start();
    if (token !== sessionToken) return;
    phase = "listening";
    setRunningControls();
    nextExercise();
  } catch (error) {
    if (token === sessionToken) failAudio(microphoneError(error));
  }
});
$("stop").addEventListener("click", () => stopPractice());
$("diagnostics-panel").addEventListener("toggle", pollDiagnostics);
$("replay").addEventListener("click", () => playNote());
$("play-target").addEventListener("click", () => playNote(true));
$("skip").addEventListener("click", nextExercise);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && phase !== "idle") {
    stopPractice("Tab became hidden");
    $("transport-hint").textContent = "Paused while away. Start again when you're ready.";
  }
});
window.addEventListener("pagehide", () => {
  stopPractice("Page hidden");
  clearInterval(diagnosticTimer);
  diagnosticTimer = null;
});
window.addEventListener("pageshow", pollDiagnostics);
renderSettings();
updateConfiguration();
showStorageNotice(loaded.error);
