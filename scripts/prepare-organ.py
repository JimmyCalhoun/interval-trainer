"""Prepare the reviewed VSCO CC0 originals; uses only Python's standard library."""

import argparse
import array
import hashlib
import json
import math
from pathlib import Path
import sys
import wave

REVISION = "440300901dfe9275fd84e0b7763af1f8443ae62e"
SAMPLES = [
    ("c3", 134, 48, 130.76),
    ("c4", 146, 60, 262.08),
    ("c5", 158, 72, 522.58),
    ("c6", 170, 84, 1047.20),
]
RATE = 22050
LOOP_START = 17640
CROSSFADE = 882


def prepare(source_dir):
    output = Path(__file__).resolve().parents[1] / "assets" / "organ"
    output.mkdir(parents=True, exist_ok=True)
    metadata = []
    for name, number, midi, frequency in SAMPLES:
        filename = f"NT5_Man3Quiet_{number}_rr1.wav"
        source = source_dir / filename
        with wave.open(str(source), "rb") as original:
            if (original.getnchannels(), original.getsampwidth(), original.getframerate()) != (2, 2, 44100):
                raise ValueError(f"Unexpected source format: {filename}")
            pcm = array.array("h", original.readframes(original.getnframes()))
            if sys.byteorder != "little":
                pcm.byteswap()
        mono = [(pcm[i] + pcm[i + 1]) / 65536 for i in range(0, len(pcm), 2)]
        # A five-tap low-pass filter before 2:1 decimation, not raw sample skipping.
        signal = [
            sum(mono[i + j] * weight for j, weight in zip(range(-2, 3), (1, 4, 6, 4, 1))) / 16
            for i in range(4410, 4410 + 2 * 42000, 2)
        ]
        mean = sum(signal) / len(signal)
        signal = [value - mean for value in signal]
        rms = math.sqrt(sum(value * value for value in signal[RATE:]) / (len(signal) - RATE))
        level = min(0.24 / rms, 0.85 / max(abs(value) for value in signal))
        signal = [value * level for value in signal]
        # Match a short section before the wrap, then bake a 40ms crossfade.
        candidates = range(39000, 40600)
        loop_end = min(candidates, key=lambda end: sum(
            (signal[end - CROSSFADE + i] - signal[LOOP_START - CROSSFADE + i]) ** 2
            for i in range(0, CROSSFADE, 8)
        ))
        for i in range(CROSSFADE):
            mix = (i + 1) / CROSSFADE
            at = loop_end - CROSSFADE + i
            signal[at] = signal[at] * (1 - mix) + signal[LOOP_START - CROSSFADE + i] * mix
        signal = signal[:loop_end]
        encoded = array.array("h", [round(max(-1, min(1, value)) * 32767) for value in signal])
        if sys.byteorder != "little":
            encoded.byteswap()
        destination = output / f"{name}.wav"
        with wave.open(str(destination), "wb") as derivative:
            derivative.setnchannels(1)
            derivative.setsampwidth(2)
            derivative.setframerate(RATE)
            derivative.writeframes(encoded.tobytes())
        metadata.append({
            "file": destination.name,
            "midi": midi,
            "frequency": frequency,
            "loopStart": LOOP_START / RATE,
            "loopEnd": loop_end / RATE,
            "source": f"https://github.com/sgossner/VSCO-2-CE/blob/{REVISION}/Keys/Organ/Quiet/{filename}",
            "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
            "sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
        })
    (output / "provenance.json").write_text(json.dumps({
        "license": "CC0-1.0",
        "revision": REVISION,
        "credit": "Simon Dalzell / Ivy Audio; Versilian Studios LLC",
        "processing": "100ms onset trim, stereo to mono, low-pass 2:1 decimation, DC removal, level normalization, matched wrap and 40ms crossfade; PCM16 at 22050Hz",
        "samples": metadata,
    }, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metadata, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_dir", type=Path, help="Directory containing the four reviewed original WAV files")
    prepare(parser.parse_args().source_dir)
