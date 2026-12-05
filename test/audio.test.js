import test from "node:test";
import assert from "node:assert/strict";
import { PracticeAudio, microphoneError } from "../lib/audio.js";

function installAudioMocks(getUserMedia) {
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
      state.contexts.push(this);
    }
    async resume() { this.state = "running"; }
    async close() { this.state = "closed"; }
    createAnalyser() {
      return { fftSize: 0, getFloatTimeDomainData: (array) => array.fill(0) };
    }
    createMediaStreamSource() {
      this.source = { connect() {}, disconnect() { this.disconnected = true; } };
      return this.source;
    }
    createOscillator() {
      return {
        frequency: {}, connect() {}, start() {},
        stop() { this.stopped = true; }, disconnect() { this.disconnected = true; },
      };
    }
    createGain() {
      return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} };
    }
  }
  setGlobal("isSecureContext", true);
  setGlobal("navigator", { mediaDevices: { getUserMedia } });
  setGlobal("AudioContext", Context);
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
    const audio = new PracticeAudio(() => {}, (error) => errors.push(error));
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
    assert.equal(voice.oscillator.stopped, true);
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
    const audio = new PracticeAudio(() => assert.fail("Detection should not start"), () => {});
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
    const audio = new PracticeAudio(() => {}, (error) => errors.push(error));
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
    const audio = new PracticeAudio(() => {}, () => {});
    await assert.rejects(audio.start(), { name: "NotAllowedError" });
    audio.stop();
    globalThis.isSecureContext = false;
    await assert.rejects(new PracticeAudio(() => {}, () => {}).start(), /HTTPS or localhost/);
  } finally { mocks.restore(); }
});
