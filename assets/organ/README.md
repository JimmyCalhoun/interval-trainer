# Organ samples

Four compact derivatives of **VSCO 2 Community Edition**, licensed **CC0 1.0 Universal**. The original license is included in `LICENSE.txt`.

Credit: **Simon Dalzell / Ivy Audio**, organ recording in winter 2015–16; **Versilian Studios LLC**, sample library distribution. The original `Keys/Organ/Info.txt` expressly grants redistribution and encourages these credits.

Source repository: https://github.com/sgossner/VSCO-2-CE

Pinned revision: `440300901dfe9275fd84e0b7763af1f8443ae62e`

Only these original quiet manual-register recordings were used:

| Local file | Original file | Root | Measured sustain frequency |
|---|---|---|---|
| c3.wav | NT5_Man3Quiet_134_rr1.wav | C3 | 130.76 Hz |
| c4.wav | NT5_Man3Quiet_146_rr1.wav | C4 | 262.08 Hz |
| c5.wav | NT5_Man3Quiet_158_rr1.wav | C5 | 522.58 Hz |
| c6.wav | NT5_Man3Quiet_170_rr1.wav | C6 | 1047.20 Hz |

The recorded C2 was reviewed but excluded because of its low signal/noise level. C2–B2 use C3 transposed downward; other notes use the closest sample root. Playback rate corrects the measured root frequency to equal temperament at A4 = 440 Hz.

Preparation trims 100ms from the onset, averages the stereo channels, low-pass filters before downsampling to 22050 Hz, removes DC, and normalizes levels without clipping. A waveform-matched wrap and baked 40ms crossfade allow sustained looping. Web Audio adds attack/release fades; replay cancels the previous organ voice with a short fade. No third-party adapted samples or runtime CDN are used.

`provenance.json` records original and derivative SHA-256 hashes, pinned source links, measured tuning, and exact loop points. With the four originals downloaded into a reviewed local directory, regenerate using Python's standard library:

```sh
python3 scripts/prepare-organ.py /path/to/reviewed-originals
```
