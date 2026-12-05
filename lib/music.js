export const MIN_NOTE = 36;
export const MAX_NOTE = 84;
export const STORAGE_KEY = "interval-trainer.settings.v1";
export const INTERVALS = [
  { id: "m2", name: "Minor second", semitones: 1, quality: "minor" },
  { id: "M2", name: "Major second", semitones: 2, quality: "major" },
  { id: "m3", name: "Minor third", semitones: 3, quality: "minor" },
  { id: "M3", name: "Major third", semitones: 4, quality: "major" },
  { id: "P4", name: "Perfect fourth", semitones: 5, quality: "perfect" },
  { id: "TT", name: "Tritone (augmented fourth)", semitones: 6, quality: "neutral" },
  { id: "P5", name: "Perfect fifth", semitones: 7, quality: "perfect" },
  { id: "m6", name: "Minor sixth", semitones: 8, quality: "minor" },
  { id: "M6", name: "Major sixth", semitones: 9, quality: "major" },
  { id: "m7", name: "Minor seventh", semitones: 10, quality: "minor" },
  { id: "M7", name: "Major seventh", semitones: 11, quality: "major" },
  { id: "P8", name: "Perfect octave", semitones: 12, quality: "perfect" },
];
export const DEFAULT_SETTINGS = Object.freeze({
  lower: 48, upper: 72, direction: "both", quality: "major", tone: "organ",
  intervals: Object.freeze(["m2", "M2", "m3", "M3", "P4", "P5"]),
});

export function noteName(midi) {
  const names = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export function frequencyForNote(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function midiForFrequency(frequency) {
  return 69 + 12 * Math.log2(frequency / 440);
}

export function centsFromTarget(frequency, target) {
  return 1200 * Math.log2(frequency / frequencyForNote(target));
}

export function normalizeSettings(value) {
  const input = value && typeof value === "object" ? value : {};
  const validNote = (note) => Number.isInteger(note) && note >= MIN_NOTE && note <= MAX_NOTE;
  return {
    lower: validNote(input.lower) ? input.lower : DEFAULT_SETTINGS.lower,
    upper: validNote(input.upper) ? input.upper : DEFAULT_SETTINGS.upper,
    direction: ["above", "below", "both"].includes(input.direction) ? input.direction : DEFAULT_SETTINGS.direction,
    quality: ["major", "both"].includes(input.quality) ? input.quality : DEFAULT_SETTINGS.quality,
    tone: ["organ", "original"].includes(input.tone) ? input.tone : DEFAULT_SETTINGS.tone,
    intervals: Array.isArray(input.intervals)
      ? [...new Set(input.intervals.filter((id) => INTERVALS.some((interval) => interval.id === id)))]
      : [...DEFAULT_SETTINGS.intervals],
  };
}

export function loadSettings(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return { settings: normalizeSettings(raw ? JSON.parse(raw) : null), error: null };
  } catch {
    return {
      settings: normalizeSettings(null),
      error: "Saved settings could not be read. Defaults are in use; your browser may be blocking storage.",
    };
  }
}

export function saveSettings(storage, settings) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(settings));
    return null;
  } catch {
    return "Settings work for this visit, but could not be saved in this browser.";
  }
}

export function activeIntervals(settings) {
  return INTERVALS.filter((interval) =>
    settings.intervals.includes(interval.id) &&
    (settings.quality === "both" || interval.quality !== "minor"));
}

export function generateExercises(settings) {
  if (settings.lower > settings.upper) return [];
  const directions = settings.direction === "both" ? [1, -1] : [settings.direction === "above" ? 1 : -1];
  const exercises = [];
  for (const interval of activeIntervals(settings)) {
    for (const direction of directions) {
      for (let reference = settings.lower; reference <= settings.upper; reference += 1) {
        const target = reference + direction * interval.semitones;
        if (target >= settings.lower && target <= settings.upper) {
          exercises.push({ reference, target, interval, direction });
        }
      }
    }
  }
  return exercises;
}

// Equal weighting by interval/direction keeps short intervals from dominating.
export function chooseExercise(exercises, previous = null, random = Math.random) {
  const alternatives = exercises.filter((exercise) =>
    !previous || exercise.reference !== previous.reference || exercise.target !== previous.target);
  const choices = alternatives.length ? alternatives : exercises;
  if (!choices.length) throw new Error("No exercises fit the selected settings.");
  const groups = new Map();
  for (const exercise of choices) {
    const key = `${exercise.interval.id}:${exercise.direction}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(exercise);
  }
  const values = [...groups.values()];
  const group = values[Math.floor(random() * values.length)];
  return group[Math.floor(random() * group.length)];
}

export class HoldTracker {
  constructor(tolerance = 25, duration = 500, maxGap = 150) {
    this.tolerance = tolerance;
    this.duration = duration;
    this.maxGap = maxGap;
    this.reset();
  }

  reset() {
    this.since = null;
    this.last = null;
  }

  update(cents, time) {
    if (!Number.isFinite(cents) || Math.abs(cents) > this.tolerance) {
      this.reset();
      return 0;
    }
    if (this.last === null || time - this.last > this.maxGap || time < this.last) this.since = time;
    this.last = time;
    return Math.min(1, (time - this.since) / this.duration);
  }
}
