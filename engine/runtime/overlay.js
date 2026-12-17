// Overlay v3: the UI layer over the 3D, in the competitor's format. Everything is a DOM element whose state is set
// from the frame time only (no CSS animations, no timers), so a captured frame is fully deterministic.
//   caption  one word at a time, white Poppins ExtraBold with a soft shadow, centred at 70 % height, pops in
//   title    blue chip with an offset shadow near the top (the question / topic of the video)
//   chip     smaller blue label chips: {chip:TEXT} or {chip:TEXT@x,y} (x,y in % of the frame), {chip:-} hides
//   counter  big ticking numbers with a small label: {counter:id} using video.counters[id]
//   scrim    soft navy backing behind the caption, only when the picture under it is bright (capLuma from the stage)
//   follow   "+ Follow" pill that gets tapped and turns into "✓ Following"; share: "Share" pill
import { clamp, easeOut, smooth } from './rand.js';

const CSS = `
  #ov { position:absolute; inset:0; pointer-events:none; font-family:'Poppins', sans-serif; color:#fff; overflow:hidden; }
  #ov .cap { position:absolute; left:0; right:0; top:70%; transform-origin:50% 50%; text-align:center; font-weight:800; font-size:var(--cap);
    letter-spacing:0.005em; line-height:1; text-shadow:0 0.06em 0.18em rgba(0,0,0,.62), 0 0 0.04em rgba(0,0,0,.9); white-space:nowrap; }
  #ov .scrim { position:absolute; left:8%; right:8%; top:calc(70% + var(--cap) * 0.5); height:calc(var(--cap) * 2.3); transform:translateY(-50%); border-radius:50%;
    background:radial-gradient(closest-side, rgba(4,10,34,.62), rgba(4,10,34,.38) 55%, rgba(4,10,34,0)); }
  #ov .chip { position:absolute; transform:translate(-50%,-50%); background:#2d6cdf; color:#fff; font-weight:800; text-transform:uppercase;
    font-size:var(--chip); padding:0.28em 0.62em 0.24em; border-radius:0.28em; letter-spacing:0.02em; word-spacing:0.14em; white-space:nowrap;
    box-shadow:0.14em 0.16em 0 rgba(3,8,30,.85); }
  #ov .chip.title { font-size:var(--title); }
  #ov .counter { position:absolute; transform:translate(-50%,-50%); text-align:center; font-weight:800; text-shadow:0 0.05em 0.2em rgba(0,0,0,.6); }
  #ov .counter .n { font-size:var(--num); line-height:1; font-variant-numeric:tabular-nums; }
  #ov .counter .l { font-size:var(--chip); font-weight:700; opacity:.85; letter-spacing:0.08em; text-transform:uppercase; margin-top:0.2em; }
  #ov .pill { position:absolute; left:50%; transform:translate(-50%,-50%); background:#fff; color:#0b1020; font-weight:700; font-size:var(--pill);
    padding:0.42em 1.05em; border-radius:999px; box-shadow:0 0.15em 0.6em rgba(0,0,0,.35); white-space:nowrap; }
  #ov .pill.done { background:rgba(255,255,255,.22); color:#fff; box-shadow:none; border:0.06em solid rgba(255,255,255,.55); }
`;

export function createOverlay(root, { width, height }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const ov = document.createElement('div'); ov.id = 'ov'; root.appendChild(ov);
  const k = width / 1080;
  ov.style.setProperty('--cap', `${78 * k}px`); ov.style.setProperty('--chip', `${34 * k}px`); ov.style.setProperty('--title', `${44 * k}px`);
  ov.style.setProperty('--num', `${118 * k}px`); ov.style.setProperty('--pill', `${40 * k}px`);
  const el = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; ov.appendChild(e); return e; };
  const scrim = el('scrim'); const cap = el('cap'); const pool = new Map();
  const get = (key, cls) => { if (!pool.has(key)) pool.set(key, el(cls)); return pool.get(key); };
  return {
    update(t, tl, video, { capLuma = 0 } = {}) {
      // --- caption: the word being spoken (held through short gaps, hidden in long pauses)
      let w = null;
      for (const x of tl.words) { if (x.t0 <= t + 1e-6) w = x; else break; }
      const showCap = w && t < Math.max(w.t1 + 0.35, w.t0 + 0.2) && !(video.captionsOff && video.captionsOff(t));
      cap.style.display = showCap ? '' : 'none';
      scrim.style.opacity = String(showCap ? smooth(0.36, 0.6, capLuma) : 0);
      if (showCap) {
        cap.textContent = w.text.replace(/[{}]/g, '');
        const p = easeOut((t - w.t0) / 0.09);
        cap.style.transform = `scale(${0.82 + 0.18 * p})`; cap.style.opacity = String(clamp(p * 1.6));
      }
      // --- title + chips: latest chip cue wins until hidden or the shot ends
      const seen = new Set();
      const chipEv = tl.events.filter(e => (e.type === 'chip' || e.type === 'title') && e.t <= t);
      const shot = tl.shots.find(s => t >= s.t0 && t < s.t1) || tl.shots.at(-1);
      const live = {};
      for (const e of chipEv) {
        const slot = e.type === 'title' ? 'title' : 'chip';
        if (e.arg === '-') { delete live[slot]; continue; }
        live[slot] = e;
      }
      for (const [slot, e] of Object.entries(live)) {
        const hold = e.type === 'title' ? 4.0 : 99;
        if (e.t < shot.t0 - 0.01 && slot === 'chip') continue;      // chips belong to their shot
        if (t > e.t + hold) continue;
        const [text, posRaw] = e.arg.split('@'); const [px, py] = (posRaw || (slot === 'title' ? '50,13' : '50,20')).split(',').map(Number);
        const node = get(`${slot}`, `chip ${slot === 'title' ? 'title' : ''}`); seen.add(node);
        node.textContent = text; node.style.left = `${px}%`; node.style.top = `${py}%`;
        const a = easeOut((t - e.t) / 0.14), out = e.type === 'title' ? 1 - smooth(e.t + hold - 0.25, e.t + hold, t) : 1;
        node.style.opacity = String(a * out); node.style.transform = `translate(-50%,-50%) scale(${0.7 + 0.3 * a})`;
      }
      // --- counters
      for (const e of tl.events.filter(x => x.type === 'counter' && x.t <= t)) {
        const c = video.counters?.[e.arg]; if (!c) continue;
        const end = c.untilCue ? (tl.events.find(x => x.type === 'beat' && x.arg === c.untilCue)?.t ?? e.t + 2) : e.t + (c.dur ?? 2);
        const stop = c.hideAt ? (tl.events.find(x => x.type === 'beat' && x.arg === c.hideAt)?.t ?? 1e9) : (tl.shots.find(s => e.t >= s.t0 && e.t < s.t1)?.t1 ?? 1e9);
        if (t > stop) continue;
        const node = get(`counter-${e.arg}`, 'counter'); seen.add(node);
        const f = c.ease === 'linear' ? clamp((t - e.t) / (end - e.t)) : easeOut((t - e.t) / (end - e.t));
        const v = c.values ? c.values[Math.min(c.values.length - 1, Math.floor(f * c.values.length))] : c.format(c.from + (c.to - c.from) * f, f);
        node.innerHTML = `<div class="n">${v}</div>${c.label ? `<div class="l">${c.label}</div>` : ''}`;
        node.style.left = `${c.x ?? 50}%`; node.style.top = `${c.y ?? 22}%`;
        const a = easeOut((t - e.t) / 0.15) * (1 - smooth(stop - 0.2, stop, t)); node.style.opacity = String(a);
      }
      // --- follow / share pills
      for (const e of tl.events.filter(x => (x.type === 'follow' || x.type === 'share') && x.t <= t && t < x.t + 3.2)) {
        const node = get(e.type, 'pill'); seen.add(node);
        const lt = t - e.t, tap = e.type === 'follow' && lt > 1.1;
        node.className = `pill${tap ? ' done' : ''}`;
        node.textContent = e.type === 'follow' ? (tap ? '✓ Following' : '+ Follow') : '➦ Share';
        node.style.top = `${e.type === 'follow' ? 57 : 58}%`;
        const press = e.type === 'follow' ? 1 - 0.08 * Math.sin(Math.PI * clamp((lt - 0.95) / 0.2)) : 1;
        const a = easeOut(lt / 0.18) * (1 - smooth(2.9, 3.2, lt));
        node.style.opacity = String(a); node.style.transform = `translate(-50%,-50%) scale(${(0.8 + 0.2 * a) * press})`;
      }
      for (const n of pool.values()) if (!seen.has(n)) n.style.opacity = '0';
    },
  };
}
