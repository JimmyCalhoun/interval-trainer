import { frequencyForNote } from "./music.js";
import { PitchEstimator } from "./pitch.js?v=diagnostics-1";
import { loadOrgan, organSampleForNote, ORGAN_DURATION } from "./organ.js";

export function microphoneError(error) {
  if (error.name === "NotAllowedError" || error.name === "SecurityError") {
    return "Microphone access was blocked. Allow the microphone in your browser's site settings, then try again.";
  }
  if (error.name === "NotFoundError") return "No microphone was found. Connect a microphone, then try again.";
  if (error.name === "NotReadableError") return "The microphone is busy or unavailable. Check other apps and your audio input.";
  return `Audio could not start: ${error.message || error.name || "unknown error"}.`;
}

export class PracticeAudio {
  constructor(onPitch, onError, { tone = "organ" } = {}) {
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
    this.tone = tone;
    this.organ = null;
    this.loadController = null;
    this.frameCount = 0;
    this.frameObservedAt = null;
    this.frameTimestamp = null;
    this.rawRms = null;
    this.rawPeak = null;
    this.detectorOutcome = "not run";
    this.detectorRms = null;
    this.diagnosticError = null;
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
    if (this.tone === "organ") {
      this.loadController = new AbortController();
      const timeout = setTimeout(() => this.loadController.abort(new Error("Organ sample loading timed out")), 8000);
      try {
        this.organ = await loadOrgan(this.context, this.loadController.signal);
      } catch (error) {
        this.loadController.abort();
        if (this.stopped) return;
        throw new Error(`Organ samples could not be loaded: ${error.message}. Select Original tone and start again`);
      } finally {
        clearTimeout(timeout);
      }
    }
    if (this.stopped) return;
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
      try {
        this.analyser.getFloatTimeDomainData(this.samples);
        let energy = 0;
        let peak = 0;
        for (const value of this.samples) {
          energy += value * value;
          peak = Math.max(peak, Math.abs(value));
        }
        this.rawRms = Math.sqrt(energy / this.samples.length);
        this.rawPeak = peak;
        this.frameCount += 1;
        this.frameObservedAt = performance.now();
        this.frameTimestamp = time;
        const suppressed = time < this.suppressedUntil;
        const pitch = suppressed ? null : this.estimator.detect(this.samples, this.context.sampleRate);
        this.detectorOutcome = suppressed ? "playback suppressed" : this.estimator.diagnostics.reason;
        this.detectorRms = suppressed ? null : this.estimator.diagnostics.rms;
        this.onPitch(pitch, time);
      } catch (error) {
        this.diagnosticError = `${error.name}: ${error.message}`;
        throw error;
      }
    }
    if (!this.stopped) this.frame = requestAnimationFrame(this.tick);
  };

  getDiagnostics() {
    const track = this.stream?.getAudioTracks()[0];
    const settings = track?.getSettings?.() || {};
    return {
      contextState: this.context?.state ?? "not created",
      contextTime: this.context?.currentTime ?? null,
      sampleRate: this.context?.sampleRate ?? null,
      captureSampleRate: settings.sampleRate ?? null,
      channelCount: settings.channelCount ?? null,
      trackState: track?.readyState ?? "no track",
      trackEnabled: track?.enabled ?? null,
      trackMuted: track?.muted ?? null,
      rawRms: this.rawRms,
      rawPeak: this.rawPeak,
      detectorRms: this.detectorRms,
      detectorFloor: this.estimator.rmsThreshold,
      detectorOutcome: this.detectorOutcome,
      frameCount: this.frameCount,
      frameObservedAt: this.frameObservedAt,
      frameDeadlineDelta: this.frameTimestamp === null ? null : this.frameTimestamp - this.suppressedUntil,
      wallDeadlineDelta: performance.now() - this.suppressedUntil,
      error: this.diagnosticError,
      stopped: this.stopped,
    };
  }

  play(midi) {
    if (this.stopped || this.context?.state !== "running") {
      throw new Error("Audio is not running. Stop and start practice again.");
    }
    this.cancelNotes();
    const now = this.context.currentTime;
    let node;
    const organ = this.tone === "organ";
    if (organ) {
      if (!this.organ) throw new Error("Organ samples are not ready. Select Original tone or start again.");
      const sample = organSampleForNote(midi, this.organ);
      node = this.context.createBufferSource();
      node.buffer = sample.buffer;
      node.loop = true;
      node.loopStart = sample.loopStart;
      node.loopEnd = sample.loopEnd;
      node.playbackRate.value = frequencyForNote(midi) / sample.frequency;
    } else {
      node = this.context.createOscillator();
      node.type = "triangle";
      node.frequency.value = frequencyForNote(midi);
    }
    const gain = this.context.createGain();
    const level = organ ? 0.45 : 0.19;
    const duration = organ ? ORGAN_DURATION + 0.03 : 0.85;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + (organ ? 0.035 : 0.025));
    gain.gain.setValueAtTime(level, now + (organ ? ORGAN_DURATION - 0.2 : 0.60));
    gain.gain.exponentialRampToValueAtTime(0.001, now + (organ ? ORGAN_DURATION : 0.82));
    node.connect(gain);
    gain.connect(this.context.destination);
    const voice = { node, gain };
    this.voices.add(voice);
    node.onended = () => {
      node.disconnect();
      gain.disconnect();
      this.voices.delete(voice);
    };
    node.start(now);
    node.stop(now + duration);
    // Includes old analyser samples and a settling window for speaker bleed.
    this.suppressedUntil = performance.now() + (duration + 0.4) * 1000;
    return this.suppressedUntil;
  }

  cancelNotes(immediate = false) {
    for (const voice of this.voices) {
      const { node, gain } = voice;
      if (this.tone === "organ" && !immediate) {
        const now = this.context.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.012);
        node.stop(now + 0.015);
      } else {
        node.stop();
        node.disconnect();
        gain.disconnect();
        this.voices.delete(voice);
      }
    }
  }

  stop() {
    this.stopped = true;
    this.loadController?.abort();
    cancelAnimationFrame(this.frame);
    this.cancelNotes(true);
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
