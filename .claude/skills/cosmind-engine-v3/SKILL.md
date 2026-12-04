---
name: cosmind-engine-v3
description: Make a COSMIND "what would happen if…?" space short (9:16, ~61 s) with engine v3, matched to the competitor's measured format and checked by parity.py.
---

# COSMIND engine v3

Engine v3 lives in the private repo `EssadeqBillouche/cosmind-engine-v3`. It makes 60-second space shorts in the
competitor's exact format: navy stage, one-word white captions, blue chips, counters, the follow line, and a procedural
sound bed. Every render is measured against his numbers (`knowledge/competitor-baseline.json`). There is no
competitor-reference phase.

## 0 · Set up (every session)
1. Get the repo.
   - **Cloud session** (`add_repo` is present): `add_repo` with push access, then clone it.
   - **Local session**: `git clone git@github.com:EssadeqBillouche/cosmind-engine-v3.git`.
   - Already cloned: `git pull`.
2. Install the dependencies:
   ```bash
   npm install
   pip install playwright numpy scipy pillow opencv-python-headless pandas librosa --break-system-packages
   ```
   You also need `ffmpeg`. No Chrome? Run `python3 -m playwright install chromium`.
3. Read these, in order:
   - `knowledge/lessons.md` (all of it);
   - `knowledge/script-template.md`;
   - `pipeline/README.md`;
   - `engine/README.md`.
4. Find the video's state in `videos/<id>/video.json → phases` and `feedback.md`. Continue from the first phase that
   is not approved.

## 1 · Phases (stop at every gate)
00 idea → 01 script → 02 shots → 03 preview → 04 voice → 05 final → 06 publish kit → 07 retro.

`pipeline/README.md` has the work and the gate checklist for each phase. At every phase:
- If the producer sends a brief, save it verbatim to `videos/<id>/phases/<phase>.brief.md` and follow it.
- Log every reply verbatim in `feedback.md`.
- After approval, set the phase to `approved`, commit (with the session's attribution trailers) and push.

## 2 · How a video is written
A video is one file, `videos/<id>/video.js`, and its script **is** the timeline. Put markers right before the word
they fire on:
- `{shot:name}`
- `{title:TEXT}`
- `{chip:TEXT@x,y}`, or `{chip:-}` to hide it
- `{counter:id}`
- `{follow}`
- `{share}`
- `{sfx:impact|whoosh|riser}`
- `{beat:name}`

Each scene is `ctx => ({ scene, camera, update(lt, t) })`, built on `ctx.makeStage()` and the kit:
- `planet`
- `glow`
- `burst`
- `ring`
- `pulse`
- `rod`
- `arrow`
- `motes`
- `terrain`
- `trees`
- `sea`
- `reef`
- `skyline`

`update` must set everything from time alone (determinism). Position the camera first, then anything that faces it
(LV1).

Script template:
- a hook question in second 1;
- "Let me explain.";
- escalation with numbers;
- the follow line word for word at ~46 %: "By the way, this page is all about space, so if you're not into that,
  don't follow.";
- "But here's where things get interesting.";
- a closer (imagine, open fear, or share).

Length: 175–200 words at ~191 wpm, 61–63 s. Hedge in words, never in badges.

## 3 · Commands (repo root, `V=videos/<id>`)
| Task | Command |
|---|---|
| New video | `python3 tools/new_video.py <id> "<question>"` |
| Build + stills + contact sheet | `node tools/build.mjs $V && python3 tools/capture.py $V stills 0.5 8 20 33 && python3 tools/contact.py $V/out/stills` |
| Preview (bed only until the read exists) | `python3 tools/make.py $V` |
| Align the real ElevenLabs read | `python3 tools/voice.py align $V --wav <file>` (then check `voice/align.md`) |
| Final | `python3 tools/make.py $V --quality final` (≈ 10 min on 2 cores) |
| Parity report | `python3 tools/parity.py $V $V/out/<id>.mp4` → `$V/qa/parity.md` |

- Always look at a contact sheet (Read it) before presenting anything.
- Measure sharpness on the final, not the preview (LV4).
- Report parity as measured: IN / NEAR / OUT against his p10–p90 bands.
- Loudness target: −14 LUFS, ≤ −1 dBTP.

## 4 · Rules
- **Never generate a voice (VO2).** The read always comes from the producer's ElevenLabs voice; the engine only aligns it.
- **Parity first (D1).** v3 matches the competitor's look. Brand gold and the logo come later, only when the producer
  asks.
- **Real assets first (A1).** Keyword-first metadata (M1). Fit the voice to the picture when close (VO1).
- **Coding rules.** Never put a comment mid-line (LE7). Additive glows go above the surfaces behind them (LE8).
- **Delivery.** Keep every version the producer saw. Commit final MP4s. Frames, builds and WAVs are git-ignored.
