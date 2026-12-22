/* Logowanie hasłem, zakładka „Dane”, eksport i wczytywanie dane.json. */
{
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = window.STORE, when = s => { const d = new Date(s); return s && !isNaN(d) ? d.toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' }) : '—'; };
let started = false, msg = '';
function start() { $('login').hidden = true; if (!started) { started = true; window.APP_START(T.db); } render(); }

window.saveFile = (name, blob) => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
function login(file, text) {
  $('login').hidden = false; $('g-msg').textContent = text || ''; $('g-pass').value = '';
  $('g-file-row').hidden = !!file; $('g-pass-row').hidden = !file; $('g-back').hidden = !T.hasData();
  login.file = file; if (file) $('g-pass').focus();
}
$('g-form').addEventListener('submit', async e => {
  e.preventDefault(); if (!login.file) return;
  const p = $('g-pass').value; $('g-go').disabled = true; $('g-msg').textContent = 'Odszyfrowuję…';
  try { const d = await T.unpack(login.file, p); T.adopt(d, p); start(); } catch (x) { $('g-msg').textContent = x.message; }
  $('g-go').disabled = false;
});
$('g-back').addEventListener('click', start);
async function openFile(f) {
  try {
    const j = JSON.parse(await f.text());
    if (j.format === 'cennik-dodaj-1') {
      if (!T.hasData()) { $('g-msg').textContent = 'Najpierw otwórz aplikację hasłem, potem wczytaj ten plik w zakładce Dane.'; return; }
      const add = [], skip = [];
      for (const l of j.cenniki) { if ((await T.db.doc('cenniki/' + l.id).get()).exists) skip.push(l.short); else { await T.db.doc('cenniki/' + l.id).set(l); add.push(l.short); } }
      msg = (add.length ? 'Dodano cenniki: ' + add.join(', ') + '. Teraz wyeksportuj dane.json i wgraj go na GitHub.' : 'Nic nie dodano.') + (skip.length ? ' Już były w bazie (bez zmian): ' + skip.join(', ') + '.' : '');
      render(); return;
    }
    if (j.format !== 'cennik-1') throw 0; login(j, 'Podaj hasło do pliku ' + f.name); }
  catch { msg = 'To nie jest plik danych tej aplikacji.'; $('g-msg').textContent = msg; render(); }
}
$('g-file').addEventListener('change', e => { if (e.target.files[0]) openFile(e.target.files[0]); e.target.value = ''; });

function render() {
  const i = T.info, r = T.remote, B = $('banner');
  if (T.hasData() && T.remoteNewer()) B.innerHTML = `Na GitHub są nowsze dane (${esc(when(r.exportedAt))}), a na tym urządzeniu masz niewyeksportowane zmiany. <button data-d="take">Wczytaj nowsze i porzuć moje</button>`;
  else if (i.dirty) B.innerHTML = 'Zmiany są zapisane tylko na tym urządzeniu. <button data-d="tab">Eksportuj dane</button>';
  else if (i.exported) B.innerHTML = `Wyeksportowano ${esc(when(i.exported))}. Wgraj dane.json na GitHub, aby zobaczył je telefon.`;
  else B.innerHTML = '';
  B.hidden = !B.innerHTML;
  $('d-state').innerHTML = `<table><tbody><tr><td>Dane na tym urządzeniu</td><td>${esc(when(i.base))}${i.dirty ? ' + niewyeksportowane zmiany' : ''}</td></tr>
    <tr><td>Dane na GitHub</td><td>${r ? esc(when(r.exportedAt)) : 'niedostępne (brak internetu lub pliku dane.json)'}</td></tr>
    <tr><td>Wersja programu</td><td>6 (22.12.2026)</td></tr></tbody></table>`;
  $('d-msg').textContent = msg;
}
async function sync() {
  const r = await T.fetchRemote(); T.markPublished();
  if (!T.hasData()) { login(r, r ? '' : 'Nie znaleziono pliku dane.json. Wskaż go ręcznie.'); render(); return; }
  if (r && T.remoteNewer() && !T.info.dirty) {
    try { T.adopt(await T.unpack(r, T.info.pass), T.info.pass); msg = 'Pobrano nowsze dane z GitHub.'; }
    catch (x) { login(r, x.badPass ? 'Hasło zostało zmienione. Podaj nowe.' : x.message); }
  }
  render();
}
document.addEventListener('click', async e => {
  const a = e.target.dataset && e.target.dataset.d; if (!a) return;
  if (a === 'tab') location.hash = 'dane';
  if (a === 'sync') { msg = ''; await sync(); if (!msg) { msg = T.remote ? 'Sprawdzono.' : 'Nie udało się połączyć z GitHub.'; render(); } }
  if (a === 'take') { try { T.adopt(await T.unpack(T.remote, T.info.pass), T.info.pass); } catch (x) { login(T.remote, x.badPass ? 'Podaj aktualne hasło.' : x.message); } }
  if (a === 'export') {
    const p = $('d-pass').value.trim() || T.info.pass;
    if (p.length < 12) { msg = 'Hasło musi mieć co najmniej 12 znaków. Plik na GitHub jest publiczny, chroni go tylko hasło.'; render(); return; }
    e.target.disabled = true;
    try { const x = await T.pack(p); window.saveFile('dane.json', new Blob([x.text], { type: 'application/json' })); $('d-pass').value = ''; msg = 'Zapisano dane.json w Pobranych. Teraz wgraj go na GitHub.'; T.markExported(x.at, p); }
    catch (x) { msg = 'Błąd eksportu: ' + x.message; render(); }
    e.target.disabled = false;
  }
  if (a === 'wipe') $('d-wipe').hidden = !$('d-wipe').hidden;
  if (a === 'wipe2') { T.wipe(); location.reload(); }
});
$('d-file').addEventListener('change', e => { if (e.target.files[0]) openFile(e.target.files[0]); e.target.value = ''; });
T.onState(render);
if (T.hasData()) start();
sync();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
}
