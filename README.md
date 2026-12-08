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
- **Organ / Original tone** selects the reference and target sound. Organ is the audition default: sampled pipe organ sustains for 2.6 seconds, with smooth looping and fades. Original tone retains the previous triangle synth and its 0.85-second playback. Stop practice to switch; the choice is saved alongside your settings.
- Sing a steady vowel. Guidance uses the full pitch difference from the target, **not cents wrapped to the nearest note**. If C3 prompts a major third above (E3), singing G3 correctly says to sing lower.
- Hold within **±25 cents for 0.5 seconds continuously** to complete an interval. Silence, an out-of-tune frame, or a long gap resets the hold. The next reference plays automatically.
- Replay the reference, reveal the target by playing it, or skip. The target's note name is always visible. Playback and a short settling period cannot score; **headphones are strongly recommended** to prevent lingering speaker/room echo from being mistaken for singing.
- A prominent **song hint** appears automatically below the reference/target notes for every exercise, with its exact directional cue and linked references. It updates immediately with each new exercise and clears when you stop. These source-checked standard-melody cues are memory aids, not song recordings or a guarantee about embellished arrangements; transpose the cue mentally from the reference note. Unison means the same pitch and is not an exercise in this second-through-octave trainer.
- Settings are saved in this browser's `localStorage`. Blocked storage produces a visible notice; practice still works for the current visit. An impossible range/interval combination disables Start with an explanation.

Audio stays on your device: no recording, audio uploads, backend, analytics, external fonts, or runtime network dependencies. The microphone, animation loop, and audio context are released when stopping, leaving the page, or hiding the tab. Return to the tab and tap Start to resume. A pending browser permission prompt may need to be dismissed separately.

Organ samples are bundled with the app and loaded from the same origin, only when Organ is selected. Scoring stays disabled for the entire playback plus 0.4 seconds of settling. Load/decode errors are shown explicitly; select **Original tone** to recover, rather than silently substituting a sound. The four WAVs total about 320 KB. Original-source license, credits, processing details, hashes, and loop/tuning provenance are in [assets/organ](assets/organ/README.md). The recordings are freely reusable **CC0**, sourced directly from VSCO 2 Community Edition.

## Microphone notes

The analyser pipeline follows [harmony-trainer](https://github.com/JimmyCalhoun/harmony-trainer)'s Web Audio approach: unprocessed microphone input, 4096-sample frames, energy/periodicity rejection, and sub-sample pitch refinement. The detector here uses a downsampled YIN normalized difference with reusable buffers and runs at most 25 times/second, rather than calculating all autocorrelation lags on every animation frame.

The minimum processed RMS is **0.003** (previously 0.012) to accommodate quieter microphone input; periodicity and frequency checks remain unchanged. **Input too quiet** distinguishes input below that floor from **Pitch not clear**. Without an accepted pitch the meter is neutral and its fixed center/tolerance cues disappear, rather than looking in tune. The target note stays visible; sing comfortably, not louder to force detection.

This is a monophonic practice aid, not a medical/voice assessment tool. Quiet sustained singing works best. Noise, multiple voices, breathy sounds, missing fundamentals, and room echo can cause missed notes or octave errors. The supported exercise range is C2–C6; pitch detection accepts roughly 60–1200 Hz. Sing comfortably and stop if your voice hurts. Permission, unavailable-input, disconnected-device, and interrupted-audio errors are shown in the app.

Desktop Chromium is the primary target. Safari uses gesture-initiated audio startup, but actual iOS microphone/device behavior should be checked on an iPhone/iPad before relying on it. Automated synthetic signals cannot replace a real singing/headphone check.

## Checks

With Node.js 20+ (24 recommended):

```sh
npm run check
npm test
```

Tests use only Node's built-in runner. They cover legal exercise generation, all interval distances, quality/direction filtering, impossible settings, persistence failures, absolute target guidance, continuous hold timing, and synthetic pitch signals across the supported range at common sample rates.

Quiet-voice regressions cover C2–C6 at 44.1/48/96 kHz with modest noise, plus nonperiodic noise above the new input floor and unchanged playback exclusion. These controlled inputs do not establish performance with all real microphones or background sounds.

Organ checks additionally cover bundled asset hashes/loop boundaries, actual sample pitch across C2–C6 and loop wraps, extended playback suppression, explicit loading errors, canceled downloads/replay, and the unchanged Original tone fallback.

## On-device microphone diagnostics

Expand **Microphone diagnostics**, start practice, and sing after the reference ends. The panel reports raw RMS/peak, detector RMS and rejection reason, context/track state, sample rates/channels, frame count/age, and playback-gate deltas. It refreshes twice per second while expanded, independently of the pitch animation loop, so stalled frames remain visible. A stopped session retains only its numeric snapshot and stop reason, not audio samples.

For a phone listening failure, wait five seconds after the reference and share the panel values or a screenshot while singing, plus the exact iOS version. Increasing frames with zero input, weak input below the 0.003 detector floor, and strong input rejected for periodicity can be distinguished without guessing a fix. A negative frame gate delta means that frame was still excluded from scoring. Context/track state and last-stop reason help explain interrupted sessions. The panel only reports numeric state; it records/uploads no audio and exposes no device IDs.

## GitHub Pages

For branch-based hosting, select **Deploy from a branch → interval-trainer → / (root)** in repository **Settings → Pages**. The `.nojekyll` marker serves this static app and its bundled organ assets without Jekyll processing. Pushes to that source branch update the site; `main` does not need to change. Use the public HTTPS URL reported in Pages settings when testing microphone access on iOS.

Alternatively, the checked-in **Deploy static app to Pages** workflow is **manual-only**:

1. Choose **GitHub Actions** as the Pages source.
2. Run the workflow from the Actions tab. It checks the code and deploys the static app files, including organ assets.

All asset/module paths are relative and work under `/interval-trainer/`. No secrets need to be configured. Desktop preview checks do not constitute physical iOS microphone validation.

When publishing coupled module changes, update the release query keys in `index.html`, `app.js`, and `lib/audio.js` together so returning browsers do not mix new code with cached older modules.
