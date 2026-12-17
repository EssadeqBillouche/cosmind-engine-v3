# Engine v3 — contract

## video.js

```js
export default {
  id, title,
  wpm: 190,                  // estimate until aligned.json exists
  script,                    // narration with markers (see README)
  counters: { id: { from, to, format(v, f), dur, ease: 'linear'|'out', label, x, y } | { values: [...], dur, label } },
  scenes: { name: ctx => ({ scene, camera, update(lt, t), bloom? }) },
  transition: 0.14,          // seconds, straddles each shot boundary
  transitionModes: { shotName: 'dissolve' | 'whip' | 'cut' | 'rise' },   // default: dissolve, every 3rd shot whip;
                             // 'rise' = ground↔space: push-in through a haze veil
  transitionLen: { shotName: seconds },                        // optional per boundary (default 0.5 for 'rise')
  async load({ THREE, tex }) { return { … } },                  // textures: import x from '@assets/…' then tex(x)
  captionsOff: t => false,   // optional
  tail: 0.45,                // seconds after the last word
};
```

`ctx` holds: `THREE, assets, tl, W, H, aspect, shot {name,t0,t1,index}, makeStage(scene, {aspect, focus, stars, seed}), LOOK,
camera(fov), cue(type, arg) → seconds | null, keys, smooth, clamp, easeInOut, mulberry32`.

`update(lt, t)` gets local and absolute time. It must set everything from time alone: the capture seeks to random
frames in parallel workers, so nothing may depend on the previous frame (see lesson LV1).

## Stage

`makeStage(scene)` adds the competitor's navy stage: a screen-space radial gradient (lighter behind the subject, near
black at the edges), a star field, a hemisphere fill, a warm key from upper-left front, and a blue rim. Returned
handles (`uniforms`, `key`, `rim`, `hemi`, `starMat`) let a shot dim or tint it.

Post chain per shot: RenderPass → UnrealBloom (0.55, r 0.45, threshold 0.72; per-shot `bloom` overrides strength) →
OutputPass (ACES, sRGB) → grade (saturation 0.88, black lift). Transitions blend two chains (dissolve, whip-zoom, or
rise: outgoing pushes in, incoming settles, through a streaming haze veil).

After each frame the stage measures the mean luma of the caption band (`bandLuma()`, one readPixels); the overlay
fades a soft navy scrim in behind the caption when that band is bright (luma ≈ 0.36 → 0.6).

**Shared cameras.** Shots that stay in one place should read one continuous pose from the absolute time `t` (passed
to `update(lt, t)`), so a cut inside the place changes only words and chips; see `groundRig`/`oldRig` in
`videos/002-earth-had-rings/video.js`. Keep pans ≤ 6–8°/s and ease only the ends of the span.

## Kit

| Function | Gives |
|---|---|
| `planet({day, night, clouds, radius, atmo, rim, halo, sun, tint, ambient, gain, rimFloor, rimPow, haloFloor, spec, twilight, pole})` | `{group, spin(a), fade(o), u}` lit globe, city lights, thin sun-weighted rim (floor 0.03, pow 3.6), halo with a dark night side (floor 0.06) and forward scatter, ocean glint, warm terminator; `pole: '#hex'` fades map + clouds to a flat colour at the poles (hides the UV pinch) |
| `poleFadeClouds(material)` | re-applies the cloud pole fade (after `material.clone()`) |
| `glow({color, size, opacity})` | additive sprite |
| `burst({count, color, speed, size, shell})` | `{object, set(f)}` shatter / explosion |
| `ring({radius, tube, color, opacity, dashes, fill, head})` | orbit/outline torus; `userData.u` uniforms |
| `pulse({points, radius, color, len, trail})` | `{object, set(f)}` light pulse along a path |
| `rod({length, radius, color})`, `arrow({length, color})` | axis lines, rays, arrows |
| `motes({count, box, color, size, rise})` | `{object, set(t)}` floating particles |
| `terrain`, `trees`, `sea` (`set(t, level, amp)`), `reef`, `skyline` | low-poly worlds |

Point sizes are authored for a 1080-wide frame (`VIEW.px` scales them), so preview and final match.
