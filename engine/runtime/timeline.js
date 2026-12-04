// Timeline v3: the SCRIPT is the timeline.
//
// A video's script is plain narration with markers in braces placed right before the word they fire on:
//   "What would happen if the {shot:moon} Moon suddenly {sfx:impact} disappeared?"
// Markers: {shot:name}  {chip:TEXT}  {chip:-} (hide)  {title:TEXT}  {counter:id}  {follow}  {share}
//          {sfx:riser|impact|whoosh|chime|tick}  {beat:name}  (free cue a scene can read)
// Word times come from a real voice alignment (words.json from tools/align.py) or, until the voice exists,
// from an estimate at the video's words-per-minute with punctuation pauses. Everything else is derived.

const PAUSE = { ',': 0.10, ';': 0.16, ':': 0.16, '.': 0.26, '!': 0.26, '?': 0.30, '…': 0.36 };

/** Split a script into words and the markers attached to each word. */
export function parseScript(script) {
  const words = [], cues = [];
  const re = /\{([a-z]+)(?::([^}]*))?\}|(\S+)/g;
  let m, pending = [];
  while ((m = re.exec(script))) {
    if (m[1]) { pending.push({ type: m[1], arg: (m[2] ?? '').trim() }); continue; }
    const text = m[3];
    words.push({ i: words.length, text });
    for (const c of pending) cues.push({ ...c, word: words.length - 1 });
    pending = [];
  }
  for (const c of pending) cues.push({ ...c, word: words.length }); // trailing markers fire at the end
  return { words, cues };
}

const syllables = w => {
  const s = w.toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return /\d/.test(w) ? Math.max(2, w.replace(/\D/g, '').length * 0.9) : 1;
  const v = s.replace(/(?:[^laeiouy]|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, v ? v.length : 1);
};

/** Estimated word timing at a target rate (used until the real voice is aligned). */
export function estimateTimes(words, { wpm = 185, start = 0.13 } = {}) {
  const sylTotal = words.reduce((a, w) => a + syllables(w.text), 0);
  const pauseTotal = words.reduce((a, w) => a + (PAUSE[w.text.slice(-1)] || 0), 0);
  const speech = words.length / wpm * 60 - pauseTotal * 0.5;   // pauses are partly inside the rate already
  const perSyl = speech / sylTotal;
  let t = start;
  return words.map(w => {
    const d = Math.max(0.12, syllables(w.text) * perSyl);
    const o = { ...w, t0: t, t1: t + d };
    t += d + (PAUSE[w.text.slice(-1)] || 0) * 0.6;
    return o;
  });
}

/** Build the full timeline. aligned: optional [{text,t0,t1}] from the voice; tail = seconds after the last word. */
export function buildTimeline({ script, wpm = 185, aligned = null, tail = 0.45 }) {
  const { words, cues } = parseScript(script);
  let timed;
  if (aligned && aligned.length === words.length) timed = words.map((w, i) => ({ ...w, t0: aligned[i].t0, t1: aligned[i].t1 }));
  else timed = estimateTimes(words, { wpm });
  const duration = (timed.at(-1)?.t1 ?? 1) + tail;
  const at = wi => (wi >= timed.length ? duration - tail * 0.5 : timed[wi].t0);
  const events = cues.map(c => ({ ...c, t: at(c.word) }));
  // shots: each {shot:name} runs until the next one
  const shotEv = events.filter(e => e.type === 'shot');
  const shots = shotEv.map((e, k) => ({ name: e.arg, t0: k === 0 ? 0 : e.t, t1: k + 1 < shotEv.length ? shotEv[k + 1].t : duration, index: k }));
  return { words: timed, events, shots, duration };
}

/** Helpers a scene uses to read its beats: when did cue X fire (absolute s), or null. */
export function cueTime(timeline, type, arg) {
  const e = timeline.events.find(x => x.type === type && (arg == null || x.arg === arg));
  return e ? e.t : null;
}
