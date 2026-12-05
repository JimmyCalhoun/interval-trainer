import test from "node:test";
import assert from "node:assert/strict";
import {
  INTERVALS, DEFAULT_SETTINGS, STORAGE_KEY, normalizeSettings, loadSettings, saveSettings,
  activeIntervals, generateExercises, chooseExercise, frequencyForNote, centsFromTarget,
  midiForFrequency, noteName, HoldTracker,
} from "../lib/music.js";

test("all chromatic intervals have exact quality, distance, direction, and bounded notes", () => {
  const settings = { ...DEFAULT_SETTINGS, lower: 48, upper: 60, quality: "both", intervals: INTERVALS.map((item) => item.id) };
  const exercises = generateExercises(settings);
  assert.deepEqual([...new Set(exercises.map((item) => item.interval.semitones))].sort((a, b) => a - b),
    Array.from({ length: 12 }, (_, i) => i + 1));
  for (const exercise of exercises) {
    assert.ok(exercise.reference >= 48 && exercise.reference <= 60);
    assert.ok(exercise.target >= 48 && exercise.target <= 60);
    assert.equal(exercise.target - exercise.reference, exercise.direction * exercise.interval.semitones);
  }
  for (const [direction, sign] of [["above", 1], ["below", -1]]) {
    const directional = generateExercises({ ...settings, direction });
    assert.ok(directional.length > 0);
    assert.ok(directional.every((item) => item.direction === sign));
  }
});

test("major filter excludes only minor intervals and preserves perfect/tritone selections", () => {
  const settings = { ...DEFAULT_SETTINGS, intervals: INTERVALS.map((item) => item.id) };
  assert.deepEqual(activeIntervals(settings).map((item) => item.id), ["M2", "M3", "P4", "TT", "P5", "M6", "M7", "P8"]);
  assert.equal(activeIntervals({ ...settings, quality: "both" }).length, 12);
  assert.deepEqual(activeIntervals({ ...settings, intervals: ["P4", "P8"] }).map((item) => item.id), ["P4", "P8"]);
});

test("impossible configurations terminate and exact-fit octaves stay legal", () => {
  for (const input of [
    { lower: 60, upper: 48 }, { lower: 48, upper: 48 }, { intervals: [] },
    { lower: 48, upper: 59, intervals: ["P8"] },
  ]) assert.deepEqual(generateExercises({ ...DEFAULT_SETTINGS, ...input }), []);
  const octaves = generateExercises({ ...DEFAULT_SETTINGS, lower: 48, upper: 60, intervals: ["P8"] });
  assert.deepEqual(octaves.map(({ reference, target }) => [reference, target]), [[48, 60], [60, 48]]);
  assert.throws(() => chooseExercise([]), /No exercises/);
  assert.equal(chooseExercise([octaves[0]], octaves[0]), octaves[0]);
  assert.notEqual(chooseExercise(octaves, octaves[0]), octaves[0]);
});

test("C3 reference, major third E3 target, G3 singing guides lower without octave wrapping", () => {
  const exercise = generateExercises({ ...DEFAULT_SETTINGS, lower: 48, upper: 55, direction: "above", intervals: ["M3"] })[0];
  assert.equal(noteName(exercise.reference), "C3");
  assert.equal(noteName(exercise.target), "E3");
  assert.ok(Math.abs(centsFromTarget(frequencyForNote(55), exercise.target) - 300) < 1e-8);
  assert.ok(Math.abs(centsFromTarget(frequencyForNote(64), exercise.target) - 1200) < 1e-8);
  assert.ok(centsFromTarget(frequencyForNote(48), exercise.target) < 0);
  assert.equal(midiForFrequency(440), 69);
});

test("success needs 500ms continuously in tolerance; silence, excursions, and long frame gaps reset", () => {
  const hold = new HoldTracker();
  for (let time = 0; time <= 450; time += 50) assert.ok(hold.update(25, time) < 1);
  assert.equal(hold.update(-25, 500), 1);
  assert.equal(hold.update(null, 550), 0);
  assert.equal(hold.update(0, 600), 0);
  assert.equal(hold.update(26, 650), 0);
  assert.equal(hold.update(0, 700), 0);
  assert.equal(hold.update(0, 1000), 0);
  assert.equal(hold.update(NaN, 1050), 0);
  assert.equal(hold.update(0, 1100), 0);
  hold.reset();
  assert.equal(hold.update(0, 1150), 0);
});

test("saved settings survive round trips; malformed, stale, and blocked storage is safe", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  const settings = { ...DEFAULT_SETTINGS, lower: 40, upper: 70, direction: "below", quality: "both", intervals: ["m3", "P5"] };
  assert.equal(saveSettings(storage, settings), null);
  assert.deepEqual(loadSettings(storage).settings, settings);
  storage.setItem(STORAGE_KEY, "{bad json");
  assert.ok(loadSettings(storage).error);
  assert.deepEqual(loadSettings(storage).settings, normalizeSettings(null));
  const normalized = normalizeSettings({ lower: 900, upper: "60", direction: "sideways", quality: "minor", intervals: ["P4", "wrong", "P4"] });
  assert.equal(normalized.lower, DEFAULT_SETTINGS.lower);
  assert.equal(normalized.upper, DEFAULT_SETTINGS.upper);
  assert.equal(normalized.direction, "both");
  assert.equal(normalized.quality, "major");
  assert.deepEqual(normalized.intervals, ["P4"]);
  assert.equal(normalizeSettings({ tone: "invalid" }).tone, "organ");
  assert.equal(normalizeSettings({ tone: "original" }).tone, "original");
  assert.deepEqual(normalizeSettings({ intervals: [] }).intervals, []);
  const blocked = {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("blocked"); },
  };
  assert.ok(loadSettings(blocked).error);
  assert.ok(saveSettings(blocked, settings));
});
