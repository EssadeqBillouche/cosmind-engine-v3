// New video, move to trash, restore. Same file in both studios (classic and v3); the server side is ui/manage.py.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const post = async (p, body) => { const r = await fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `The server answered ${r.status}`); return j; };
let T = null;

export function initManage(hooks) {
  T = hooks;   // { toast, reload }
  document.body.insertAdjacentHTML('beforeend', `
    <dialog class="dlg" id="newDlg" aria-labelledby="newH"><form>
      <h2 id="newH">New video</h2>
      <label for="newTitle">Title or question</label><input id="newTitle" maxlength="120" required autocomplete="off" placeholder="What if Earth had two moons?">
      <label for="newNotes">Ideas for Claude (optional)</label><textarea id="newNotes" maxlength="5000" placeholder="The angle, facts to include, links, the length you want."></textarea>
      <p class="dlg-err" role="alert"></p>
      <div class="dlg-row"><button class="btn quiet" type="button" data-close>Cancel</button><button class="btn" type="submit">Create video</button></div></form></dialog>
    <dialog class="dlg" id="trashDlg" aria-labelledby="trashH"><form>
      <h2 id="trashH">Move to trash?</h2><p id="trashText"></p><p class="dlg-err" role="alert"></p>
      <div class="dlg-row"><button class="btn quiet" type="button" data-close autofocus>Cancel</button><button class="btn" type="submit">Move to trash</button></div></form></dialog>`);
  document.querySelectorAll('.dlg [data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  const submit = (id, run) => { const d = document.getElementById(id), f = d.querySelector('form'), ok = f.querySelector('[type=submit]'), err = f.querySelector('.dlg-err');
    f.onsubmit = async e => { e.preventDefault(); if (ok.disabled) return; ok.disabled = true; err.textContent = '';
      try { await run(); } catch (x) { err.textContent = x.message; if (!d.open) T.toast(x.message); } finally { ok.disabled = false; } }; };
  submit('newDlg', async () => {
    const t = document.getElementById('newTitle'), n = document.getElementById('newNotes'), r = await post('/api/new', { title: t.value, notes: n.value });
    t.value = n.value = ''; document.getElementById('newDlg').close(); await T.reload(); location.hash = `#/video/${encodeURIComponent(r.id)}`; T.toast('Video created. Tell Claude “go” to start it.'); });
  submit('trashDlg', async () => {
    const d = document.getElementById('trashDlg'); await post(`/api/video/${encodeURIComponent(d.dataset.id)}/trash`);
    d.close(); location.hash = '#/trash'; await T.reload(); T.toast('Moved to trash'); });
  document.getElementById('newVideo').onclick = () => open('newDlg');
}
function open(id) { const d = document.getElementById(id); d.querySelector('.dlg-err').textContent = ''; d.showModal(); }
export function askTrash(id, title) {
  document.getElementById('trashDlg').dataset.id = id;
  document.getElementById('trashText').textContent = `“${title}” (${id}) leaves your list with all its files. You can restore it from Trash at any time.`; open('trashDlg');
}
export const onTrashPage = () => location.hash === '#/trash';
export async function renderTrash() {
  const main = document.getElementById('main'); let items;
  try { const r = await fetch('/api/trash'); if (!r.ok) throw 0; items = await r.json(); }
  catch { if (onTrashPage()) main.innerHTML = '<h1 class="title">The trash could not be opened</h1><p class="sub">Check that the studio server is running, then reload the page.</p>'; return; }
  if (!onTrashPage()) return;
  main.innerHTML = `<h1 class="title">Trash</h1><p class="sub">${items.length ? 'These videos are still on your computer. Restore one to put it back in your list.' : 'The trash is empty.'}</p>
    <ul class="trash">${items.map(v => `<li><div><b>${esc(v.title)}</b><small>${esc(v.id)}, moved here ${esc(new Date(v.when * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }))}</small></div><button class="btn quiet" type="button" data-id="${esc(v.id)}">Restore</button></li>`).join('')}</ul>`;
  main.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => { b.disabled = true;
    try { await post(`/api/trash/${encodeURIComponent(b.dataset.id)}/restore`); await T.reload(); await renderTrash(); T.toast('Restored to your videos'); } catch (e) { T.toast(e.message); b.disabled = false; } });
}
