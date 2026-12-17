# Changelog

## 3.1.0 — 2026-12-17 (frame review of 002, `videos/002-earth-had-rings/qa/frame-review.md`)
- planet: rim floor 0.18 → 0.03 and pow 2.6 → 3.6; halo night floor 0.30 → 0.06 plus a forward-scatter lobe (no more
  "glass marble"); ocean glint; warm terminator band; optional `pole` colour fades map and clouds at the poles.
- stage/main: `rise` transition (ground↔space through a haze veil, 0.5 s) and per-boundary `transitionLen`;
  `bandLuma()` caption-band probe.
- overlay: navy scrim behind the caption when the picture under it is bright; chip word-spacing.
- 002: ring shadow is a real (premultiplied) darkening and follows the ring's opacity/growth, city lights come on in
  it; ring shadow softened; ground ridges are rings around the observer (no card ends); shared cameras for
  equator → north → night and real → craters → rain → iceage; `sky` ground shot replaced by a space `skim` shot;
  span shot 22° off the pole; 3/4 key light; afterglow and star fade by Sun elevation; Sun goes behind the ring on
  "hide"; ground darkens under the eclipse; crater glows hidden past the limb; rubble 16 → 40 streaks; rock detail 1;
  closing shot tilts up to the arch. Preview parity: 37 IN · 3 NEAR · 3 OUT (same OUTs as preview v5), moving_px
  5.5 → 11.8, zoom NEAR → IN.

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
