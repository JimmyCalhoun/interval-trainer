import { frequencyForNote } from "./music.js";
import { PitchEstimator } from "./pitch.js";

export function microphoneError(error) {
  if (error.name === "NotAllowedError" || error.name === "SecurityError") {
    return "Microphone access was blocked. Allow the microphone in your browser's site settings, then try again.";
  }
  if (error.name === "NotFoundError") return "No microphone was found. Connect a microphone, then try again.";
  if (error.name === "NotReadableError") return "The microphone is busy or unavailable. Check other apps and your audio input.";
  return `Audio could not start: ${error.message || error.name || "unknown error"}.`;
}

export class PracticeAudio {
  constructor(onPitch, onError) {
    this.onPitch = onPitch;
    this.onError = onError;
    this.estimator = new PitchEstimator();
    this.context = null;
    this.stream = null;
    this.frame = null;
    this.stopped = false;
    this.suppressedUntil = 0;
    this.voices = new Set();
    this.lastFrame = 0;
  }

  async start() {
    if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone practice requires HTTPS or localhost and a browser with microphone support");
    }
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContext) throw new Error("Web Audio is not supported by this browser");
    // Resume before the first await: Safari requires the original user gesture.
    this.context = new AudioContext();
    await this.context.resume();
    if (this.stopped) return;
    if (this.context.state !== "running") throw new Error("Audio is suspended; tap Start practice again");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    if (this.stopped) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    this.stream = stream;
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 4096;
    this.samples = new Float32Array(this.analyser.fftSize);
    this.source = this.context.createMediaStreamSource(stream);
    this.source.connect(this.analyser);
    stream.getAudioTracks().forEach((track) => {
      track.onended = () => {
        if (!this.stopped) this.onError("Microphone disconnected. Reconnect it and start practice again.");
      };
    });
    this.context.onstatechange = () => {
      if (!this.stopped && this.context.state !== "running") {
        this.onError("Audio was interrupted. Tap Start practice to resume.");
      }
    };
    this.tick();
  }

  tick = (time = performance.now()) => {
    if (this.stopped) return;
    if (time - this.lastFrame >= 40) {
      this.lastFrame = time;
      this.analyser.getFloatTimeDomainData(this.samples);
      const pitch = time < this.suppressedUntil
        ? null
        : this.estimator.detect(this.samples, this.context.sampleRate);
      this.onPitch(pitch, time);
    }
    if (!this.stopped) this.frame = requestAnimationFrame(this.tick);
  };

  play(midi) {
    if (this.stopped || this.context?.state !== "running") {
      throw new Error("Audio is not running. Stop and start practice again.");
    }
    this.cancelNotes();
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = frequencyForNote(midi);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.19, now + 0.025);
    gain.gain.setValueAtTime(0.19, now + 0.60);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    const voice = { oscillator, gain };
    this.voices.add(voice);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      this.voices.delete(voice);
    };
    oscillator.start(now);
    oscillator.stop(now + 0.85);
    // Includes old analyser samples and a settling window for speaker bleed.
    this.suppressedUntil = performance.now() + 1250;
    return this.suppressedUntil;
  }

  cancelNotes() {
    for (const { oscillator, gain } of this.voices) {
      oscillator.stop();
      oscillator.disconnect();
      gain.disconnect();
    }
    this.voices.clear();
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    this.cancelNotes();
    this.source?.disconnect();
    this.stream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    if (this.context && this.context.state !== "closed") {
      this.context.onstatechange = null;
      this.context.close().catch((error) => this.onError(`Audio cleanup failed: ${error.message}`));
    }
  }
}
