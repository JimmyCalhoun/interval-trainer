export const ORGAN_DURATION = 2.6;
export const ORGAN_SAMPLES = [
  { file: "c3.wav", midi: 48, frequency: 130.76, loopStart: 0.8, loopEnd: 1.7715646258503401 },
  { file: "c4.wav", midi: 60, frequency: 262.08, loopStart: 0.8, loopEnd: 1.82281179138322 },
  { file: "c5.wav", midi: 72, frequency: 522.58, loopStart: 0.8, loopEnd: 1.8054875283446712 },
  { file: "c6.wav", midi: 84, frequency: 1047.20, loopStart: 0.8, loopEnd: 1.8407256235827665 },
];

export function organSampleForNote(midi, samples = ORGAN_SAMPLES) {
  return samples.reduce((nearest, sample) =>
    Math.abs(sample.midi - midi) < Math.abs(nearest.midi - midi) ? sample : nearest);
}

export async function loadOrgan(context, signal) {
  return Promise.all(ORGAN_SAMPLES.map(async (sample) => {
    const url = new URL(`../assets/organ/${sample.file}`, import.meta.url);
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`${sample.file}: HTTP ${response.status}`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (buffer.duration + 1 / buffer.sampleRate < sample.loopEnd) {
      throw new Error(`${sample.file}: sample is too short for its loop`);
    }
    return { ...sample, buffer, loopEnd: Math.min(sample.loopEnd, buffer.duration) };
  }));
}
