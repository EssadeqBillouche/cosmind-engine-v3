# COSMIND engine v3

Engine v3 makes 60-second "what would happen if…?" space shorts (9:16) that match the measured format of the leading
competitor channel, then lets us build past it. The look, pacing, sound and script template come from the competitor
teardown (`knowledge/competitor-baseline.json`). Every render is measured against that baseline by `tools/parity.py`.

It replaces engine 1/2 (`cosmind-engine`) with a smaller runtime written from scratch. There is no competitor-reference
step: the competitor's numbers are built in.

## What a video is

One folder, one file: `videos/<id>/video.js`. Its **script is the timeline**. Markers sit right before the word they fire on:

```
{shot:hook}{title:WHAT IF THE MOON VANISHED?} What would happen if the Moon {shot:vanish}{sfx:impact} suddenly disappeared?
{shot:alone} Would we even survive it? Let me explain.
{shot:light}{counter:light} … that light takes about one point three seconds to reach us.
```

| Marker | Effect |
|---|---|
| `{shot:name}` | cut/dissolve to the scene `scenes.name` (runs until the next shot) |
| `{title:TEXT}` | big blue title chip at the top (holds 4 s) |
| `{chip:TEXT}` / `{chip:TEXT@x,y}` / `{chip:-}` | blue label chip (x, y in % of frame), lives for its shot; `-` hides |
| `{counter:id}` | big ticking number from `counters.id` (`from/to/format` or `values[]`, `dur`, `label`, `x/y`) |
| `{follow}` | "+ Follow" pill that gets tapped into "✓ Following" (put it on the follow line) |
| `{share}` | "Share" pill |
| `{sfx:impact\|whoosh\|riser}` | sound cue for the bed |
| `{beat:name}` | free cue a scene reads with `ctx.cue('beat', 'name')` |

Word times come from the aligned voice (`aligned.json`) or, before the voice exists, from an estimate at `wpm`.
The engine never generates a voice: the read always comes from the producer's AI voice (ElevenLabs). Until it
arrives, previews carry the sound bed only.
Captions are automatic: one word at a time, white Poppins ExtraBold with a drop shadow, at 70 % height.

## Commands

```bash
npm install && pip install playwright numpy scipy pillow opencv-python-headless pandas librosa --break-system-packages
V=videos/001-moon-disappears

node tools/build.mjs $V                                   # bundle → $V/build/index.html
python3 tools/capture.py $V stills 0.5 8 20 33            # stills (also refreshes build/timeline.json)
python3 tools/contact.py $V/out/stills                    # contact sheet
python3 tools/voice.py align $V --wav <elevenlabs.mp3>    # the producer's read → aligned.json (+ voice/align.md); rebuild after
python3 tools/capture.py $V frames [--quality final] --jobs 2
python3 tools/bed.py $V                                   # procedural sound bed from the timeline
python3 tools/mix.py $V                                   # voice + bed, ducking, −14 LUFS / −1.5 dBTP
python3 tools/capture.py $V encode [--quality final] --audio $V/audio/mix.wav --name <id>.mp4
python3 tools/parity.py $V $V/out/<id>.mp4                # measured against the competitor bands → $V/qa/parity.md
python3 tools/make.py $V [--quality final]                # all of the above after the voice, in order
python3 tools/new_video.py 002-slug "What would happen if …?"
```

Render speed on this 2-core box (SwiftShader, no GPU): preview 540×960 ≈ 2.7 min per minute of film, final 1080×1920
≈ 7.5 min.

## Layout

```
engine/runtime/   timeline (script → words, cues, shots) · stage (navy stage, bloom, grade, transitions) · overlay (captions,
                  chips, counters, pills) · main (boot, deterministic __seek) · rand (seeded random, easing, VIEW.px)
engine/kit/       planet (day/night/clouds/rim/halo) · fx (glow, burst, ring, pulse, rod, arrow, motes) ·
                  world (terrain, trees, sea, reef, skyline)
tools/            build · capture · contact · voice · bed · mix · parity · baseline · make · new_video · teardown/
knowledge/        competitor-baseline.json · competitor/ (teardown data) · lessons.md · script-template.md
pipeline/         README.md — the phases and their gates
videos/<id>/      video.js · video.json · feedback.md · aligned.json · voice/ · audio/ · qa/ · out/ (MP4s)
```

Engine contract and kit API: `engine/README.md`. Phases and gates: `pipeline/README.md`.
