import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { PitchEstimator } from "../lib/pitch.js";
import { frequencyForNote, centsFromTarget } from "../lib/music.js";

function signal(frequency, sampleRate, { amplitude = 0.3, harmonic = false, detune = 0, noise = 0 } = {}) {
  let seed = 731;
  return Float32Array.from({ length: 4096 }, (_, index) => {
    const phase = 2 * Math.PI * frequency * 2 ** (detune / 1200) * index / sampleRate + 0.31;
    let value = amplitude * (Math.sin(phase) + (harmonic ? 1.4 * Math.sin(2 * phase) + 0.4 * Math.sin(3 * phase) : 0));
    if (noise) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      value += (seed / 2 ** 32 - 0.5) * noise * 2;
    }
    return value;
  });
}

test("quiet voiced input with modest noise stays tuned across C2–C6 at common sample rates", () => {
  const detector = new PitchEstimator();
  for (const sampleRate of [44100, 48000, 96000]) {
    for (let midi = 36; midi <= 84; midi += 1) {
      for (const harmonic of [false, true]) {
        const pitch = detector.detect(signal(frequencyForNote(midi), sampleRate, {
          amplitude: 0.005, harmonic, noise: 0.001,
        }), sampleRate);
        assert.ok(pitch, `Quiet note ${midi} at ${sampleRate}Hz, harmonic=${harmonic}`);
        assert.ok(pitch.rms < 0.012, "Fixture must be below the previous input floor");
        assert.ok(Math.abs(centsFromTarget(pitch.frequency, midi)) < 10);
      }
    }
  }
});

test("lower RMS floor still rejects nonperiodic noise above the input gate", () => {
  const detector = new PitchEstimator();
  for (const sampleRate of [44100, 48000, 96000]) {
    for (const amplitude of [0.02, 0.08]) {
      for (let seed = 1; seed <= 20; seed += 1) {
        let state = seed;
        const noise = Float32Array.from({ length: 4096 }, () => {
          state = (state * 1664525 + 1013904223) >>> 0;
          return (state / 2 ** 32 - 0.5) * amplitude * 2;
        });
        assert.equal(detector.detect(noise, sampleRate), null);
        assert.ok(detector.diagnostics.rms > detector.rmsThreshold);
        assert.equal(detector.diagnostics.reason, "no reliable periodicity");
      }
    }
  }
});

for (const sampleRate of [44100, 48000, 96000]) {
  test(`synthetic singing across C2–C6 at ${sampleRate}Hz, including strong harmonics`, () => {
    const detector = new PitchEstimator();
    for (let midi = 36; midi <= 84; midi += 1) {
      for (const harmonic of [false, true]) {
        const pitch = detector.detect(signal(frequencyForNote(midi), sampleRate, { harmonic }), sampleRate);
        assert.ok(pitch, `No pitch: ${midi}, harmonic=${harmonic}`);
        const cents = centsFromTarget(pitch.frequency, midi);
        assert.ok(Math.abs(cents) < 10, `Note ${midi}: ${cents.toFixed(2)} cents, harmonic=${harmonic}`);
      }
    }
  });
}

test("silence, DC offset, quiet input, and nonperiodic noise do not produce notes", () => {
  const detector = new PitchEstimator();
  assert.equal(detector.detect(new Float32Array(4096), 48000), null);
  assert.equal(detector.detect(new Float32Array(4096).fill(0.25), 48000), null);
  assert.equal(detector.detect(signal(220, 48000, { amplitude: 0.001 }), 48000), null);
  let seed = 1234;
  const noise = Float32Array.from({ length: 4096 }, () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 2 ** 32 - 0.5) * 0.5;
  });
  assert.equal(detector.detect(noise, 48000), null);
});

test("diagnostic rejection reasons distinguish quiet input, unreliable periodicity, and valid pitch", () => {
  const detector = new PitchEstimator();
  assert.equal(detector.detect(signal(220, 48000, { amplitude: 0.002 }), 48000), null);
  assert.equal(detector.diagnostics.reason, "below noise floor");
  assert.ok(detector.diagnostics.rms < detector.rmsThreshold);
  const samples = signal(220, 48000);
  const pitch = detector.detect(samples, 48000);
  assert.ok(pitch);
  assert.equal(detector.diagnostics.reason, "pitch detected");
  assert.equal(detector.diagnostics.frequency, pitch.frequency);
  let seed = 731;
  const noise = Float32Array.from({ length: 4096 }, () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 2 ** 32 - 0.5) * 0.5;
  });
  assert.equal(detector.detect(noise, 48000), null);
  assert.equal(detector.diagnostics.reason, "no reliable periodicity");
  assert.ok(detector.diagnostics.rms >= detector.rmsThreshold);
});

test("detuning remains absolute to the target, including wrong intervals/octaves", () => {
  const detector = new PitchEstimator();
  for (const [midi, detune, expected] of [[52, 18, 18], [52, -18, -18], [55, 0, 300], [64, 0, 1200]]) {
    const pitch = detector.detect(signal(frequencyForNote(midi), 48000, { detune, harmonic: true }), 48000);
    assert.ok(pitch);
    assert.ok(Math.abs(centsFromTarget(pitch.frequency, 52) - expected) < 5);
  }
});

test("detector reuses its work buffers over repeated frames", () => {
  const detector = new PitchEstimator();
  const buffers = [detector.signal, detector.difference];
  const samples = signal(130.81, 48000, { harmonic: true });
  const start = performance.now();
  for (let i = 0; i < 100; i += 1) assert.ok(detector.detect(samples, 48000));
  assert.equal(detector.signal, buffers[0]);
  assert.equal(detector.difference, buffers[1]);
  // Diagnostic only: a timing threshold here would be hardware-dependent.
  console.log(`Pitch detection: ${((performance.now() - start) / 100).toFixed(2)} ms/frame`);
});
