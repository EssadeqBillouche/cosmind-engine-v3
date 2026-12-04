# Lessons — engine v3

Rules carried from engine 1/2 (IDs kept so old notes still resolve), plus new v3 lessons. Every producer note that is a
general rule becomes a lesson here, with its source.

## Direction for v3 (producer, 2026-12-04)
- **D1 · Parity first.** v3 matches the competitor's look and format exactly (navy stage, white one-word captions, blue
  chips, his script template). Brand (gold, logo) is added later, after parity is proven. This overrides engine-2's
  brand rules B1 and B6 (gold captions) for v3 videos until the producer says otherwise.
- **D2 · No competitor-reference phase.** His numbers are in `knowledge/competitor-baseline.json`; every render is
  measured by `tools/parity.py`. A gap in parity is a bug to fix, not a style choice, unless the producer approves it.
- **D3 · Next step is to beat him.** Once parity holds, upgrades are judged by the same metrics plus the producer's eye.

- **VO2 · Never generate a voice in the engine** (producer, 2026-12-04: "never create voice in claude voice has it one ai
  delete it from the engine"). The read always comes from the producer's AI voice (ElevenLabs). Before it arrives,
  previews are timed at the script's wpm estimate and carry the sound bed only.

## Carried over
- **A1 · Real assets first.** If a clearly licensed asset is better than what we can build, use it (producer: "when every
  there is asset available online and u cant make better thant it use the assets"). **A2** style it in the channel
  look. **A3** GitHub raw/git and npm are reachable; Poly Haven, ambientCG, Sketchfab, NIH 3D are blocked here.
- **M1 · Metadata always keyword-first** (producer: "always kewyords").
- **VO1 · Fit the voice to the picture when close** (±12 % per phrase) instead of re-rendering.
- **V1** ElevenLabs v4 has no SSML breaks — pace with "…", line breaks, CAPS. **V5** "Cosmind" voice, stability 50,
  similarity 75. **V6** check the upload with ffprobe before aligning.
- **A2-audio · −14 LUFS, ≤ −1 dBTP**, two-pass loudnorm (tools/mix.py).
- **SC1 · Hedge in words, not badges. SC3** check every direction and sign in a diagram.
- **P1 · One phase at a time, stop at every gate. P2** keep every version the producer saw. **P4** log notes verbatim.
- **LE7 · Never put a comment in the middle of a line of code.** A `//` after the first statement silently disables the
  rest of the line. Comments go on their own line.
- **LE8 · Additive glows need a renderOrder above the surfaces behind them** (glows don't write depth).
- **LE4 · No MSAA on SwiftShader** (too slow); render targets have no samples.

## New in v3 (build of 001, 2026-12-04)
- **LV1 · Orient helpers after the camera moves.** `ring.lookAt(camera.position)` before `look(camera, …)` used the
  camera of whatever frame was rendered before, so a seek-based capture drew the ring edge-on at random. Always
  position the camera first, then anything that faces it.
- **LV2 · ACES crushes the red of dark navy to 0** (HSV saturation 255 everywhere). A display-space grade after
  OutputPass (saturation 0.88, black lift 0.014/0.012/0.008) brought saturation from 222 to the competitor's band
  without losing his near-black share. Bigger lifts (0.03) dropped the near-black share from 36 % to 8 %.
- **LV3 · Point sizes are in 1080-px units** (`VIEW.px`), or the final looks half as dense as the preview.
- **LV4 · Measure sharpness on the final, not the preview.** The 540-px preview scored Laplacian 118–125 (OUT); the
  1080-px final scored 181 (IN).
- **LV5 · Low-poly ground at night reads as a flat blue band.** Layered unlit silhouettes (`skyline()`) read clearly.
  Cross-sections (shore, tides) explain better than wide 3D landscapes.
- **LV6 · Coplanar faces z-fight** (water box face on the sand extrude face): offset one by a few mm.
- **LV7 · Camera pushes under ~6 %/s don't register as zoom** in the teardown metric; his 14 % zoom frames need a few
  real push-ins.
