# Changelog

## 3.0.1 — 2026-12-04
- Removed voice generation from the engine (producer: the voice always comes from the AI voice). `voice.py` only aligns
  the producer's read; previews without a read carry the bed only; `make.py --voice tts` replaced by `--align`.
- 001: placeholder read, its alignment and the MP4 with it removed; the MP4 is re-mixed bed-only, waiting for the read.

## 3.0.0 — 2026-12-04
- New engine, written from scratch. Script-as-timeline markers; per-shot scenes with two-chain transitions
  (dissolve, whip, cut); navy stage, bloom and display grade matched to the competitor; deterministic DOM overlay
  (one-word captions, title/label chips, counters, follow/share pills).
- Kit: planet, fx (glow, burst, ring, pulse, rod, arrow, motes), world (terrain, trees, sea, reef, skyline).
- Tools: build, capture (stills/frames/encode, parallel), contact, voice (pause-anchored aligner),
  bed (procedural sound design from the timeline), mix (ducking, dynamics, −14 LUFS), parity (teardown metrics vs his
  bands), baseline, make, new_video; teardown tools copied from the competitor analysis.
- Test video 001 "What would happen if the Moon suddenly disappeared?".
