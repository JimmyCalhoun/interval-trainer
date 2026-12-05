import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { ORGAN_SAMPLES, organSampleForNote } from "../lib/organ.js";
import { frequencyForNote, centsFromTarget } from "../lib/music.js";
import { PitchEstimator } from "../lib/pitch.js";

const provenance = JSON.parse(await readFile(new URL("../assets/organ/provenance.json", import.meta.url)));
const waves = new Map();
for (const sample of ORGAN_SAMPLES) {
  const file = await readFile(new URL(`../assets/organ/${sample.file}`, import.meta.url));
  const data = file.subarray(44);
  const samples = Float32Array.from({ length: data.length / 2 }, (_, i) => data.readInt16LE(i * 2) / 32768);
  waves.set(sample.file, { file, samples, rate: file.readUInt32LE(24) });
}

test("prepared CC0 assets match their provenance and have valid smooth loop boundaries", () => {
  for (const sample of ORGAN_SAMPLES) {
    const { file, samples, rate } = waves.get(sample.file);
    const source = provenance.samples.find((item) => item.file === sample.file);
    assert.equal(createHash("sha256").update(file).digest("hex"), source.sha256);
    assert.equal(file.readUInt16LE(22), 1);
    assert.equal(file.readUInt16LE(34), 16);
    assert.equal(rate, 22050);
    assert.ok(sample.loopStart < sample.loopEnd && sample.loopEnd <= samples.length / rate);
    const first = Math.round(sample.loopStart * rate);
    // The baked tail leads into the natural sample preceding the loop start.
    assert.ok(Math.abs(samples.at(-1) - samples[first - 1]) <= 1 / 32768);
    assert.ok(samples.every((value) => Math.abs(value) <= 0.85));
  }
});

test("looped organ playback stays tuned across C2–C6, including transposition and wrap windows", () => {
  const detector = new PitchEstimator();
  const sampleRate = 48000;
  const frame = new Float32Array(4096);
  for (let midi = 36; midi <= 84; midi += 1) {
    const sample = organSampleForNote(midi);
    const { samples, rate } = waves.get(sample.file);
    const playbackRate = frequencyForNote(midi) / sample.frequency;
    const loopStart = Math.round(sample.loopStart * rate);
    const loopEnd = samples.length;
    for (const time of [0.6, 1.2, 1.8, 2.3]) {
      for (let i = 0; i < frame.length; i += 1) {
        let position = (time + i / sampleRate) * playbackRate * rate;
        if (position >= loopEnd) position = loopStart + (position - loopEnd) % (loopEnd - loopStart);
        const left = Math.floor(position);
        const right = left + 1 >= loopEnd ? loopStart : left + 1;
        frame[i] = 0.45 * (samples[left] + (samples[right] - samples[left]) * (position - left));
      }
      const pitch = detector.detect(frame, sampleRate);
      assert.ok(pitch, `No pitch for MIDI ${midi} at ${time}s`);
      assert.ok(Math.abs(centsFromTarget(pitch.frequency, midi)) < 12,
        `MIDI ${midi}, ${time}s: ${centsFromTarget(pitch.frequency, midi)} cents`);
    }
  }
});
