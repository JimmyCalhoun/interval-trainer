# Interval Trainer

A static, browser-only singing trainer. Hear a reference note, sing the requested interval above or below it, and follow live higher/lower guidance to the target.

## Run locally

No dependencies, install step, API keys, or build step are needed. With Python 3 installed:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open **http://localhost:4173** in Chrome, Edge, or Safari. Microphone access requires **localhost or HTTPS**; opening `index.html` directly or using a plain-HTTP LAN address will not work. For a phone, use an HTTPS-hosted copy. Start practice with a tap/click and allow microphone access.

## Practice

- Choose your comfortable range, from C2 to C6. **Both reference and target** stay inside it. C4 is middle C; tuning is A4 = 440 Hz.
- Choose above, below, or both directions, independently of interval quality.
- **Major only / Major + minor** filters seconds, thirds, sixths, and sevenths. There is intentionally no minor-only mode. Individual checkboxes narrow the mix. Minor selections are remembered while hidden in major-only mode.
- Perfect fourth, perfect fifth, perfect octave, and tritone (augmented fourth) are separate choices. All twelve chromatic distances, one through twelve semitones, are available.
- Defaults focus on major seconds/thirds and perfect fourths/fifths, in both directions, between C3 and C5. Switching to both qualities also exposes the selected minor seconds/thirds.
- Sing a steady vowel. Guidance uses the full pitch difference from the target, **not cents wrapped to the nearest note**. If C3 prompts a major third above (E3), singing G3 correctly says to sing lower.
- Hold within **±25 cents for 0.5 seconds continuously** to complete an interval. Silence, an out-of-tune frame, or a long gap resets the hold. The next reference plays automatically.
- Replay the reference, reveal the target by playing it, or skip. The target's note name is always visible. Playback and a short settling period cannot score; **headphones are strongly recommended** to prevent lingering speaker/room echo from being mistaken for singing.
- Settings are saved in this browser's `localStorage`. Blocked storage produces a visible notice; practice still works for the current visit. An impossible range/interval combination disables Start with an explanation.

Audio stays on your device: no recording, audio uploads, backend, analytics, external fonts, or runtime network dependencies. The microphone, animation loop, and audio context are released when stopping, leaving the page, or hiding the tab. Return to the tab and tap Start to resume. A pending browser permission prompt may need to be dismissed separately.

## Microphone notes

The analyser pipeline follows [harmony-trainer](https://github.com/JimmyCalhoun/harmony-trainer)'s Web Audio approach: unprocessed microphone input, 4096-sample frames, energy/periodicity rejection, and sub-sample pitch refinement. The detector here uses a downsampled YIN normalized difference with reusable buffers and runs at most 25 times/second, rather than calculating all autocorrelation lags on every animation frame.

This is a monophonic practice aid, not a medical/voice assessment tool. Quiet sustained singing works best. Noise, multiple voices, breathy sounds, missing fundamentals, and room echo can cause missed notes or octave errors. The supported exercise range is C2–C6; pitch detection accepts roughly 60–1200 Hz. Sing comfortably and stop if your voice hurts. Permission, unavailable-input, disconnected-device, and interrupted-audio errors are shown in the app.

Desktop Chromium is the primary target. Safari uses gesture-initiated audio startup, but actual iOS microphone/device behavior should be checked on an iPhone/iPad before relying on it. Automated synthetic signals cannot replace a real singing/headphone check.

## Checks

With Node.js 20+ (24 recommended):

```sh
npm run check
npm test
```

Tests use only Node's built-in runner. They cover legal exercise generation, all interval distances, quality/direction filtering, impossible settings, persistence failures, absolute target guidance, continuous hold timing, and synthetic pitch signals across the supported range at common sample rates.

## GitHub Pages

The checked-in workflow is **manual-only**; local review does not publish or enable deployment. After reviewing and pushing the implementation yourself:

1. In repository **Settings → Pages**, choose **GitHub Actions** as the source.
2. Run **Deploy static app to Pages** from the Actions tab. It checks the code and deploys only the static app files.
3. Use the deployment URL reported by GitHub. All asset/module paths are relative, so a repository subpath works.

Subsequent deploys also require running the workflow explicitly. No secrets need to be configured.
