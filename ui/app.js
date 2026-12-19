// COSMIND studio (engine v3). Vanilla JS, no build step. Talks to ui/server.py.
import { initManage, askTrash, renderTrash, onTrashPage } from '/ui/manage.js';
import { stepNotes } from '/ui/steps.js';
const PHASE_INFO = {
  '00-idea': ['Idea', 'The topic and the angle of the video.'],
  '01-script': ['Script', 'The narration, with the science check. Read it under Docs.'],
  '02-shots': ['Shots', 'The shot list and a sheet of frames from each shot.'],
  '03-preview': ['Preview', 'The first full cut. Watch it, then check the parity report under Docs.'],
  '04-voice': ['Voice', 'Your ElevenLabs read, aligned to the picture. The alignment table is under Docs.'],
  '05-final': ['Final', 'The full-quality video, checked against the competitor’s numbers.'],
  '06-publish': ['Publish kit', 'Title, description, tags and thumbnails.'],
  '07-retro': ['Retro', 'What this video taught the engine.'],
};
const STATUS_WORD = { approved: 'approved', 'awaiting-approval': 'waiting for you', 'in-progress': 'Claude is working', todo: 'not started', skipped: 'skipped' };
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fileUrl = (vid, p) => `/f/${encodeURIComponent(vid)}/${p.split('/').map(encodeURIComponent).join('/')}`;
const phaseName = p => (PHASE_INFO[p] || [p])[0];
const phaseNum = p => p.slice(0, 2);
const ago = t => { const s = Date.now() / 1000 - t; return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`; };
const size = b => b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;

// each step shows only its own files and notes, unless "Show all steps" is on
const WORDS = [[/thumbnail|youtube|publish/i, '06'], [/final|frame review/i, '05'], [/texture|preview/i, '03'], [/script/i, '01'], [/shots/i, '02'], [/topic/i, '00'], [/voice|read /i, '04']];
const mine = f => STATE.all || f.phase === STATE.phase;
const tabFiles = t => CUR.files.filter(f => (t === 'docs') === (f.kind === 'doc') && mine(f));
const notes = () => STATE.all ? CUR.feedback : stepNotes(CUR.feedback, STATE.phase, CUR.phase_order, WORDS);
const MAIN = /(^|\/)(intake|(01-)?script|storyboard|shots|voice-script|publish-kit|README)\.md$/;   // the document a step opens on
const openTabs = () => [['media', 'Media'], ['docs', 'Docs'], ['feedback', 'Feedback']].filter(([t]) => t === 'feedback' ? notes() : tabFiles(t).length);
let LIST = [], CUR = null, STATE = { vid: null, phase: null, tab: 'media', doc: null, media: null };

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600); }
async function copy(text, what = 'Copied') { try { await navigator.clipboard.writeText(text); toast(what); } catch { toast('Copy failed: select the text and press Ctrl+C'); } }
async function api(path, opt) { const r = await fetch(path, opt); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `The server answered ${r.status}`); return j; }

// ── markdown (headings, tables, lists, code, quotes, links, bold/italic) ─────────────────────────────────────────────
function inline(s) {
  return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function md(src) {
  const L = src.replace(/\r/g, '').split('\n'); let h = '', i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^```/.test(l)) { const b = []; i++; while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]); i++;
      h += `<pre><button class="small-btn copy" type="button">Copy</button><code>${esc(b.join('\n'))}</code></pre>`; continue; }
    if (/^#{1,6}\s/.test(l)) { const n = Math.min(3, l.match(/^#+/)[0].length); h += `<h${n}>${inline(l.replace(/^#+\s*/, ''))}</h${n}>`; i++; continue; }
    if (/^\s*\|/.test(l) && i + 1 < L.length && /^\s*\|?[\s:-]+\|/.test(L[i + 1])) {
      const row = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      h += '<table><thead><tr>' + row(l).map(c => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>'; i += 2;
      while (i < L.length && /^\s*\|/.test(L[i])) h += '<tr>' + row(L[i++]).map(c => `<td>${inline(c)}</td>`).join('') + '</tr>';
      h += '</tbody></table>'; continue; }
    if (/^\s*([-*]|\d+\.)\s/.test(l)) { const ol = /^\s*\d+\./.test(l); h += ol ? '<ol>' : '<ul>';
      while (i < L.length && /^\s*([-*]|\d+\.)\s/.test(L[i])) { let item = L[i++].replace(/^\s*([-*]|\d+\.)\s/, '');
        while (i < L.length && /^\s{2,}\S/.test(L[i]) && !/^\s*([-*]|\d+\.)\s/.test(L[i])) item += ' ' + L[i++].trim();
        h += `<li>${inline(item)}</li>`; }
      h += ol ? '</ol>' : '</ul>'; continue; }
    if (/^>/.test(l)) { const b = []; while (i < L.length && /^>/.test(L[i])) b.push(L[i++].replace(/^>\s?/, '')); h += `<blockquote>${md(b.join('\n'))}</blockquote>`; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { h += '<hr>'; i++; continue; }
    if (!l.trim()) { i++; continue; }
    const p = []; while (i < L.length && L[i].trim() && !/^(#|```|\s*\||>|\s*([-*]|\d+\.)\s)/.test(L[i])) p.push(L[i++]);
    if (!p.length) p.push(L[i++]);
    h += `<p>${inline(p.join(' '))}</p>`;
  }
  return h;
}
function wireCopies(el) { el.querySelectorAll('pre .copy').forEach(b => b.onclick = () => copy(b.nextElementSibling.textContent, 'Code copied')); }

// ── rail + home ─────────────────────────────────────────────────────────────────────────────────────────────────────
function railStatus(v) {
  if (v.waiting.length) return [`${v.waiting.map(phaseName).join(', ')} waiting for you`, 'wait'];
  if (v.inbox_new) return [`${v.inbox_new} message${v.inbox_new > 1 ? 's' : ''} sent to Claude`, ''];
  if (v.working.length) return [`Claude is working on ${v.working.map(phaseName).join(', ')}`, ''];
  const done = Object.values(v.phases).filter(s => s === 'approved').length;
  return [done === Object.keys(v.phases).length ? 'Done' : `${done} of ${Object.keys(v.phases).length} phases approved`, ''];
}
function renderRail() {
  $('#trashLink').toggleAttribute('aria-current', onTrashPage());
  $('#videoList').innerHTML = LIST.map(v => { const [s, c] = railStatus(v);
    return `<a class="vlink" href="#/video/${encodeURIComponent(v.id)}" ${STATE.vid === v.id ? 'aria-current="page"' : ''}><b>${esc(v.title)}</b><small class="${c}">${esc(s)}</small></a>`; }).join('');
  const w = LIST.filter(v => v.waiting.length).length;
  $('#railFoot').textContent = w ? `${w} video${w > 1 ? 's' : ''} need${w > 1 ? '' : 's'} you` : 'Nothing is waiting for you';
}
function renderHome() {
  if (onTrashPage()) return renderTrash();
  const w = LIST.filter(v => v.waiting.length);
  $('#main').innerHTML = `<section class="home">
    <h1>${w.length ? `${w.length === 1 ? 'One video is' : `${w.length} videos are`} waiting for you` : 'Nothing is waiting for you'}</h1>
    <p class="lede">Open a video to watch its latest cut, read its documents and approve the phase or send Claude a note.</p>
    <div class="cards">${LIST.map(v => { const [s, c] = railStatus(v);
      return `<a class="card ${v.waiting.length ? 'waiting' : ''}" href="#/video/${encodeURIComponent(v.id)}"><b>${esc(v.title)}</b>
        <div class="bar" aria-hidden="true">${Object.values(v.phases).map(st => `<i class="${st}"></i>`).join('')}</div>
        <span class="${c ? 'w' : ''}">${esc(s)}</span><span>${esc(v.id)}</span></a>`; }).join('')}</div></section>`;
}

// ── video page ──────────────────────────────────────────────────────────────────────────────────────────────────────
function defaultPhase(ph, order) {
  return order.find(p => ph[p] === 'awaiting-approval') || order.find(p => ph[p] === 'in-progress') || order.find(p => !ph[p] || ph[p] === 'todo') || order[order.length - 1];
}
function pickMedia(files, phase) {
  return files.find(f => f.kind === 'video' && (STATE.all || f.phase === phase)) || null;
}
function phoneHTML(vid, f) {
  if (!f) return `<div class="screen"><p class="empty">No video yet. The first cut appears here at the preview phase.</p></div><figcaption></figcaption>`;
  const src = fileUrl(vid, f.path);
  const inner = f.kind === 'video' ? `<video src="${src}" controls playsinline preload="metadata"></video>` : `<img src="${src}" alt="${esc(f.path)}">`;
  return `<div class="screen">${inner}</div><figcaption>${esc(f.path)}, ${ago(f.mtime)}</figcaption>`;
}
function gateHTML(ph) {
  const st = CUR.video.phases[ph] || 'todo', [name, desc] = PHASE_INFO[ph] || [ph, ''];
  const head = { 'awaiting-approval': `${name} is waiting for you`, 'in-progress': `Claude is working on the ${name.toLowerCase()}`, approved: `${name} approved`,
    skipped: `${name} skipped`, todo: `${name} has not started` }[st] || name;
  const sent = CUR.inbox.filter(e => e.phase === ph).slice(-4).reverse();
  return `<section class="gate ${st === 'awaiting-approval' ? 'waiting' : ''}" aria-labelledby="gateH">
    <h2 id="gateH">${esc(head)}</h2><p>${esc(desc)}</p>
    <label for="note" class="sr">Note for Claude</label>
    <textarea id="note" placeholder="${st === 'approved' ? 'Want a change anyway? Describe it here.' : 'Notes for Claude: what to change, keep or try.'}"></textarea>
    <div class="row">
      ${st === 'awaiting-approval' ? `<button class="btn" id="approve" type="button">Approve ${esc(name.toLowerCase())}</button>` : ''}
      <button class="btn ${st === 'awaiting-approval' ? 'ghost' : ''}" id="sendNote" type="button">Send note</button>
    </div>
    ${sent.length ? `<ul class="sent">${sent.map(e => `<li class="${e.status === 'new' ? 'new' : ''}"><b>${e.action === 'approve' ? 'Approved' : e.action === 'create' ? 'Created' : 'Note'}</b> “${esc(e.text)}”, ${esc(e.ts)}. ${e.status === 'new' ? 'Waiting for Claude to pick it up.' : `Claude picked it up${e.reply ? `: ${esc(e.reply)}` : '.'}`}</li>`).join('')}</ul>` : ''}
  </section>`;
}
function mediaHTML() {
  const files = tabFiles('media'); if (!files.length) return '<p class="sub">No media yet.</p>';
  const order = [STATE.phase, ...CUR.phase_order.filter(p => p !== STATE.phase), null];
  return order.map(p => { const g = files.filter(f => f.phase === p); if (!g.length) return '';
    return `<h3 class="group-h">${p ? `${phaseNum(p)} ${phaseName(p)}` : 'Other files'}</h3><div class="files">${g.map(f => {
      const u = fileUrl(CUR.id, f.path), i = CUR.files.indexOf(f);
      const th = f.kind === 'image' ? `<img src="${u}" alt="" loading="lazy">` : f.kind === 'video' ? `<video src="${u}#t=2" preload="metadata" muted></video>` : 'Audio';
      return `<button class="file" type="button" data-i="${i}"><span class="thumb">${th}</span><b>${esc(f.path.split('/').pop())}</b><small>${size(f.size)}, ${ago(f.mtime)}</small></button>`; }).join('')}</div>`; }).join('');
}
function docsHTML() {
  const docs = tabFiles('docs');
  const rank = f => (f.phase === STATE.phase ? 0 : f.phase ? 1 : 2);
  docs.sort((a, b) => rank(a) - rank(b) || MAIN.test(b.path) - MAIN.test(a.path) || a.path.localeCompare(b.path));
  if (!STATE.doc || !docs.find(d => d.path === STATE.doc)) STATE.doc = (docs[0] || {}).path;
  return `<div class="doclist" role="group" aria-label="Documents">${docs.map(d => `<button type="button" data-doc="${esc(d.path)}" aria-pressed="${d.path === STATE.doc}">${esc(d.path)}</button>`).join('')}</div>
    <div class="doc" id="doc"><p class="sub">Loading…</p></div>`;
}
async function loadDoc() {
  const el = $('#doc'); if (!el || !STATE.doc) { if (el) el.innerHTML = '<p class="sub">No documents yet.</p>'; return; }
  const p = STATE.doc, u = fileUrl(CUR.id, p);
  if (p.endsWith('.html')) { el.innerHTML = `<div class="doc-tools"><a class="small-btn" href="${u}" target="_blank" rel="noopener">Open in a new tab</a></div><iframe src="${u}" title="${esc(p)}" style="width:100%;height:75vh;border:0;border-radius:8px;background:#fff"></iframe>`; return; }
  const text = await (await fetch(u)).text(); if (STATE.doc !== p || !el.isConnected) return;
  const body = p.endsWith('.md') ? `<div class="md">${md(text)}</div>` : `<pre class="raw">${esc(p.endsWith('.json') ? JSON.stringify(JSON.parse(text), null, 1) : text)}</pre>`;
  el.innerHTML = `<div class="doc-tools"><button class="small-btn" type="button" id="copyDoc">Copy all</button></div>${body}`;
  $('#copyDoc').onclick = () => copy(text, 'Document copied'); wireCopies(el);
}
function feedbackHTML() {
  return `<div class="doc"><div class="md feedback">${md(notes())}</div></div>`;
}
function renderTab() {
  const box = $('#tabBody'), T = openTabs(); if (!box) return;
  if (!T.some(([t]) => t === STATE.tab)) STATE.tab = T[0] ? T[0][0] : 'media';
  $('#tabs').innerHTML = T.map(([k, t]) => `<button type="button" data-tab="${k}" aria-pressed="${k === STATE.tab}">${t}</button>`).join('') + `<button type="button" class="all" id="allBtn" aria-pressed="${!!STATE.all}">${STATE.all ? 'Show only this step' : 'Show all steps'}</button>`;
  document.querySelectorAll('.tabs [data-tab]').forEach(b => b.onclick = () => { STATE.tab = b.dataset.tab; renderTab(); $(`[data-tab="${STATE.tab}"]`)?.focus(); });
  $('#allBtn').onclick = () => { STATE.all = !STATE.all; STATE.doc = null; STATE.media = null; const note = $('#note').value; renderVideo(); $('#note').value = note; $('#allBtn').focus(); };
  if (!T.length) { box.innerHTML = '<p class="sub">Nothing in this step yet. Its files and your notes will show up here.</p>'; return; }
  box.innerHTML = STATE.tab === 'media' ? mediaHTML() : STATE.tab === 'docs' ? docsHTML() : feedbackHTML();
  if (STATE.tab === 'docs') { loadDoc(); box.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => { STATE.doc = b.dataset.doc; renderTab(); }); }
  box.querySelectorAll('.file').forEach(b => b.onclick = () => openFile(CUR.files[+b.dataset.i]));
}
function openFile(f) {
  if (f.kind === 'image') { const lb = $('#lightbox'); $('img', lb).src = fileUrl(CUR.id, f.path); lb.hidden = false; $('.lb-close', lb).focus(); return; }
  STATE.media = f.path; $('#phone').innerHTML = phoneHTML(CUR.id, f); $('#phone').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function renderVideo() {
  const v = CUR.video, order = CUR.phase_order.filter(p => p in v.phases);
  if (!STATE.phase || !(STATE.phase in v.phases)) STATE.phase = defaultPhase(v.phases, order);
  const media = CUR.files.find(f => f.path === STATE.media && mine(f)) || pickMedia(CUR.files, STATE.phase); STATE.media = media && media.path;
  const created = v.created ? `started ${v.created}` : '';
  $('#main').innerHTML = `
    <div class="title-row"><h1 class="title">${esc(v.title || CUR.id)}</h1><button class="btn quiet" id="toTrash" type="button">Move to trash</button></div><p class="sub">${esc(CUR.id)}${created ? `, ${created}` : ''}, engine ${esc(v.engine || '')}</p>
    <ol class="phases" aria-label="Phases">${order.map(p => `<li class="${v.phases[p]} ${p === STATE.phase ? 'sel' : ''}"><button type="button" data-ph="${p}" title="${esc(STATUS_WORD[v.phases[p]] || v.phases[p])}"><span class="n">${phaseNum(p)}</span>${esc(phaseName(p))}</button></li>`).join('')}</ol>
    <div class="grid ${media ? '' : 'solo'}">
      <figure class="phone" id="phone">${media ? phoneHTML(CUR.id, media) : ''}</figure>
      <div>
        <div id="gate">${gateHTML(STATE.phase)}</div>
        <div class="tabs" id="tabs" role="group" aria-label="Show"></div>
        <div id="tabBody"></div>
      </div>
    </div>`;
  document.querySelectorAll('.phases [data-ph]').forEach(b => b.onclick = () => { STATE.phase = b.dataset.ph; STATE.media = null; STATE.doc = null; STATE.all = false; STATE.tab = 'media'; renderVideo(); $(`[data-ph="${STATE.phase}"]`).focus(); });
  $('#toTrash').onclick = () => askTrash(CUR.id, v.title || CUR.id); wireGate(); renderTab();
}
function wireGate() {
  const send = async (action) => {
    const text = $('#note').value.trim();
    if (action === 'note' && !text) { toast('Write a note before sending it'); $('#note').focus(); return; }
    document.querySelectorAll('#gate .btn').forEach(b => b.disabled = true);
    try {
      await api(`/api/video/${encodeURIComponent(CUR.id)}/inbox`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phase: STATE.phase, action, text: action === 'approve' && text ? `approve: ${text}` : text }) });
      toast(action === 'approve' ? 'Approval sent to Claude' : 'Note sent to Claude'); await refresh(true);
    } catch (e) { toast(e.message); document.querySelectorAll('#gate .btn').forEach(b => b.disabled = false); }
  };
  const a = $('#approve'); if (a) a.onclick = () => send('approve');
  $('#sendNote').onclick = () => send('note');
}

// ── routing + live refresh ───────────────────────────────────────────────────────────────────────────────────────────
async function route() {
  const m = location.hash.match(/^#\/video\/(.+)$/), vid = m ? decodeURIComponent(m[1]) : null;
  if (vid !== STATE.vid) STATE = { vid, phase: null, tab: 'media', doc: null, media: null };
  renderRail();
  if (!vid) { CUR = null; renderHome(); return; }
  try { CUR = await api(`/api/video/${encodeURIComponent(vid)}`); renderVideo(); $('#main').focus({ preventScroll: true }); }
  catch (e) { $('#main').innerHTML = `<p class="err">${esc(e.message)}. Pick a video on the left.</p>`; }
}
let SIG = '';
async function refresh(force = false) {
  try {
    LIST = await api('/api/videos'); const sig = JSON.stringify(LIST); if (!force && sig === SIG) return; SIG = sig; renderRail();
    if (!STATE.vid) return renderHome();
    const next = await api(`/api/video/${encodeURIComponent(STATE.vid)}`);
    const changed = JSON.stringify(next.video.phases) !== JSON.stringify(CUR && CUR.video.phases) || next.files.length !== (CUR && CUR.files.length);
    CUR = next;
    if (changed) { const note = $('#note') && $('#note').value; renderVideo(); if (note) $('#note').value = note; }
    else { $('#gate').innerHTML = gateHTML(STATE.phase); wireGate(); if (STATE.tab === 'feedback') renderTab(); }
  } catch { $('#railFoot').textContent = 'The studio server stopped. Start it again with: python3 ui/server.py'; }
}
const lb = $('#lightbox'); const closeLb = () => { lb.hidden = true; };
$('.lb-close', lb).onclick = closeLb; lb.onclick = e => { if (e.target === lb) closeLb(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !lb.hidden) closeLb(); });
window.addEventListener('hashchange', route);
initManage({ toast, reload: async () => { LIST = await api('/api/videos'); SIG = JSON.stringify(LIST); renderRail(); } });
LIST = await api('/api/videos'); SIG = JSON.stringify(LIST); route();
setInterval(refresh, 5000);
