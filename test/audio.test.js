import test from "node:test";
import assert from "node:assert/strict";
import { PracticeAudio, microphoneError } from "../lib/audio.js";
import { frequencyForNote } from "../lib/music.js";

function installAudioMocks(getUserMedia, fetchSample = null) {
  const originals = new Map();
  const state = { contexts: [], frames: new Map(), nextFrame: 0 };
  const setGlobal = (name, value) => {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  };
  class Context {
    constructor() {
      this.state = "suspended";
      this.sampleRate = 48000;
      this.currentTime = 0;
      this.destination = {};
      this.nodes = [];
      state.contexts.push(this);
    }
    async resume() { this.state = "running"; }
    async close() { this.state = "closed"; }
    async decodeAudioData() { return { duration: 2, sampleRate: 48000 }; }
    createAnalyser() {
      return { fftSize: 0, getFloatTimeDomainData: (array) => array.fill(0) };
    }
    createMediaStreamSource() {
      this.source = { connect() {}, disconnect() { this.disconnected = true; } };
      return this.source;
    }
    createOscillator() {
      const node = {
        frequency: {}, connect() {}, start() {},
        stop(time) { this.stopped = true; this.stopTime = time; }, disconnect() { this.disconnected = true; },
      };
      this.nodes.push(node);
      return node;
    }
    createBufferSource() {
      const node = this.createOscillator();
      node.playbackRate = {};
      return node;
    }
    createGain() {
      return { gain: { value: 0.45, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} };
    }
  }
  setGlobal("isSecureContext", true);
  setGlobal("navigator", { mediaDevices: { getUserMedia } });
  setGlobal("AudioContext", Context);
  if (fetchSample) setGlobal("fetch", fetchSample);
  setGlobal("requestAnimationFrame", (fn) => { const id = ++state.nextFrame; state.frames.set(id, fn); return id; });
  setGlobal("cancelAnimationFrame", (id) => state.frames.delete(id));
  return {
    state,
    restore() {
      for (const [name, descriptor] of originals) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else delete globalThis[name];
      }
    },
  };
}

function fakeStream() {
  const track = { stopped: false, stop() { this.stopped = true; } };
  return { track, getTracks: () => [track], getAudioTracks: () => [track] };
}

test("start, replay suppression, and stop release microphone, frame loop, synth, and context", async () => {
  const stream = fakeStream();
  let constraints;
  const mocks = installAudioMocks(async (input) => { constraints = input; return stream; });
  try {
    const errors = [];
    const audio = new PracticeAudio(() => {}, (error) => errors.push(error), { tone: "original" });
    await audio.start();
    assert.deepEqual(constraints.audio, { echoCancellation: false, noiseSuppression: false, autoGainControl: false });
    assert.equal(mocks.state.frames.size, 1);
    const before = performance.now();
    audio.play(48);
    assert.ok(audio.suppressedUntil >= before + 1200);
    const [voice] = audio.voices;
    audio.stop();
    assert.equal(stream.track.stopped, true);
    assert.equal(audio.context.state, "closed");
    assert.equal(audio.source.disconnected, true);
    assert.equal(voice.node.type, "triangle");
    assert.equal(voice.node.frequency.value, frequencyForNote(48));
    assert.equal(voice.node.stopped, true);
    assert.equal(audio.voices.size, 0);
    assert.equal(mocks.state.frames.size, 0);
    assert.deepEqual(errors, []);
    audio.stop();
  } finally { mocks.restore(); }
});

test("stop during a pending permission request releases the eventual stream and never starts detection", async () => {
  const stream = fakeStream();
  let resolvePermission;
  let requested;
  const permissionRequested = new Promise((resolve) => { requested = resolve; });
  const mocks = installAudioMocks(() => {
    requested();
    return new Promise((resolve) => { resolvePermission = resolve; });
  });
  try {
    const audio = new PracticeAudio(() => assert.fail("Detection should not start"), () => {}, { tone: "original" });
    const starting = audio.start();
    await permissionRequested;
    audio.stop();
    resolvePermission(stream);
    await starting;
    assert.equal(stream.track.stopped, true);
    assert.equal(audio.context.state, "closed");
    assert.equal(mocks.state.frames.size, 0);
  } finally { mocks.restore(); }
});

test("microphone disconnection and context suspension are explicit failures", async () => {
  const stream = fakeStream();
  const mocks = installAudioMocks(async () => stream);
  try {
    const errors = [];
    const audio = new PracticeAudio(() => {}, (error) => errors.push(error), { tone: "original" });
    await audio.start();
    stream.track.onended();
    assert.match(errors[0], /disconnected/);
    audio.context.state = "suspended";
    audio.context.onstatechange();
    assert.match(errors[1], /interrupted/);
    audio.stop();
  } finally { mocks.restore(); }
});

test("permission, missing-device, busy-device, and unsupported-context errors are actionable", async () => {
  assert.match(microphoneError({ name: "NotAllowedError" }), /site settings/);
  assert.match(microphoneError({ name: "NotFoundError" }), /No microphone/);
  assert.match(microphoneError({ name: "NotReadableError" }), /busy/);
  const mocks = installAudioMocks(async () => { throw Object.assign(new Error("blocked"), { name: "NotAllowedError" }); });
  try {
    const audio = new PracticeAudio(() => {}, () => {}, { tone: "original" });
    await assert.rejects(audio.start(), { name: "NotAllowedError" });
    audio.stop();
    globalThis.isSecureContext = false;
    await assert.rejects(new PracticeAudio(() => {}, () => {}).start(), /HTTPS or localhost/);
  } finally { mocks.restore(); }
});

test("organ loads local assets, tunes and loops a sustained voice, suppresses scoring, and stops replay", async () => {
  const fetched = [];
  const mocks = installAudioMocks(async () => fakeStream(), async (url) => {
    fetched.push(url.pathname);
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
  });
  try {
    const audio = new PracticeAudio(() => {}, () => assert.fail("Unexpected audio error"));
    await audio.start();
    assert.equal(fetched.length, 4);
    assert.ok(fetched.every((path) => path.includes("/assets/organ/")));
    const before = performance.now();
    audio.play(52);
    const [voice] = audio.voices;
    assert.equal(voice.node.loop, true);
    assert.equal(voice.node.loopStart, 0.8);
    assert.ok(Math.abs(voice.node.playbackRate.value - frequencyForNote(52) / 130.76) < 1e-10);
    assert.equal(voice.node.stopTime, 2.63);
    assert.ok(audio.suppressedUntil >= before + 3000);
    audio.play(55);
    assert.equal(voice.node.stopTime, 0.015);
    voice.node.onended();
    assert.equal(audio.voices.size, 1);
    audio.stop();
    assert.equal(audio.voices.size, 0);
  } finally { mocks.restore(); }
});

test("failed organ loading is explicit and Original tone does not fetch samples", async () => {
  let requests = 0;
  const mocks = installAudioMocks(async () => fakeStream(), async () => {
    requests += 1;
    return { ok: false, status: 404 };
  });
  try {
    const organ = new PracticeAudio(() => {}, () => {});
    await assert.rejects(organ.start(), /HTTP 404.*Select Original tone/);
    assert.equal(organ.context.nodes.length, 0);
    organ.stop();
    const before = requests;
    const original = new PracticeAudio(() => {}, () => {}, { tone: "original" });
    await original.start();
    original.play(48);
    assert.equal(requests, before);
    assert.equal([...original.voices][0].node.stopTime, 0.85);
    original.stop();
  } finally { mocks.restore(); }
});

test("stop cancels pending organ downloads before a microphone or voice can start", async () => {
  let requested;
  let microphoneRequests = 0;
  const requestStarted = new Promise((resolve) => { requested = resolve; });
  const mocks = installAudioMocks(async () => { microphoneRequests += 1; return fakeStream(); }, async (_url, { signal }) => {
    requested();
    return new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    });
  });
  try {
    const audio = new PracticeAudio(() => assert.fail("Detection should not start"), () => {});
    const starting = audio.start();
    await requestStarted;
    audio.stop();
    await starting;
    assert.equal(microphoneRequests, 0);
    assert.equal(audio.context.state, "closed");
    assert.equal(audio.voices.size, 0);
  } finally { mocks.restore(); }
});

test("diagnostics distinguish weak input from quiet voiced capture and preserve playback exclusion", async () => {
  const stream = fakeStream();
  stream.track.enabled = true;
  stream.track.muted = false;
  stream.track.readyState = "live";
  stream.track.getSettings = () => ({ sampleRate: 48000, channelCount: 1, deviceId: "private-id" });
  const mocks = installAudioMocks(async () => stream);
  try {
    const pitches = [];
    const audio = new PracticeAudio((pitch) => pitches.push(pitch), () => {}, { tone: "original" });
    await audio.start();
    let amplitude = 0.002;
    audio.analyser.getFloatTimeDomainData = (array) => {
      for (let i = 0; i < array.length; i += 1) array[i] = amplitude * Math.sin(2 * Math.PI * 220 * i / 48000);
    };
    audio.tick(1000);
    const low = audio.getDiagnostics();
    assert.equal(low.trackState, "live");
    assert.equal(low.trackEnabled, true);
    assert.equal(low.trackMuted, false);
    assert.equal(low.channelCount, 1);
    assert.ok(low.rawRms > 0.0014 && low.rawRms < 0.0015);
    assert.ok(low.rawPeak > 0.00199);
    assert.equal(low.detectorOutcome, "below noise floor");
    assert.equal(pitches.at(-1), null);
    assert.equal(JSON.stringify(low).includes("private-id"), false);
    assert.equal(Object.values(low).some((value) => ArrayBuffer.isView(value)), false);
    amplitude = 0.005;
    audio.tick(1100);
    const quietVoice = audio.getDiagnostics();
    assert.equal(quietVoice.detectorOutcome, "pitch detected");
    assert.ok(quietVoice.detectorRms < 0.012);
    assert.ok(Math.abs(pitches.at(-1).frequency - 220) < 1);
    audio.suppressedUntil = 2000;
    audio.tick(1200);
    const gated = audio.getDiagnostics();
    assert.equal(gated.detectorOutcome, "playback suppressed");
    assert.equal(gated.frameDeadlineDelta, -800);
    assert.equal(gated.frameCount, quietVoice.frameCount + 1);
    stream.track.muted = true;
    assert.equal(audio.getDiagnostics().trackMuted, true);
    audio.stop();
  } finally { mocks.restore(); }
});

test("frame exceptions remain thrown and visible in diagnostics", async () => {
  const mocks = installAudioMocks(async () => fakeStream());
  try {
    const audio = new PracticeAudio(() => {}, () => {}, { tone: "original" });
    await audio.start();
    const frames = audio.getDiagnostics().frameCount;
    audio.analyser.getFloatTimeDomainData = () => { throw new Error("capture failed"); };
    assert.throws(() => audio.tick(2000), /capture failed/);
    assert.equal(audio.getDiagnostics().error, "Error: capture failed");
    assert.equal(audio.getDiagnostics().frameCount, frames);
    audio.stop();
  } finally { mocks.restore(); }
});
