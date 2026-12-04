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
  transitionModes: { shotName: 'dissolve' | 'whip' | 'cut' },   // default: dissolve, every 3rd shot whip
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
OutputPass (ACES, sRGB) → grade (saturation 0.88, black lift). Transitions blend two chains (dissolve, or whip-zoom).

## Kit

| Function | Gives |
|---|---|
| `planet({day, night, clouds, radius, atmo, rim, halo, sun, tint, ambient, gain})` | `{group, spin(a), fade(o), u}` lit globe, city lights, rim + halo |
| `glow({color, size, opacity})` | additive sprite |
| `burst({count, color, speed, size, shell})` | `{object, set(f)}` shatter / explosion |
| `ring({radius, tube, color, opacity, dashes, fill, head})` | orbit/outline torus; `userData.u` uniforms |
| `pulse({points, radius, color, len, trail})` | `{object, set(f)}` light pulse along a path |
| `rod({length, radius, color})`, `arrow({length, color})` | axis lines, rays, arrows |
| `motes({count, box, color, size, rise})` | `{object, set(t)}` floating particles |
| `terrain`, `trees`, `sea` (`set(t, level, amp)`), `reef`, `skyline` | low-poly worlds |

Point sizes are authored for a 1080-wide frame (`VIEW.px` scales them), so preview and final match.
