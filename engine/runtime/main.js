// Runtime v3 entry: builds the timeline from the script, creates one shot per {shot:…} marker, and renders any
// time t deterministically. Exposes window.__seek(t), __duration, __fps, __ready for the capture tool.
import * as THREE from 'three';
import video from '@video/video.js';
import aligned from '@video/aligned.json';
import { buildTimeline } from './timeline.js';
import { createRenderer, makeStage, LOOK } from './stage.js';
import { createOverlay } from './overlay.js';
import { clamp, keys, smooth, easeInOut, mulberry32, VIEW } from './rand.js';

const params = new URLSearchParams(location.search);
const QUALITY = { preview: [540, 960], final: [1080, 1920] };
const [W, H] = QUALITY[params.get('quality') || 'preview'] || QUALITY.preview;
const FPS = 30;

async function boot() {
  const root = document.getElementById('root'); root.style.width = `${W}px`; root.style.height = `${H}px`;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; root.appendChild(canvas);
  VIEW.px = W / 1080;
  const tl = buildTimeline({ script: video.script, wpm: video.wpm ?? 185, aligned: aligned && aligned.words, tail: video.tail ?? 0.45 });
  const R = createRenderer({ width: W, height: H, canvas });
  const loader = new THREE.TextureLoader();
  const tex = async (url, srgb = true) => { const t = await loader.loadAsync(url); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const assets = video.load ? await video.load({ THREE, tex }) : {};
  const ctx = { THREE, assets, tl, W, H, aspect: W / H, makeStage, LOOK, keys, smooth, clamp, easeInOut, mulberry32,
    camera(fov = 40) { return new THREE.PerspectiveCamera(fov, W / H, 0.05, 2000); },
    cue: (type, arg) => tl.events.find(e => e.type === type && (arg == null || e.arg === arg))?.t ?? null };
  const shots = tl.shots.map(s => {
    const make = video.scenes[s.name];
    if (!make) throw new Error(`video.scenes has no '${s.name}'`);
    const inst = make({ ...ctx, shot: s });
    return { ...s, ...inst };
  });
  const overlay = createOverlay(root, { width: W, height: H });
  const TR = video.transition ?? 0.14;
  const modeOf = i => (video.transitionModes?.[shots[i].name]) ?? (i % 3 === 2 ? 'whip' : 'dissolve');
  // per-boundary length: video.transitionLen[name], else 0.5 s for 'rise', else the default
  const lenOf = i => video.transitionLen?.[shots[i].name] ?? (modeOf(i) === 'rise' ? 0.5 : TR);
  const update = (s, t) => s.update && s.update(t - s.t0, t);

  function render(t) {
    t = clamp(t, 0, tl.duration - 1e-4);
    const i = shots.findIndex(s => t >= s.t0 && t < s.t1);
    const cur = shots[i < 0 ? shots.length - 1 : i];
    const idx = shots.indexOf(cur);
    // transitions straddle each boundary: [b - len/2, b + len/2]
    let a = cur, b = null, mix = 0, mode = 'dissolve';
    if (idx > 0 && t < cur.t0 + lenOf(idx) / 2) { const L = lenOf(idx); a = shots[idx - 1]; b = cur; mix = (t - (cur.t0 - L / 2)) / L; mode = modeOf(idx); }
    else if (idx < shots.length - 1 && t > cur.t1 - lenOf(idx + 1) / 2) { const L = lenOf(idx + 1); b = shots[idx + 1]; mix = (t - (cur.t1 - L / 2)) / L; mode = modeOf(idx + 1); }
    if (b && mode === 'cut') { a = mix >= 0.5 ? b : a; b = null; }
    update(a, t); if (b) update(b, t);
    R.draw(a, b, clamp(mix), mode);
    overlay.update(t, tl, video, { capLuma: R.bandLuma() });
  }
  await document.fonts.ready;
  render(0);
  Object.assign(window, { __seek: t => { render(t); return true; }, __duration: tl.duration, __fps: FPS, __timeline: tl, __ready: true });
}
boot().catch(e => { console.error(e); window.__error = String(e && e.stack || e); });
