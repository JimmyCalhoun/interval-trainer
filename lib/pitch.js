// Based on harmony-trainer's analyser/autocorrelation approach. YIN's first
// normalized trough avoids choosing a louder harmonic; buffers are reused.
export class PitchEstimator {
  constructor({ minFrequency = 60, maxFrequency = 1200, rmsThreshold = 0.012 } = {}) {
    this.minFrequency = minFrequency;
    this.maxFrequency = maxFrequency;
    this.rmsThreshold = rmsThreshold;
    this.signal = new Float64Array(4096);
    this.difference = new Float64Array(1024);
    this.diagnostics = { reason: "not run", rms: null, frequency: null };
  }

  detect(samples, sampleRate) {
    const stride = Math.max(1, Math.floor(sampleRate / 12000));
    const length = Math.min(this.signal.length, Math.floor(samples.length / stride));
    const rate = sampleRate / stride;
    let mean = 0;
    let energy = 0;
    for (let i = 0; i < length; i += 1) {
      let sum = 0;
      for (let j = 0; j < stride; j += 1) sum += samples[i * stride + j];
      this.signal[i] = sum / stride;
      mean += this.signal[i];
    }
    mean /= length;
    for (let i = 0; i < length; i += 1) {
      this.signal[i] -= mean;
      energy += this.signal[i] ** 2;
    }
    const rms = Math.sqrt(energy / length);
    this.diagnostics.rms = rms;
    this.diagnostics.frequency = null;
    this.diagnostics.reason = "below noise floor";
    if (!Number.isFinite(rms) || rms < this.rmsThreshold) return null;
    this.diagnostics.reason = "no reliable periodicity";

    const maxLag = Math.min(Math.ceil(rate / this.minFrequency), Math.floor(length / 2), this.difference.length - 2);
    const minLag = Math.max(2, Math.floor(rate / this.maxFrequency));
    const window = length - maxLag;
    let cumulative = 0;
    this.difference[0] = 1;
    for (let lag = 1; lag <= maxLag + 1; lag += 1) {
      let difference = 0;
      for (let i = 0; i < window - 1; i += 1) {
        const delta = this.signal[i] - this.signal[i + lag];
        difference += delta * delta;
      }
      cumulative += difference;
      this.difference[lag] = cumulative > 0 ? difference * lag / cumulative : 1;
    }
    for (let lag = minLag; lag <= maxLag; lag += 1) {
      if (this.difference[lag] >= 0.15) continue;
      while (lag < maxLag && this.difference[lag + 1] < this.difference[lag]) lag += 1;
      const left = this.difference[lag - 1];
      const center = this.difference[lag];
      const right = this.difference[lag + 1];
      const denominator = 2 * (2 * center - right - left);
      const offset = denominator === 0 ? 0 : (right - left) / denominator;
      const frequency = rate / (lag + Math.max(-1, Math.min(1, offset)));
      this.diagnostics.frequency = frequency;
      if (frequency < this.minFrequency || frequency > this.maxFrequency) {
        this.diagnostics.reason = "outside frequency range";
        return null;
      }
      this.diagnostics.reason = "pitch detected";
      return { frequency, confidence: 1 - center, rms };
    }
    return null;
  }
}
