import test from "node:test";
import assert from "node:assert/strict";
import { SONG_HINTS } from "../lib/hints.js";
import { DEFAULT_SETTINGS, INTERVALS, generateExercises } from "../lib/music.js";

test("every supported exercise has a directional song cue with reference links", () => {
  const exercises = generateExercises({
    ...DEFAULT_SETTINGS,
    lower: 36, upper: 84, direction: "both", quality: "both",
    intervals: INTERVALS.map((interval) => interval.id),
  });
  const covered = new Set();
  for (const exercise of exercises) {
    const direction = exercise.direction > 0 ? "above" : "below";
    const hint = SONG_HINTS[exercise.interval.id][direction];
    assert.ok(hint.song.trim() && hint.cue.trim());
    assert.ok(hint.sources.length);
    for (const source of hint.sources) assert.equal(new URL(source).protocol, "https:");
    covered.add(`${exercise.interval.id}:${direction}`);
  }
  assert.equal(covered.size, 24);
});

test("reversing an interval selects its opposite cue, including the opposite Fur Elise motion", () => {
  for (const hints of Object.values(SONG_HINTS)) {
    assert.notEqual(hints.above.cue, hints.below.cue);
  }
  assert.match(SONG_HINTS.m2.above.cue, /SECOND to THIRD/);
  assert.match(SONG_HINTS.m2.below.cue, /first two/);
  assert.match(SONG_HINTS.m6.above.cue, /AFTER the four-bar introduction/);
  assert.match(SONG_HINTS.m7.above.cue, /no middle note to skip/);
});
