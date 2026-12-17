# 002 "What if Earth had rings?": frame review (engine v3)

Date: 2026-12-17. This was a read-only review. No code was changed and nothing was rendered.

**Reviewers.** The cinematographer looked at framing, camera, continuity, depth and lighting. The competitive-analyst compared the look with `knowledge/competitor-baseline.json` and `qa/parity.md`. Both read all 19 stills and `contact.jpg`. The cinematographer also pulled frames from the mp4 just before and after each of the 17 cuts and at mid-shot.

**Parity context.** Almost every measured parity stat is already inside the competitor range. The gaps below are mostly about quality. The stats that sit at the edge of the range are:

| Stat | 002 | Competitor |
|---|---|---|
| First change | 3.2 s | median 1.4 s |
| First transition | 3.1 s | median 1.9 s |
| Zoom | 4.9 % | median 13.8 % |
| moving_px | 5.6 | median 9.4 |
| `numbers` | 15 | median 4 (OUT of range) |

## Top 10, ranked by impact on the viewer

### 1. The ring shadow on the globe looks like a pale, streaky glass band
- **Frames:** t034.50, t038.00, t000.00, t001.00, t046.00, t051.00
- **Effort:** M
- **What's wrong:** On "that ring casts a shadow" (t038.00), the biggest thing in frame is a translucent band of ring-texture stripes across the Earth. It reads as a smear or a rendering bug. The same band is already there at t000.00 and t001.00, before the ring has been revealed. `uShadow` defaults to 1 (`video.js:125`) while the ring's opacity is still 0.
- **Fix:**
  - Compute the ring shadow inside the `planet.js` fragment shader as a smooth, analytic ray-to-ring-plane term. It should multiply the day-side light only (about 35–50 % darker, 2–3 px soft edge), so city lights come on inside the band. That shows the "hides the Sun" idea on screen.
  - Make `uShadow` follow the ring's `uOpacity`/`uGrow`.
- **Check first:** The shell pass (`video.js:107-109`) already multiplies its colour by `1 - sh`. So find out whether the streaks come from the shell or from the ring drawing over the globe (see #2).

### 2. The ring does not sit in 3D around the globe
- **Frames:** t034.50, t038.00, t014.00, t023.00, t062.00
- **Effort:** M
- **What's wrong:**
  - The front arc of the ring never clearly crosses in front of the sphere. The ring looks pasted onto the planet.
  - The Earth's shadow on the ring is a hard, flat-black wedge (t014.00, t023.00, t062.00).
  - The atmosphere halo washes over the ring where the ring passes behind the limb (t034.50, bottom-left).
- **Fix:**
  - Split the ring draw: the back half before the globe, the front half after it (or depth-test the ring against the globe).
  - Give the planet-on-ring shadow a soft penumbra.
  - Set the halo's `renderOrder` below the ring, or clip the halo where the ring overlaps it.

### 3. The video jumps between ground and space 7 times, each time through a 0.14 s dissolve or whip
- **Frames:** cuts at 3.15, 6.28, 16.22, 29.13, 39.87, 43.49, 60.45
- **Example:** t038.00 (dark space) to t040.20 (white snow) in about 4 frames.
- **Effort:** L
- **What's wrong:** Each change resets the viewer's sense of where they are. The video never takes the viewer from one place to the other.
- **Fix:**
  1. Cut the number of changes. Drop the `sky` ground shot (3.15–6.28) and let the orbit carry that line. Open `cold` from the `shadow` orbit.
  2. For the changes that stay, add a `descend`/`ascend` transition kit to `stage.js`:
     - Raise the ground camera's `eye` along `up` from 0.3 to about 300, so the ground falls away and the ring flattens into its disk.
     - Hand off to the space shot at a matching pose and Sun direction.
     - Hide the seam behind a cloud-card layer streaming past the lens.

### 4. Shots in the same place are re-framed with jump cuts in new directions
- **Frames:**
  - Space: cuts at 48.87, 53.30, 55.57 (`real`, `craters`, `rain`, `iceage`), t046.00 to t059.50
  - Ground: cuts at 20.55 and 24.40 (`equator`, `north`, `night`), t019.00 to t027.00
- **Effort:** M
- **What's wrong:**
  - In space, the camera jumps from z 9.2 to 5.4 and back to 6.6, then flips from above the ring to below it. The continent swaps sides of the frame.
  - On the ground, the arch rises up-left at t023.00 and up-right at t027.00, a 180° reversal.
- **Fix:**
  - Add a shared camera to the runtime: `video.cameras = { name: { span:[t0,t1], pose(t) } }` in `main.js`. Each shot inside a span reads the same continuous pose.
  - Make the boundaries inside a span plain `'cut'`s, so only the words and chips change.
  - Space, 43.5–60.5: one slow orbit that drifts under the ring for the ice age.
  - Ground, 16.2–29.1: one camera that rises in `lat` with `yaw` held, and the Sun setting through `sunAt(h)`.
  - Ease (`ctx.easeInOut`) only at the start and end of a span. Cap pans at 6°/s: `north` currently pans about 18°/s.

### 5. The hook is late, and the ring (the promise of the video) is missing for 6 s
- **Frames:** t000.00, t001.00, t007.00
- **Effort:** S–M
- **What's wrong:** For 3 s the viewer sees a lone Earth, a stock pill title and the word "if". The ring first appears at 6.28. The first change comes at 3.2 s, against a competitor median of 1.4 s.
- **Fix:** Reveal the ring, or make a fast push-in to it, within about 1.5 s. Move the first look change to about 1.4 s (the baseline's hard cuts last 0.125 s). This fits with dropping `sky` in #3.

### 6. The ground is flat cards: hard ends, no depth, and an empty frame at the equator
- **Frames:** t019.00, t023.00, t027.00, t040.20, t042.50, t062.00, t063.50
- **Effort:** S for the curved ridges and the equator framing; M for haze and layering
- **What's wrong:**
  - `ridges()` builds flat planes 40 units wide facing south. Views turned off south show their cut-off ends as vertical cliffs in mid-frame (t023.00 x≈400, t042.50 x≈330/460, t063.50 x≈515).
  - At the equator the planes go edge-on. t019.00 is a thin vertical line on empty stars, the weakest image in the video.
  - The tree sprites are all the same, and there is no haze between the layers.
- **Fix:**
  - Bend each ridge into an arc around the observer (radius = |z|, at least ±120°), or turn the anchor to follow `yaw`.
  - Equator shot: start at `pitch` 10–15° with the horizon in frame, then tilt up to the line. Give the edge-on ring some glow so it reads as an object.
  - In `world.js`, give `trees()` 2–3 size layers and add an exponential navy distance haze.

### 7. Earth looks like a glass marble: an even, thick glow all round the disk and flat lighting
- **Frames:** t001.00, t031.00, t046.00, t054.50, t057.00, t059.50
- **Effort:** S for the rim and halo; M for the lighting
- **What's wrong:**
  - The rim has a floor of 0.18 (`planet.js:29`) and the halo a floor of 0.30 (`planet.js:38`). With bloom on top, every globe gets a white-blue band all round, the night side included.
  - The Sun sits roughly behind the camera, so the disks are near full phase with no terminator.
  - The ocean is near-black, and the ice-age land (t057.00, t059.50) is a flat tan cutout.
- **Fix:**
  - Rim floor to about 0.02, with `pow` raised from 2.6 to about 4.
  - Halo floor to about 0.05, with a forward-scatter lobe toward the Sun and a warm twilight band at the terminator.
  - Light the space shots three-quarter, with the Sun 60–100° off the camera.
  - In `planet.js`, add an ocean specular glint. Tint the ice-age land blue-grey and run it through the same day/night terminator.

### 8. The ground lighting does not follow the story
- **Frames:** t023.00, t027.00, t040.20, t042.50
- **Effort:** M
- **What's wrong:**
  - "After sunset" (t027.00) has the same navy sky as t023.00, with no afterglow.
  - `cold` has noon-white snow under a black starfield.
  - On "hide" (t040.20) the Sun is a small grey dot still clearly *above* the ring. It only goes behind the ring after the word is spoken.
- **Fix:**
  - In `skyShot`, add a horizon gradient driven by Sun elevation, warm on the sunset side.
  - Tie the ridge and snow `uTop`/`uRim` colours to the Sun's elevation and to how much of it the ring covers.
  - Retime `cold`'s `sun(lt)` so the Sun reaches the ring on "hide" (40.13).
  - Replace the dot with a `sunGlow` that has a real core and rays, or a soft star glow from `fx.js glow()`.

### 9. A black swirl at the north pole sits dead centre of the top-down shot
- **Frames:** t014.00; also the top of the globe at t034.50 and t038.00
- **Effort:** S
- **What's wrong:** The UV sphere pinches the day and cloud textures into a point at the pole. The top-down `span` shot puts that point in the middle of the frame, where it reads as a hole.
- **Fix:**
  - In `planet.js`, above |lat| ≈ 82°, blend the day map to a flat polar colour and fade the cloud alpha (`smoothstep` on `n.y`). Set texture `anisotropy`.
  - Shoot `span` about 20° off the pole axis (for example `look([0, 9.6, 3.4], …)`). That also gives the rings depth.
  - Centre the dashed 3,500 mi `ring()` callout on the planet. It is currently off-centre and crosses the ring.

### 10. Captions sit on the brightest part of the frame, and the overlay layer is cluttered
- **Frames:** t042.50, t059.50 (white words on snow or the ice cap), t007.00, t034.50, t038.00, t051.00; pills at t007.00 to t027.00; numbers at t014.00 and t051.00
- **Effort:** S
- **What's wrong:**
  - In about 8 of 19 frames, the caption band (y 0.62–0.72) holds the brightest pixels.
  - The same solid blue pill appears on nearly every shot.
  - `numbers` is OUT of the competitor range (15 vs a median of 4).
  - "21 IMPACT CRATERS" covers the top of the globe. The craters themselves are glow sprites that also show through from the far side of the globe (t051.00, left edge).
- **Fix:**
  - Frame the planet's limb and the ring above y 0.6, or move the planet up to y≈0.40.
  - In `overlay.js`, add a soft navy scrim when the luminance under the caption is above about 0.6.
  - Use pills on only 4–5 key shots, and animate them in with scale and fade.
  - Keep about 4 number callouts.
  - Glow kit: add a depth test against the globe, or cull far-side glows with `dot(n, view)`. Draw the impacts as `burst()`/`pulse()` with a shock ring.

## Also noted (below the top 10)

- **Effects look like flat sprites.**
  - Ice break-up (8.5): white brush strokes.
  - `rock` (10.6): a single flat-shaded icosahedron at detail 0 fills the caption area.
  - `rain` (t054.50): 2–3 thin streaks, one off the globe.
  - Fix: icosahedron detail 1 with vertex noise; 30–60 impact pulses. Effort M.
- **The ending repeats an earlier frame.** `close` at t062.00 and t063.50 is nearly the same image as t023.00, and nothing moves. Fix: tilt up to the arch, or end on an `ascend` to the ringed planet (see #3). Effort S.
- **Low motion energy in the planet shots** (t046.00 to t059.50). Zoom and moving_px sit at the low edge of the range. A shared orbit with an 8–12 % push (#4) fixes this. Effort S.
- **Grade.** The dark side of the globe has crushed blacks (t001.00, t014.00, t046.00). Fix: a 2–3 % black lift in the grade pass, a gentle vignette, and grain on the sky only. Effort S.
- **Chip placement.** The "Following" and "Share" chips (t031.00, t063.50) sit mid-frame over the subject. Move them to a fixed safe-area lane. Effort S.
- **Pill text.** The "AT THE EQUATOR" pill at t019.00 reads as "AT THEEQUATOR". The script has the space, so check the pill's word-spacing in `overlay.js`. Effort S.

## Do first (cheap, big wins)
#1 shadow band · #9 pole fix · #7 rim and halo floors · #6 curved ridges · #5 hook timing. Then #4 shared camera (M) and #3 descend/ascend transition (L).

## Status after the fixes (2026-12-17)

Preview: `out/002-earth-had-rings-fix-preview.mp4`. Parity: `qa/parity-fix-preview.md`. The approved final is untouched.

| # | Status |
|---|---|
| 1 | Done. The shell is premultiplied and darkens what is under it. The shadow follows ring opacity and growth, has softened stripes, and city lights come on inside it. |
| 2 | Partly done. The front ring arc now reads in front of the globe (t034.50) because the pale shell was the cause. The planet-on-ring shadow edge is unchanged. |
| 3 | Partly done. The `sky` ground shot is replaced by a space `skim` shot, so there are 5 jumps instead of 7. They use the new `rise` transition (0.5 s haze veil). A true continuous descend camera is not built. |
| 4 | Done. `groundRig` covers equator → north → night (pan 90° → 4°, at most about 7.5°/s). `oldRig` covers real → iceage: one orbit with punch-in cuts that drifts under the ring. |
| 5 | Done. The ring cut at 1.18 s is now a punch-in; first_transition 3.13 → 1.2 s. first_change_s is still 3.3 s, because the histogram metric looks at the top two-thirds of the frame, where the planet still dominates. |
| 6 | Done. Ridges are rings around the observer, and the equator shot opens on the horizon. Haze and tree layers are not done. |
| 7 | Done. Rim and halo floors lowered, 3/4 key light, ocean glint, terminator band. The ice-age land is tinted cooler; the texture itself is unchanged. |
| 8 | Done. Afterglow, stars fade by Sun elevation, the Sun is behind the ring on "hide", and the ground darkens with the eclipse. |
| 9 | Done. Pole fade on the map and clouds; span shot 22° off the pole. |
| 10 | Partly done. Luma-driven caption scrim, crater glows hidden past the limb, chip word-spacing. Pill and number counts are unchanged (script and competitor format). |
