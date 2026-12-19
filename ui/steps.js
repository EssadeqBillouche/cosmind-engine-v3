// Which feedback notes belong to which step. Same file in both studios.
// A note names its step as "03-animatic" or "Phase 03"; `words` is a fallback for older notes ([[regex, '05'], …]).
function stepOf(line, keys, words) {
  const m = line.match(/\b(0\d[ab]?)-[a-z]+|\bphase (0\d[ab]?)\b/i);
  let n = m && (m[1] || m[2]).toLowerCase();
  if (!n && words) n = (words.find(([re]) => re.test(line.split(/["“]/)[0])) || [])[1];
  return n ? keys.find(k => k.split('-')[0] === n) || null : null;
}
export function stepNotes(src, phase, keys, words) {
  const out = []; let head = [], keep = false, table = false, inTable = false;
  const L = String(src || '').split('\n');
  L.forEach((l, i) => {
    if (/^\s*\|/.test(l)) {
      if (/^\s*\|[\s:|-]+$/.test(l)) return;                                  // the rule under a table header
      if (/^\s*\|[\s:|-]+$/.test(L[i + 1] || '')) { head = [l, L[i + 1]]; inTable = false; keep = false; return; }
      keep = stepOf(l, keys, words) === phase; table = true;
      if (keep) { if (!inTable) { out.push('', ...head); inTable = true; } out.push(l); }
    } else if (/^\s{0,1}[-*]\s/.test(l)) { table = false; inTable = false; keep = stepOf(l, keys, words) === phase; if (keep) out.push(l); }
    else if (/^\s+\S/.test(l) && keep && !table) out.push(l);                  // continuation of a kept note
    else if (l.trim()) { keep = false; inTable = false; }
  });
  return out.join('\n').trim();
}
