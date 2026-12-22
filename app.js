{
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const zl = v => (v == null || isNaN(v) ? '—' : Number(v).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const pnum = v => { if (typeof v === 'number') return v; const m = String(v ?? '').replace(/[\s\u00a0]/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : NaN; };
const clone = o => JSON.parse(JSON.stringify(o));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ORIG = { KOP: [52.207, 20.676], MAC: [52.205, 20.836] };
const E = window.ENGINE, G = window.GEO;

const S = { db: null, lists: [], rates: [], km: {}, cfg: { origin: 'KOP', factor: 1.25 }, loaded: false,
  calc: { listId: '', secId: '', date: today(), weight: '', km: '', code: '', city: '', parcel: 'auto', positions: [{ type: '', qty: 1, weight: '', adr: false }], vehicle: 0, hours: '', preset: '', adr: false, temp: false },
  tms: null, upd: null, sel: '', edit: false, showAll: false };
const C = S.calc;

const toast = (m, cls = '') => { const s = $('status'); s.className = cls || 'mut'; s.textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => { s.textContent = ''; }, 6000); };
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const listById = id => S.lists.find(l => l.id === id);
const listByMws = m => S.lists.find(l => (l.mws || []).map(x => x.toUpperCase()).includes(m));
const ctxFor = (list, date) => ({ date, surcharge: E.surchargeFor(S.rates, list.surcharge && list.surcharge.provider, (date || today()).slice(0, 7)) });

/* ---------- zakładki ---------- */
const views = ['calc', 'tms', 'lists', 'rates', 'upd', 'dane'];
function show(v) {
  if (!views.includes(v)) v = 'calc';
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === v));
  document.querySelectorAll('section.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
  if (v === 'lists') renderLists();
  if (v === 'rates') renderRates();
}
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => show(b.dataset.v)));
addEventListener('hashchange', () => show(location.hash.slice(1)));

/* ---------- baza ---------- */
async function dbWrite(path, data) {
  if (!S.db) { toast('Baza niedostępna — zmiany nie zostały zapisane', 'bad'); return false; }
  try { await S.db.doc(path).set(data); return true; }
  catch (e) { toast(e && e.code === 'invalid_argument' ? 'Brak uprawnień do zapisu w bazie' : 'Błąd zapisu: ' + (e && e.message || e), 'bad'); return false; }
}
async function dbDel(path) { if (!S.db) return; try { await S.db.doc(path).delete(); } catch (e) { toast('Błąd usuwania: ' + (e && e.message || e), 'bad'); } }
function onData() {
  S.lists.sort((a, b) => (a.short || a.id).localeCompare(b.short || b.id));
  $('sub').textContent = S.lists.length ? `Cenniki w bazie: ${S.lists.length}` : (S.loaded ? 'Brak cenników — wgraj je w zakładce Aktualizacja' : 'Ładowanie cenników…');
  renderCalcSelect();
  if ($('v-lists').classList.contains('on') && !S.edit && !(document.activeElement && document.activeElement.closest('#l-body'))) renderLists();
  if ($('v-rates').classList.contains('on') && !document.activeElement.closest('#v-rates')) renderRates();
  if (S.tms) recomputeTms();
}
/* Starsze zapisy cenników dostosowane do obecnych zasad liczenia (bez zmiany stawek). */
function toPlaces(vehicles) {
  const out = [];
  for (const v of vehicles) {
    const i = v.label.indexOf(': '), head = v.label.slice(0, i), rest = v.label.slice(i + 2), whole = /^cały pojazd$/i.test(head);
    const name = (whole ? rest : head).replace(/\s+(P&G|Bruggen|Colep|Avon)$/i, '').replace('Łódźki', 'Łódzki');
    const t = [...rest.matchAll(/([\d,]+)\s*T(?![a-ząćęłńóśźż])/gi)].map(m => pnum(m[1]) * 1000), kg = rest.match(/(\d+)\s*kg/i);
    const tier = { max: whole ? 24000 : kg ? +kg[1] : t[t.length - 1], label: whole ? 'cały pojazd' : rest.toLowerCase().replace(/ t\b/g, ' T'), price: v.price };
    const p = out.find(x => x.name === name); if (p) p.tiers.push(tier); else out.push({ name, ...(whole ? { whole: true } : {}), tiers: [tier] });
  }
  return out;
}
function migrate(l) {
  if ((l.v || 1) < 2) migrate2(l);
  if (l.v < 3) {
    l.v = 3;
    for (const s of l.sections) {
      if (l.id === 'IMCD' && s.engine === 'zip') s.data.tare = { KONT: 50, MAX: 20, JEDN: 20, EUR: 20, 'PÓŁ': 10, PACZ: 0 };
      if (l.id === 'UNIVAR' && s.engine === 'routes' && !s.data.places.some(p => p.name === 'Małopole')) s.data.places.push({ name: 'Małopole', manual: true, tiers: [{ max: 24000, label: 'stawka za trasę', price: 1200 }] });
    }
  }
  if (l.v < 4) {
    l.v = 4;
    for (const s of l.sections) if (l.id === 'UNIVAR' && s.engine === 'routes') for (const p of s.data.places) if (p.name === 'Małopole') { p.over = 5000; p.tms = true; }
  }
  if (l.v < 5) {
    l.v = 5;
    if (l.id === 'EUG') for (const x of l.sections) if (x.data.map) x.data.map.JEDN = 'EUR';
  }
  return l;
}
function migrate2(l) {
  l.v = 2;
  if (l.id === 'IMCD') l.mainTotal = true;
  if (l.id === 'HSH') l.round = true;
  for (const s of l.sections) {
    if (l.id === 'TXM' && s.engine === 'dedicated') { s.data.roundTrip = true; s.data.origin = 'MAC'; }
    if (s.reader === 'univarStale' && s.engine === 'flat') { s.engine = 'routes'; s.data = { places: toPlaces(s.data.vehicles) }; }
  }
  return l;
}
window.APP_START = db => {
  S.db = db; S.loaded = true;
  db.collection('cenniki').onSnapshot(s => { S.lists = s.docs.map(d => migrate(d.data())); onData(); });
  db.collection('doplaty').onSnapshot(s => { S.rates = s.docs.map(d => d.data()); onData(); });
  db.collection('km').onSnapshot(s => { const k = {}; s.docs.forEach(d => { k[d.id] = d.data(); }); S.km = k; if (S.tms) recomputeTms(); if ($('v-rates').classList.contains('on')) renderKm(); });
  db.doc('config/app').onSnapshot(s => { if (s.exists) Object.assign(S.cfg, s.data()); if (S.tms) recomputeTms(); });
};

/* ---------- KALKULATOR ---------- */
function renderCalcSelect() {
  const sel = $('c-list');
  sel.innerHTML = S.lists.length ? S.lists.map(l => `<option value="${esc(l.id)}">${esc(l.short)} — ${esc(l.name)}</option>`).join('') : '<option value="">(brak cenników)</option>';
  const prev = renderCalcSelect.last;
  if (!listById(C.listId)) C.listId = S.lists[0] ? S.lists[0].id : '';
  sel.value = C.listId;
  const sig = JSON.stringify(listById(C.listId) || null);
  if (sig === prev && document.activeElement && document.activeElement.closest('#v-calc')) { calcOut(); return; }
  renderCalcSelect.last = sig; renderCalcForm();
}
$('c-list').addEventListener('change', e => { C.listId = e.target.value; C.secId = ''; C.temp = C.adr = C.caps = false; renderCalcForm(); });
$('c-date').value = C.date;
$('c-date').addEventListener('change', e => { C.date = e.target.value || today(); calcOut(); });
function curSec(l) { const s = l.sections.find(s => s.id === C.secId) || l.sections[0]; C.secId = s.id; return s; }
const KM = ['matrix', 'palletKm'], PAL = ['perPallet', 'palletType', 'palletKm', 'palletZone'];
const typesOf = s => s.engine === 'palletZone' ? [{ key: 'EUR', label: 'Paleta / półpaleta' }, { key: 'PACZ', label: 'Paczka' }] : s.data.types;
const kmRow = () => `<div class="row"><label class="f"><span>Kod pocztowy</span><input id="c-code" placeholder="np. 31-481" value="${esc(C.code)}"></label>
      <label class="f"><span>Miejscowość</span><input id="c-city" value="${esc(C.city)}"></label>
      <button id="c-est" style="margin-bottom:12px">Szacuj km</button></div><p class="msg mut" id="c-esth"></p>`;
function renderCalcForm() {
  const l = listById(C.listId), F = $('c-form');
  if (!l) { F.innerHTML = ''; $('c-secs').innerHTML = ''; $('c-flags').innerHTML = ''; calcOut(); return; }
  const s = curSec(l);
  if (s.data.places && !(C.place < s.data.places.length)) C.place = 0;
  if (s.data.vehicles && !(C.vehicle < s.data.vehicles.length)) C.vehicle = 0;
  $('c-secs').innerHTML = l.sections.length > 1 ? l.sections.map(x => `<button data-s="${esc(x.id)}" aria-pressed="${x.id === s.id}">${esc(x.label)}</button>`).join('') : '';
  let h = '';
  if (s.engine === 'matrix') {
    h = `<div class="row"><label class="f"><span>Waga łączna [kg]</span><input id="c-weight" type="number" inputmode="decimal" min="0" value="${esc(C.weight)}"></label>
      <label class="f"><span>Odległość [km]</span><input id="c-km" type="number" inputmode="numeric" min="0" value="${esc(C.km)}"></label></div>
      <div class="row"><label class="f"><span>Kod pocztowy</span><input id="c-code" placeholder="np. 31-481" value="${esc(C.code)}"></label>
      <label class="f"><span>Miejscowość</span><input id="c-city" value="${esc(C.city)}"></label>
      <button id="c-est" style="margin-bottom:12px">Szacuj km</button></div><p class="msg mut" id="c-esth"></p>
      ${s.data.parcel ? `<label class="f"><span>Rodzaj przesyłki</span><select id="c-parcel"><option value="auto">Paleta / drobnica</option><option value="yes">Paczka drobnicowa (do ${s.data.parcel.maxW} kg)</option></select></label>` : ''}`;
  } else if (PAL.includes(s.engine)) {
    const T = typesOf(s), typed = !!T;
    if (typed) C.positions.forEach(p => { if (!T.some(t => t.key === p.type)) p.type = T[0].key; });
    if (s.engine === 'palletKm') h = `<label class="f"><span>Odległość [km]</span><input id="c-km" type="number" inputmode="numeric" min="0" value="${esc(C.km)}"></label>` + kmRow();
    if (s.engine === 'palletZone') h = `<label class="f"><span>Strefa dostawy</span><select id="c-zone">${s.data.zones.map((z, i) => `<option value="${i}" ${C.zone == i ? 'selected' : ''}>${esc(z.label)}</option>`).join('')}</select></label>`;
    h += `<div class="f"><span>Palety — ilość i waga łączna pozycji (stawka liczona za każdą paletę)</span></div><div id="c-pos">` +
      C.positions.map((p, i) => `<div class="pos" data-i="${i}">
        ${typed ? `<select data-k="type" aria-label="Rodzaj palety">${T.map(t => `<option value="${esc(t.key)}" ${p.type === t.key ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>` : `<span class="mut small">Pozycja ${i + 1}</span>`}
        <input data-k="qty" type="number" min="1" inputmode="numeric" value="${esc(p.qty)}" aria-label="Ilość palet">
        <input data-k="weight" type="number" min="0" inputmode="decimal" placeholder="kg łącznie" value="${esc(p.weight)}" aria-label="Waga łączna">
        <label class="chk small"><input data-k="adr" type="checkbox" ${p.adr ? 'checked' : ''}>ADR</label>
        <button class="x" data-del="${i}" aria-label="Usuń pozycję" ${C.positions.length < 2 ? 'disabled' : ''}>×</button></div>`).join('') +
      `</div><button id="c-add">+ Dodaj pozycję</button>`;
  } else if (s.engine === 'zip') {
    h = `<div class="row"><label class="f"><span>Waga łączna [kg]</span><input id="c-weight" type="number" inputmode="decimal" min="0" value="${esc(C.weight)}"></label>
      <label class="f"><span>Kod pocztowy (wystarczą 2 cyfry)</span><input id="c-code" inputmode="numeric" placeholder="np. 31-481" value="${esc(C.code)}"></label></div>
      ${s.data.capsFactor ? `<label class="chk"><input type="checkbox" id="c-caps" ${C.caps ? 'checked' : ''}>Kapsułki (waga × ${s.data.capsFactor}, temperatura)</label>` : ''}`;
  } else if (s.engine === 'routes') {
    h = `<div class="row"><label class="f"><span>Miejscowość</span><select id="c-place">${s.data.places.map((p, i) => `<option value="${i}" ${C.place == i ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label class="f"><span>Waga [kg]</span><input id="c-weight" type="number" inputmode="decimal" min="0" value="${esc(C.weight)}"></label></div>`;
  } else if (s.engine === 'dedicated' && s.data.roundTrip) {
    h = `<label class="f"><span>Pojazd / ładowność</span><select id="c-veh">${s.data.vehicles.map((v, i) => `<option value="${i}" ${C.vehicle == i ? 'selected' : ''}>${esc(v.label)} — ${String(v.km).replace('.', ',')} zł/km</option>`).join('')}</select></label>
      <div class="row"><label class="f"><span>Kod pocztowy odbiorcy</span><input id="c-code" placeholder="np. 31-481" value="${esc(C.code)}"></label>
      <label class="f"><span>Miejscowość</span><input id="c-city" value="${esc(C.city)}"></label>
      <label class="f"><span>Km w jedną stronę</span><input id="c-kmone" type="number" inputmode="numeric" min="0" value="${esc(C.kmOne)}"></label></div>
      <p class="msg mut small" id="c-oneh">Z magazynu Sławęcińska 14, Macierzysz. Liczone tam i z powrotem (× 2). Km szacowane, możesz je poprawić.</p>`;
  } else if (s.engine === 'dedicated') {
    const hr = s.data.vehicles.some(v => v.hour), money = v => String(v).replace('.', ',');
    h = `<label class="f"><span>Pojazd / ładowność</span><select id="c-veh">${s.data.vehicles.map((v, i) => `<option value="${i}" ${C.vehicle == i ? 'selected' : ''}>${esc(v.label)} — ${[v.km && money(v.km) + ' zł/km', v.hour && money(v.hour) + ' zł/h'].filter(Boolean).join(', ')}</option>`).join('')}</select></label>
      <div class="row"><label class="f"><span>Kilometry</span><input id="c-km" type="number" inputmode="numeric" min="0" value="${esc(C.km)}"></label>
      ${hr ? `<label class="f"><span>Godziny</span><input id="c-hours" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(C.hours)}"></label>` : ''}</div>`;
  } else if (s.engine === 'hourly') {
    h = `<label class="f"><span>Pojazd / ładowność</span><select id="c-veh">${s.data.vehicles.map((v, i) => `<option value="${i}" ${C.vehicle == i ? 'selected' : ''}>${esc(v.label)} — ${zl(v.rate)} zł/h</option>`).join('')}</select></label>
      <div class="row">${s.data.presets && s.data.presets.length ? `<label class="f"><span>Kierunek (czas wg cennika)</span><select id="c-pre"><option value="">— wpisz godziny —</option>${s.data.presets.map((p, i) => `<option value="${i}" ${C.preset === String(i) ? 'selected' : ''}>${esc(p.label)} — ${esc(p.hours)} h</option>`).join('')}</select></label>` : ''}
      <label class="f"><span>Liczba godzin</span><input id="c-hours" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(C.hours)}"></label></div>`;
  } else if (s.engine === 'flat') {
    h = `<label class="f"><span>Pojazd / ładowność</span><select id="c-veh">${s.data.vehicles.map((v, i) => `<option value="${i}" ${C.vehicle == i ? 'selected' : ''}>${esc(v.label)} — ${zl(v.price)} zł</option>`).join('')}</select></label>`;
  }
  F.innerHTML = h;
  if ($('c-parcel')) $('c-parcel').value = C.parcel === 'yes' ? 'yes' : 'auto';
  const ex = l.extras || [];
  const flags = [];
  if (!PAL.includes(s.engine) && (ex.some(e => e.trigger === 'adr'))) flags.push(`<label class="chk"><input type="checkbox" id="c-adr" ${C.adr ? 'checked' : ''}>Towar ADR</label>`);
  const t = ex.find(e => e.trigger === 'temp');
  if (t) flags.push(`<label class="chk"><input type="checkbox" id="c-temp" ${s.data.capsFactor && C.caps ? 'checked disabled' : C.temp ? 'checked' : ''}>${esc(t.label)} (+${esc(t.pct)}%)</label>`);
  $('c-flags').innerHTML = flags.join('');
  calcOut();
}
$('c-secs').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (b) { C.secId = b.dataset.s; renderCalcForm(); } });
$('v-calc').addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'c-kmone') C.kmOne = t.value;
  else if ((t.id === 'c-code' || t.id === 'c-city') && $('c-kmone')) {
    C[t.id === 'c-code' ? 'code' : 'city'] = t.value;
    const full = /^\d\d-?\d{3}$/.test(C.code.trim()), p = full || C.city.trim().length > 2 ? G.locate(full ? C.code : '', C.city, new Date().getFullYear()) : null;
    const km = p && G.roadKm(ORIG[curSec(listById(C.listId)).data.origin] || ORIG.MAC, p, S.cfg.factor);
    C.kmOne = km ? String(km) : ''; $('c-kmone').value = C.kmOne;
    $('c-oneh').textContent = km ? `Szacunek: ${km} km w jedną stronę (${p.how}), razem ${2 * km} km. Sprawdź i popraw w razie potrzeby.` : 'Nie rozpoznano miejsca. Podaj kod pocztowy albo wpisz km ręcznie.';
  }
  else if (t.id === 'c-weight') C.weight = t.value; else if (t.id === 'c-km') C.km = t.value;
  else if (t.id === 'c-code') C.code = t.value; else if (t.id === 'c-city') C.city = t.value;
  else if (t.id === 'c-hours') { C.hours = t.value; C.preset = ''; if ($('c-pre')) $('c-pre').value = ''; }
  else if (t.dataset.k) { const i = +t.closest('.pos').dataset.i, k = t.dataset.k; C.positions[i][k] = t.type === 'checkbox' ? t.checked : t.value; }
  else return;
  calcOut();
});
$('v-calc').addEventListener('change', e => {
  const t = e.target, l = listById(C.listId); if (!l) return;
  if (t.id === 'c-veh') C.vehicle = +t.value;
  else if (t.id === 'c-place') C.place = +t.value;
  else if (t.id === 'c-caps') { C.caps = t.checked; if ($('c-temp')) { C.temp = t.checked; $('c-temp').checked = t.checked; $('c-temp').disabled = t.checked; } }
  else if (t.id === 'c-zone') C.zone = +t.value;
  else if (t.id === 'c-pre') { C.preset = t.value; if (t.value !== '') { C.hours = String(curSec(l).data.presets[+t.value].hours); $('c-hours').value = C.hours; } }
  else if (t.id === 'c-adr') C.adr = t.checked; else if (t.id === 'c-temp') C.temp = t.checked;
  else if (t.id === 'c-parcel') C.parcel = t.value;
  else if (t.dataset.k) { const i = +t.closest('.pos').dataset.i; C.positions[i][t.dataset.k] = t.type === 'checkbox' ? t.checked : t.value; }
  else return;
  calcOut();
});
$('v-calc').addEventListener('click', e => {
  const t = e.target;
  if (t.id === 'c-add') { C.positions.push({ type: C.positions[0].type, qty: 1, weight: '', adr: false }); renderCalcForm(); }
  else if (t.dataset.del != null) { C.positions.splice(+t.dataset.del, 1); renderCalcForm(); }
  else if (t.id === 'c-est') {
    const p = G.locate(C.code, C.city, new Date().getFullYear());
    const key = kmKey(p.code, C.city), saved = S.km[key];
    const km = saved ? saved.km : G.roadKm(ORIG[S.cfg.origin] || ORIG.KOP, p, S.cfg.factor);
    if (km == null) { $('c-esth').textContent = 'Nie rozpoznano miejsca — wpisz km ręcznie.'; return; }
    C.km = String(km); $('c-km').value = C.km;
    $('c-esth').textContent = saved ? `Zapamiętana odległość dla ${p.code || C.city}: ${km} km` : `Szacunek: ${km} km (${p.how}). Sprawdź i popraw w razie potrzeby.`;
    calcOut();
  }
});
function calcInput(l, s) {
  const pos = C.positions.map(p => ({ type: p.type, qty: pnum(p.qty) || 1, weight: pnum(p.weight) || 0, adr: !!p.adr }));
  return { weight: pnum(C.weight), km: pnum(C.km), parcel: C.parcel === 'yes' ? true : false, positions: PAL.includes(s.engine) ? pos : [], code: C.code, caps: !!C.caps, place: C.place | 0, kmOne: pnum(C.kmOne), zone: s.engine === 'palletZone' ? Math.min(C.zone | 0, s.data.zones.length - 1) : null, vehicle: C.vehicle, hours: pnum(C.hours), adr: !PAL.includes(s.engine) && !!C.adr && (l.extras || []).some(e => e.trigger === 'adr'), temp: !!C.temp };
}
const surTxt = sc => (sc.road && sc.fuel ? 'z dodatkiem drogowym i korektą paliwową' : sc.road ? 'z dodatkiem drogowym' : 'z korektą paliwową');
const list_main = l => l.mainTotal && l.surcharge && (l.surcharge.road || l.surcharge.fuel);
function quoteHtml(q, list) {
  const lines = q.lines.map(x => `<tr><td class="small mut">${esc(x.label)}${x.adr ? ' · ADR' : ''}</td><td class="n small">${zl(x.amount)}</td></tr>`).join('');
  const ex = q.extras.map(x => `<tr class="hl"><td>${esc(x.label)} +${esc(x.pct)}%</td><td class="n">${zl(x.amount)}</td></tr>`).join('');
  const sc = list.surcharge || {};
  const rd = sc.road ? `<tr class="small mut"><td>Dodatek drogowy ${q.road ? esc(q.road.pct) + '%' : '<span class="warn">(brak stawki)</span>'}</td><td class="n">${q.road ? zl(q.road.amount) : '—'}</td></tr>` : '';
  const fu = sc.fuel ? `<tr class="small mut"><td>Korekta paliwowa ${q.fuel ? esc(q.fuel.pct) + '%' : '<span class="warn">(brak stawki)</span>'}</td><td class="n">${q.fuel ? zl(q.fuel.amount) : '—'}</td></tr>` : '';
  return `<table class="res"><tr><td><b>Podstawa</b></td><td class="n"><b>${zl(q.base)}</b></td></tr>${lines}${ex}
    <tr class="tot${list.mainTotal ? '' : ' hl'}"><td>Kwota${ex ? ' z dopłatami ' + q.extras.map(x => esc(x.label.split(' ')[0])).join(' + ') : ''}</td><td class="n">${zl(q.subtotal)} zł</td></tr>
    ${list.mainTotal && (rd || fu) ? `${(rd + fu).replaceAll('class="small mut"', '')}
    <tr class="tot hl"><td>Razem ${surTxt(sc)}</td><td class="n">${zl(q.total)} zł</td></tr>` : rd || fu ? `<tr class="small mut"><td colspan="2" style="padding-top:12px">Dopłaty liczone od ${q.surBase === q.base ? 'podstawy' : 'kwoty z ADR / temperaturą'} (${zl(q.surBase)} zł):</td></tr>${rd}${fu}
    <tr class="small mut"><td>${surTxt(sc).replace(/^z/, 'Z')}</td><td class="n">${zl(q.total)} zł</td></tr>` : ''}</table>`;
}
function calcOut() {
  const O = $('c-out'), l = listById(C.listId);
  persistCalc();
  if (!l) { O.innerHTML = `<p class="mut">${S.lists.length ? 'Wybierz cennik.' : 'Brak cenników w bazie.'}</p>`; return; }
  const s = curSec(l), q = E.quote(l, s.id, calcInput(l, s), ctxFor(l, C.date));
  const sc = l.surcharge || {};
  const scTxt = sc.provider ? `Dopłaty wg ${esc(sc.provider)}: ${[sc.road && 'dodatek drogowy', sc.fuel && 'korekta paliwowa'].filter(Boolean).join(' + ') || 'brak'}` : 'Bez dopłat';
  if (!q.ok) { O.innerHTML = `<p class="mut small">${esc(l.name)} · ${esc(s.label)}</p><p class="msg">${q.errors.map(esc).join('<br>')}</p>`; return; }
  O.innerHTML = `<p class="mut small" style="margin:0 0 6px">${esc(l.name)} · ${esc(s.label)}</p>
    <div class="big">${zl(q.main)} zł</div><p class="mut small" style="margin:4px 0 14px">netto${q.extras.length ? ', z dopłatami ' + q.extras.map(x => esc(x.label.split(' ')[0])).join(' + ') : ''} ${list_main(l) ? `· ${surTxt(sc)} ` : sc.provider && (sc.road || sc.fuel) ? `· ${surTxt(sc)}: ${zl(q.total)} zł ` : ''}· ${scTxt}</p>
    ${quoteHtml(q, l)}
    ${q.warnings.map(w => `<p class="msg warn">${esc(w)}</p>`).join('')}${q.info.map(w => `<p class="msg mut small">${esc(w)}</p>`).join('')}
    <button id="c-copy" style="margin-top:10px">Kopiuj wynik</button>`;
  $('c-copy').onclick = () => {
    const t = [`${l.short} — ${s.label}`, `Podstawa: ${zl(q.base)} zł`, ...q.extras.map(x => `${x.label} +${x.pct}%: ${zl(x.amount)} zł`), `Kwota: ${zl(q.subtotal)} zł`, q.road ? `Dodatek drogowy ${q.road.pct}%: ${zl(q.road.amount)} zł` : '', q.fuel ? `Korekta paliwowa ${q.fuel.pct}%: ${zl(q.fuel.amount)} zł` : '', `Z dodatkiem drogowym i korektą: ${zl(q.total)} zł`].filter(Boolean).join('\n');
    navigator.clipboard.writeText(t).then(() => toast('Skopiowano wynik', 'ok'), () => toast('Nie udało się skopiować', 'warn'));
  };
}
function persistCalc() { lsSet('cennik.calc', C); }
{ const saved = lsGet('cennik.calc'); if (saved && typeof saved === 'object') { Object.assign(C, saved); if (!Array.isArray(C.positions) || !C.positions.length) C.positions = [{ type: '', qty: 1, weight: '', adr: false }]; $('c-date').value = C.date || today(); } }

/* ---------- km ---------- */
function kmKey(code, city) { const c = String(code || '').replace(/[^\d-]/g, ''); return /^\d\d-\d\d\d$/.test(c) ? c : 'm-' + (G.norm(city) || 'x').slice(0, 40); }

/* ---------- IMPORT TMS ---------- */
function dropZone(zone, input, fn) {
  input.addEventListener('change', () => { if (input.files[0]) fn(input.files[0]); input.value = ''; });
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('hot'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('hot'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('hot'); const f = e.dataTransfer.files[0]; if (f) fn(f); });
}
dropZone($('t-drop'), $('t-file'), async f => {
  try {
    if (!window.XLSX) throw new Error('Biblioteka Excel jeszcze się ładuje — spróbuj za chwilę');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    const T = window.TMS.parse(aoa);
    S.tms = { name: f.name.replace(/\.[^.]+$/, ''), aoa, ...T, over: {} };
    recomputeTms();
  } catch (e) { $('t-out').innerHTML = `<p class="msg bad">${esc(e.message || e)}</p>`; }
});
function tmsRowCalc(r) {
  const l = listByMws(r.mws); r.list = l; r.q = null; r.km = null; r.kmHow = '';
  if (!l) return;
  const s = l.sections.find(x => x.tms) || l.sections[0]; r.sec = s;
  const o = S.tms.over[r.i] || {};
  const said = r.notes + ' ' + r.mag, autoTemp = l.tempMatch ? new RegExp(l.tempMatch, 'i').test(said) : r.temp;
  const adr = o.adr ?? r.adr, temp = o.temp ?? autoTemp;
  const inp = { weight: r.wsum, positions: r.positions.map(p => ({ ...p, adr: o.adr === false ? false : p.adr || (o.adr === true) })), adr: s.engine === 'matrix' || s.engine === 'zip' ? adr : false, temp, caps: /\bKAPS/i.test(r.notes), fromTms: true };
  if (s.engine === 'zip') inp.positions.forEach(p => { p.adr = false; });
  const place = o.code ? G.locate(o.code, r.city, S.tms.year) : G.locate(r.codeRaw, r.city, S.tms.year), alts = typeof r.codeRaw === 'number' ? G.postalCandidates(r.codeRaw, S.tms.year) : [];
  r.alts = alts.length > 1 && (o.code || !place.sure) ? alts : null;
  if (KM.includes(s.engine)) {
    const p = place; r.code = p.code;
    const key = kmKey(p.code, r.city); r.kmKey = key;
    if (o.km != null) { r.km = o.km; r.kmHow = 'wpisane'; }
    else if (S.km[key]) { r.km = S.km[key].km; r.kmHow = 'zapamiętane'; }
    else { r.km = G.roadKm(ORIG[S.cfg.origin] || ORIG.KOP, p, S.cfg.factor); r.kmHow = 'szacunek: ' + p.how + (p.sure ? '' : ' (kod niepewny)'); }
    inp.km = r.km;
  } else { r.code = place.code; inp.code = r.code; }
  // stała trasa stosowana także w imporcie (np. UNIVAR Małopole powyżej 5000 kg)
  let secId = s.id;
  for (const x of l.sections) if (x.engine === 'routes') { const i = x.data.places.findIndex(p => p.tms && G.norm(p.name) === G.norm(r.city) && r.wsum > (p.over || 0)); if (i >= 0) { secId = x.id; inp.place = i; } }
  r.q = E.quote(l, secId, inp, ctxFor(l, r.date || today()));
  if (r.alts && !o.code) r.q.warnings.push('Kod pocztowy zniekształcony przez Excel — wybierz właściwy');
  r.adrNow = adr; r.tempNow = temp;
}
function recomputeTms() { if (!S.tms) return; S.tms.rows.forEach(tmsRowCalc); renderTms(); }
function posTxt(r) { return r.positions.map(p => `${p.qty}× ${p.type || '?'} ${Math.round(p.weight)} kg${p.adr ? ' ADR' : ''}`).join(', '); }
const posHtml = r => r.positions.map(p => `<span style="white-space:nowrap">${esc(`${p.qty}× ${p.type || '?'} ${Math.round(p.weight)} kg`)}${p.adr ? ' <b>ADR</b>' : ''}</span>`).join('<br>');
function renderTms() {
  const T = S.tms, rows = T.rows, priced = rows.filter(r => r.list);
  const by = {};
  priced.forEach(r => { const k = r.list.short; by[k] = by[k] || { n: 0, base: 0, sub: 0, total: 0, err: 0 }; by[k].n++; if (r.q.ok) { by[k].base += r.q.base; by[k].sub += r.q.main; by[k].total += r.q.total; } else by[k].err++; });
  const tot = priced.reduce((a, r) => a + (r.q.ok ? r.q.total : 0), 0), sub = priced.reduce((a, r) => a + (r.q.ok ? r.q.main : 0), 0);
  const warnMonths = [...new Set(priced.flatMap(r => r.q.warnings.filter(w => /Brak stawek/.test(w))))];
  const visible = S.showAll ? rows : priced;
  $('t-out').innerHTML = `<div class="sum"><div><span class="mut small">Plik</span><b>${esc(T.name)}</b><span class="small mut">${rows.length} wierszy, ${priced.length} z cennikiem</span></div>
    ${Object.entries(by).map(([k, v]) => `<div><span class="mut small">${esc(k)} · ${v.n} zleceń${v.err ? `, <span class="bad">${v.err} bez wyceny</span>` : ''}</span><b>${zl(v.sub)} zł</b><span class="small mut">podstawa ${zl(v.base)} · z korektą i dodatkiem ${zl(v.total)} zł</span></div>`).join('')}
    <div style="background:var(--cob);color:#fff"><span class="small">Razem (kwoty główne)</span><b>${zl(sub)} zł</b><span class="small" style="opacity:.8">z korektą i dodatkiem ${zl(tot)} zł</span></div></div>
    ${warnMonths.map(w => `<p class="msg warn">${esc(w)} — uzupełnij w zakładce Dopłaty.</p>`).join('')}
    <div class="tool"><button class="pri" id="t-x">Pobierz uzupełniony plik (.xlsx)</button><button id="t-c">Kopiuj tabelę</button>
    <label class="chk small"><input type="checkbox" id="t-all" ${S.showAll ? 'checked' : ''}>Pokaż wiersze bez cennika (${rows.length - priced.length})</label></div>
    <p class="mut small">Km, ADR i temperaturę można poprawić w tabeli — kwoty przeliczą się od razu, a poprawione km zostaną zapamiętane dla kodu pocztowego.</p>
    <div class="scroll"><table id="t-table" class="stack"><thead><tr><th>Nr</th><th>Data</th><th>Cennik</th><th>Odbiorca</th><th>Kod / miasto</th><th>Palety</th><th class="n">Waga</th><th>ADR</th><th>Temp.</th><th class="n">Km</th><th class="n">Podstawa</th><th class="n">ADR / temp.</th><th class="n">Kwota</th><th class="n">Drogowy</th><th class="n">Paliwowy</th><th class="n">Z korektą</th><th>Uwagi</th></tr></thead>
    <tbody>${visible.map(rowHtml).join('')}</tbody></table></div>`;
}
function rowHtml(r) {
  const q = r.q;
  if (!r.list) return `<tr class="mut"><td>${esc(r.nr)}</td><td>${esc(r.date)}</td><td>${esc(r.mws)}</td><td>${esc(r.name)}</td><td>${esc(r.city)}</td><td class="small">${esc(posTxt(r))}</td><td class="n">${esc(r.wsum)}</td><td></td><td></td><td></td><td colspan="6" class="small">brak cennika dla „${esc(r.mws)}”</td></tr>`;
  const ex = q.extras.reduce((a, x) => a + x.amount, 0);
  const notes = [...q.errors.map(x => `<span class="bad">${esc(x)}</span>`), ...q.info.filter(x => /^(Kapsułki|Netto)/.test(x)).map(x => `<span>${esc(x)}</span>`), ...q.warnings.filter(w => !/Brak stawek/.test(w)).map(x => `<span class="warn">${esc(x)}</span>`), r.notes ? `<span class="mut">${esc(r.notes)}</span>` : ''].filter(Boolean).join('<br>');
  const kmCell = KM.includes(r.sec.engine) ? `<input type="number" min="1" data-km="${r.i}" value="${esc(r.km ?? '')}" title="${esc(r.kmHow)}" aria-label="Km">` : '';
  return `<tr data-r="${r.i}" class="${q.ok ? '' : 'err'}"><td>${esc(r.nr)}</td><td>${esc(r.date)}</td><td><b>${esc(r.list.short)}</b></td><td>${esc(r.name)}</td><td>${r.alts ? `<select data-zip="${r.i}" aria-label="Kod pocztowy" style="min-height:34px;padding:2px 4px;width:92px">${r.alts.map(z => `<option ${z === r.code ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select>` : esc(r.code)} ${esc(r.city)}</td>
    <td class="small">${posHtml(r)}</td><td class="n">${esc(r.wsum)}</td>
    <td><input type="checkbox" data-adr="${r.i}" ${r.adrNow ? 'checked' : ''} aria-label="ADR"></td><td><input type="checkbox" data-temp="${r.i}" ${r.tempNow ? 'checked' : ''} aria-label="Temperatura"></td>
    <td class="n">${kmCell}</td><td class="n">${q.ok ? zl(q.base) : '—'}</td><td class="n${ex ? ' hl' : ''}">${ex ? zl(ex) : ''}</td><td class="n hl"><b>${q.ok ? zl(q.main) : '—'}</b></td><td class="n small mut">${q.road ? zl(q.road.amount) : ''}</td><td class="n small mut">${q.fuel ? zl(q.fuel.amount) : ''}</td>
    <td class="n small mut">${q.ok ? zl(q.total) : '—'}</td><td class="small">${notes}</td></tr>`;
}
$('t-out').addEventListener('change', async e => {
  const t = e.target; if (!S.tms) return;
  if (t.id === 't-all') { S.showAll = t.checked; renderTms(); return; }
  const i = +(t.dataset.km ?? t.dataset.adr ?? t.dataset.temp ?? t.dataset.zip); if (isNaN(i)) return;
  const o = S.tms.over[i] = S.tms.over[i] || {};
  const r = S.tms.rows.find(x => x.i === i);
  if (t.dataset.km != null) {
    const v = Math.round(pnum(t.value)); if (!v) return; o.km = v;
    if (r && r.kmKey) { S.km[r.kmKey] = { km: v, city: r.city, code: r.code || '', at: today() }; dbWrite('km/' + r.kmKey, S.km[r.kmKey]); }
  } else if (t.dataset.zip != null) o.code = t.value;
  else if (t.dataset.adr != null) o.adr = t.checked; else o.temp = t.checked;
  recomputeTms();
});
$('t-out').addEventListener('click', async e => {
  if (e.target.id === 't-c') {
    const rows = S.tms.rows.filter(r => r.list);
    const t = [['Nr', 'Data', 'Cennik', 'Odbiorca', 'Kod', 'Miasto', 'Waga', 'Km', 'Podstawa', 'ADR/temp.', 'Kwota', 'Drogowy', 'Paliwowy', 'Z korektą'].join('\t'),
      ...rows.map(r => [r.nr, r.date, r.list.short, r.name, r.code, r.city, r.wsum, r.km ?? '', r.q.ok ? r.q.base : '', r.q.extras.reduce((a, x) => a + x.amount, 0) || '', r.q.ok ? r.q.main : '', r.q.road ? r.q.road.amount : '', r.q.fuel ? r.q.fuel.amount : '', r.q.ok ? r.q.total : ''].map(v => typeof v === 'number' ? String(v).replace('.', ',') : v).join('\t'))].join('\n');
    navigator.clipboard.writeText(t).then(() => toast('Skopiowano — wklej do Excela', 'ok'), () => toast('Nie udało się skopiować', 'warn'));
  }
  if (e.target.id === 't-x') exportTms();
});
async function exportTms() {
  const T = S.tms;
  const add = ['Cennik', 'Km', 'Podstawa', 'Dopłaty ADR/temp.', 'Kwota', 'Dodatek drogowy %', 'Dodatek drogowy', 'Korekta paliwowa %', 'Korekta paliwowa', 'Razem z korektą i dodatkiem', 'Uwagi wyceny'];
  const out = T.aoa.map((row, idx) => {
    const r = row.slice();
    if (idx === T.headRow) return [...r, ...add];
    const x = T.rows.find(y => y.i === idx);
    if (!x || !x.list) return r;
    const q = x.q;
    return [...r, x.list.short, x.km ?? '', q.ok ? q.base : '', q.extras.reduce((a, e) => a + e.amount, 0) || '', q.ok ? q.main : '', q.road ? q.road.pct : '', q.road ? q.road.amount : '', q.fuel ? q.fuel.pct : '', q.fuel ? q.fuel.amount : '', q.ok ? q.total : '', [...q.errors, ...q.warnings, ...q.info].join('; ')];
  });
  const ws = XLSX.utils.aoa_to_sheet(out); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Wycena');
  const data = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  window.saveFile(T.name + '_wycena.xlsx', new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

/* ---------- PODGLĄD CENNIKA (z różnicami i edycją) ---------- */
const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
const setP = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { a = a[k]; }); a[ks[ks.length - 1]] = v; };
function cell(data, path, diff, edit, money = true) {
  const v = getP(data, path), old = diff ? diff[path] : undefined;
  if (edit) return `<td class="n"><input class="ed" data-p="${esc(path)}" value="${esc(v)}" inputmode="decimal"></td>`;
  return `<td class="n${old !== undefined ? ' chg' : ''}" ${old !== undefined ? `title="było: ${esc(old)}"` : ''}>${old !== undefined ? `<s class="mut small">${money ? zl(old) : esc(old)}</s> ` : ''}${money ? zl(v) : esc(v)}</td>`;
}
const txt = (v, path, edit) => (edit ? `<input class="ed t" data-t="${esc(path)}" value="${esc(v)}" aria-label="Opis">` : esc(v));
const rowDel = (path, i, edit) => (edit ? `<td><button data-rdel="${path}.${i}" aria-label="Usuń wiersz" style="min-height:32px;padding:2px 10px">×</button></td>` : '');
const rowAdd = (path, edit) => (edit ? `<button data-radd="${path}" style="margin-top:8px">+ Dodaj wiersz</button>` : '');
function secHtml(sec, diff, edit) {
  const D = sec.data; let h = '';
  if (sec.engine === 'matrix') {
    D.tables.forEach((t, ti) => {
      h += `<p class="small mut">Waga ${t.wBands[0][0]}–${t.wBands[t.wBands.length - 1][1]} kg · wiersze: odległość w km</p><div class="scroll"><table><thead><tr><th>km \\ kg</th>${t.wBands.map(w => `<th class="n">${w[0]}–${w[1]}</th>`).join('')}</tr></thead><tbody>` +
        t.kmBands.map((k, r) => `<tr><th>${k[0]}–${k[1]}</th>${t.wBands.map((w, c) => cell(D, `tables.${ti}.prices.${r}.${c}`, diff, edit)).join('')}</tr>`).join('') + '</tbody></table></div>';
    });
    if (D.parcel) h += `<p class="small mut">Paczka drobnicowa do ${D.parcel.maxW} kg (${D.parcel.types.join(', ')})</p><div class="scroll"><table style="max-width:360px"><tbody>` + D.parcel.kmBands.map((k, i) => `<tr><th>${k[0]}–${k[1]} km</th>${cell(D, `parcel.prices.${i}`, diff, edit)}</tr>`).join('') + '</tbody></table></div>';
  } else if (sec.engine === 'palletKm') {
    const hd = x => `<thead><tr><th>${x}</th>${D.kmBands.map(k => `<th class="n">${k[1] >= 9999 ? 'pow. ' + (k[0] - 1) : 'do ' + k[1]} km</th>`).join('')}</tr></thead>`;
    if (D.light) h += `<p class="small mut">Lekkie przesyłki: cena za całą przesyłkę</p><div class="scroll"><table>${hd('waga')}<tbody>${D.light.max.map((m, r) => `<tr><th>do ${m} kg</th>${D.kmBands.map((k, c) => cell(D, `light.prices.${r}.${c}`, diff, edit)).join('')}</tr>`).join('')}</tbody></table></div>`;
    D.tables.forEach((t, ti) => { h += `<p class="small mut">${esc(t.label)}: cena za paletę wg liczby palet w przesyłce</p><div class="scroll"><table>${hd('palet')}<tbody>${t.rows.map((w, r) => `<tr><th>${w[0] === w[1] ? w[0] : w[0] + '–' + w[1]}</th>${D.kmBands.map((k, c) => cell(D, `tables.${ti}.prices.${r}.${c}`, diff, edit)).join('')}</tr>`).join('')}</tbody></table></div>`; });
  } else if (sec.engine === 'palletZone') {
    h = `<table style="max-width:560px"><thead><tr><th>Strefa</th><th>Palet w przesyłce</th><th class="n">Stawka zł</th></tr></thead><tbody>${D.zones.map((z, zi) => z.rows.map((r, i) => `<tr><td>${esc(z.label)}</td><td>${r.to >= 999 ? 'od ' + r.from : r.from + '–' + r.to}</td>${cell(D, `zones.${zi}.rows.${i}.price`, diff, edit)}</tr>`).join('')).join('')}<tr><td>Paczka</td><td>cała Polska</td>${cell(D, 'parcel.price', diff, edit)}</tr></tbody></table>` +
      D.zones.filter(z => z.prefixes).map(z => `<p class="small mut">${esc(z.label)}: kody ${esc(z.prefixes.join(', '))}${z.except ? ' bez ' + esc(z.except.map(x => x.slice(0, 2) + '-' + x.slice(2) + 'xx').join(', ')) : ''}</p>`).join('');
  } else if (sec.engine === 'zip') {
    h = `<p class="small mut">Cena za przesyłkę wg łącznej wagi i dwóch pierwszych cyfr kodu${D.capsFactor ? `. Kapsułki: waga × ${D.capsFactor}` : ''}${D.tare ? `. Przy imporcie TMS od wagi odejmowane są palety: ${esc(Object.entries(D.tare).map(([k, v]) => `${k} ${v} kg`).join(', '))}` : ''}</p><div class="scroll" style="max-height:70vh;overflow-y:auto"><table><thead><tr><th>kod \\ kg</th>${D.wBands.map(w => `<th class="n">${w[0]}–${w[1]}</th>`).join('')}</tr></thead><tbody>${D.codes.map((k, r) => `<tr><th>${esc(k)}</th>${D.wBands.map((w, c) => cell(D, `prices.${r}.${c}`, diff, edit)).join('')}</tr>`).join('')}</tbody></table></div>`;
  } else if (sec.engine === 'routes') {
    h = `<table style="max-width:620px"><thead><tr><th>Miejscowość</th><th>Pojazd</th><th class="n">Do kg</th><th class="n">Stawka zł</th></tr></thead><tbody>${D.places.map((p, i) => p.tiers.map((t, j) => `<tr><td>${esc(p.name)}</td><td>${esc(t.label)}${p.over ? ` (powyżej ${p.over} kg)` : ''}</td>${cell(D, `places.${i}.tiers.${j}.max`, diff, edit, false)}${cell(D, `places.${i}.tiers.${j}.price`, diff, edit)}</tr>`).join('')).join('')}</tbody></table>`;
  } else if (sec.engine === 'dedicated') {
    if (D.roundTrip) h += '<p class="small mut">Odległość z Macierzysza do odbiorcy × 2</p>';
    const hr = D.vehicles.some(v => v.hour), one = (v, i, k) => (v[k] ? cell(D, `vehicles.${i}.${k}`, diff, edit) : '<td class="n">—</td>');
    h += `<table style="max-width:560px"><thead><tr><th>Pojazd</th><th class="n">zł / km</th>${hr ? '<th class="n">zł / godz.</th>' : ''}</tr></thead><tbody>${D.vehicles.map((v, i) => `<tr><td>${esc(v.label)}</td>${one(v, i, 'km')}${hr ? one(v, i, 'hour') : ''}</tr>`).join('')}</tbody></table>`;
  } else if (sec.engine === 'perPallet') {
    h = `<table style="max-width:520px"><thead><tr><th>Waga palety</th><th class="n">Do kg</th><th class="n">Stawka zł</th></tr></thead><tbody>` + D.brackets.map((b, i) => `<tr><td>${txt(b.label, `brackets.${i}.label`, edit)}${b.neutralOnly ? ' <span class="mut small">(bez ADR)</span>' : ''}</td>${cell(D, `brackets.${i}.max`, diff, edit, false)}${cell(D, `brackets.${i}.price`, diff, edit)}${rowDel('brackets', i, edit)}</tr>`).join('') + '</tbody></table>' + rowAdd('brackets', edit);
  } else if (sec.engine === 'palletType') {
    h = `<table style="max-width:560px"><thead><tr><th>Rodzaj palety</th><th class="n">Do kg</th><th class="n">Stawka zł</th></tr></thead><tbody>` + D.rows.map((r, i) => `<tr><td>${edit ? `<select data-t="rows.${i}.type" aria-label="Rodzaj palety">${D.types.map(t => `<option value="${esc(t.key)}" ${t.key === r.type ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>` : esc((D.types.find(t => t.key === r.type) || {}).label || r.type)}</td>${r.max >= 99999 ? '<td class="n">powyżej</td>' : cell(D, `rows.${i}.max`, diff, edit, false)}${cell(D, `rows.${i}.price`, diff, edit)}${rowDel('rows', i, edit)}</tr>`).join('') + '</tbody></table>' + rowAdd('rows', edit) +
      `<p class="small mut">Kody palet z TMS: ${Object.entries(D.map || {}).map(([k, v]) => `${esc(k || '(puste)')} → ${esc((D.types.find(t => t.key === v) || {}).label || v)}`).join(' · ')}</p>`;
  } else if (sec.engine === 'hourly') {
    h = `<table style="max-width:520px"><thead><tr><th>Pojazd</th><th class="n">zł / godz.</th></tr></thead><tbody>` + D.vehicles.map((v, i) => `<tr><td>${txt(v.label, `vehicles.${i}.label`, edit)}</td>${cell(D, `vehicles.${i}.rate`, diff, edit)}${rowDel('vehicles', i, edit)}</tr>`).join('') + '</tbody></table>' + rowAdd('vehicles', edit) +
      ((D.presets && D.presets.length) || edit ? `<table style="max-width:520px;margin-top:10px"><thead><tr><th>Kierunek</th><th class="n">Godzin</th></tr></thead><tbody>` + (D.presets || []).map((p, i) => `<tr><td>${txt(p.label, `presets.${i}.label`, edit)}</td>${cell(D, `presets.${i}.hours`, diff, edit, false)}${rowDel('presets', i, edit)}</tr>`).join('') + '</tbody></table>' + rowAdd('presets', edit) : '');
  } else if (sec.engine === 'flat') {
    h = `<table style="max-width:520px"><thead><tr><th>Pojazd</th><th class="n">Stawka zł</th></tr></thead><tbody>` + D.vehicles.map((v, i) => `<tr><td>${txt(v.label, `vehicles.${i}.label`, edit)}</td>${cell(D, `vehicles.${i}.price`, diff, edit)}${rowDel('vehicles', i, edit)}</tr>`).join('') + '</tbody></table>' + rowAdd('vehicles', edit);
  }
  return h;
}
function diffData(a, b, pre = '', out = {}) {
  if (typeof b !== 'object' || b == null) { if (typeof b === 'number' && a !== b) out[pre] = a === undefined ? '—' : a; return out; }
  for (const k of Object.keys(b)) diffData(a == null ? undefined : a[k], b[k], pre ? pre + '.' + k : k, out);
  return out;
}

/* ---------- CENNIKI ---------- */
const exOf = (l, k) => (l.extras || []).find(x => x.trigger === k);
function renderLists() {
  if (!listById(S.sel)) S.sel = S.lists[0] ? S.lists[0].id : '';
  $('l-nav').innerHTML = S.lists.map(l => `<button class="lcard" data-l="${esc(l.id)}" aria-pressed="${l.id === S.sel}"><b>${esc(l.short)}</b><br>${esc(l.name)}<br><span class="small mut">MWS: ${esc((l.mws || []).join(', '))} · od ${esc(l.validFrom || '?')}</span></button>`).join('') || '<p class="mut">Brak cenników.</p>';
  const l = listById(S.sel), B = $('l-body');
  if (!l) { B.innerHTML = ''; return; }
  const sc = l.surcharge || {};
  B.innerHTML = `<h2 style="font-size:28px">${esc(l.short)} <span class="mut" style="font-size:18px">${esc(l.name)}</span></h2>
    <p class="mut small">Klient: ${esc(l.client || '')} · obowiązuje od ${esc(l.validFrom || '?')} · źródło: ${esc(l.source || '?')}${l.updatedAt ? ' · aktualizacja ' + esc(l.updatedAt.slice(0, 10)) : ''}</p>
    <div class="panel desk" style="margin:14px 0"><h3 style="margin-bottom:10px">Ustawienia</h3>
      <div class="row"><label class="f"><span>Skrót (lista w kalkulatorze)</span><input id="l-short" value="${esc(l.short)}"></label>
      <label class="f"><span>Nazwa</span><input id="l-name" value="${esc(l.name)}"></label>
      <label class="f"><span>Obowiązuje od</span><input id="l-from" type="date" value="${esc(l.validFrom || '')}"></label></div>
      <div class="row"><label class="f"><span>Kody MWS w TMS (po przecinku)</span><input id="l-mws" value="${esc((l.mws || []).join(', '))}"></label>
      <label class="f"><span>Słowa rozpoznające plik cennika</span><input id="l-kw" value="${esc((l.keywords || []).join(', '))}"></label></div>
      <div class="row"><label class="f"><span>Dopłaty wg wskaźników</span><input id="l-prov" value="${esc(sc.provider || '')}" placeholder="np. RABEN, GEODIS (puste = bez dopłat)"></label>
      <label class="chk"><input type="checkbox" id="l-road" ${sc.road ? 'checked' : ''}>Dodatek drogowy</label>
      <label class="chk"><input type="checkbox" id="l-fuel" ${sc.fuel ? 'checked' : ''}>Korekta paliwowa</label>
      <label class="chk"><input type="checkbox" id="l-onx" ${sc.onExtras ? 'checked' : ''}>Licz je od kwoty z ADR / temp.</label></div>
      <div class="row"><label class="chk"><input type="checkbox" id="l-main" ${l.mainTotal ? 'checked' : ''}>Główna kwota już z korektą paliwową i drogowym</label>
      <label class="chk"><input type="checkbox" id="l-round" ${l.round ? 'checked' : ''}>Zaokrąglaj kwotę do pełnych zł</label></div>
      <div class="row">${[['adr', 'Dopłata ADR'], ['temp', 'Dopłata za temperaturę']].map(([k, t]) => `<label class="f" style="flex:0 1 220px"><span>${t} [%] (0 = brak)</span><input id="l-x-${k}" type="number" step="0.1" min="0" value="${esc((exOf(l, k) || {}).pct || 0)}"></label>`).join('')}
      <label class="chk"><input type="checkbox" id="l-x-win" ${(exOf(l, 'temp') || {}).months ? 'checked' : ''}>Temperatura tylko XI–III</label></div>
      <div class="tool"><button class="pri" id="l-save">Zapisz ustawienia</button><button id="l-edit">${S.edit ? 'Zapisz ceny' : 'Edytuj ceny'}</button>${S.edit ? '<button id="l-cancel">Anuluj edycję</button>' : ''}<button id="l-hist">Historia zmian</button><button id="l-del" style="color:var(--bad);border-color:var(--bad)">Usuń cennik</button></div>
      <div id="l-hbox"></div></div>
    ${(l.extras || []).length ? `<p class="small">Dodatki: ${l.extras.map(x => `${esc(x.label)} +${esc(x.pct)}%${x.months ? ' (miesiące ' + x.months.join(', ') + ')' : ''}`).join(' · ')}</p>` : ''}
    <p class="small">Dopłaty: ${sc.provider ? `${esc(sc.provider)} — ${[sc.road && 'dodatek drogowy', sc.fuel && 'korekta paliwowa'].filter(Boolean).join(' + ')}` : 'brak'}</p>
    ${S.edit && S.img ? `<img src="${S.img}" alt="Wgrany obraz cennika" style="max-width:100%;border:1px solid var(--line);border-radius:8px">` : ''}
    ${(S.edit && S.draft ? S.draft : l).sections.map(s => `<div class="sect"><h4>${esc(s.label)}${s.tms ? ' <span class="small mut">· używany przy imporcie TMS</span>' : ''}</h4>${secHtml(s, null, S.edit)}</div>`).join('')}`;
}
$('l-nav').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { S.sel = b.dataset.l; endEdit(); renderLists(); } });
$('l-body').addEventListener('click', async e => {
  const l = listById(S.sel); if (!l) return; const id = e.target.id;
  if (id === 'l-save') {
    const n = clone(l); const split = v => v.split(',').map(x => x.trim()).filter(Boolean);
    n.short = $('l-short').value.trim() || n.id; n.name = $('l-name').value.trim(); n.validFrom = $('l-from').value;
    n.mws = split($('l-mws').value).map(x => x.toUpperCase()); n.keywords = split($('l-kw').value).map(x => x.toUpperCase());
    n.surcharge = { provider: $('l-prov').value.trim().toUpperCase(), road: $('l-road').checked, fuel: $('l-fuel').checked, ...($('l-onx').checked ? { onExtras: true } : {}) };
    n.mainTotal = $('l-main').checked; n.round = $('l-round').checked;
    n.extras = n.extras || [];
    for (const k of ['adr', 'temp']) {
      const pct = pnum($('l-x-' + k).value) || 0; let x = exOf(n, k);
      if (!pct) { n.extras = n.extras.filter(y => y !== x); continue; }
      if (!x) { x = { id: k, label: k === 'adr' ? 'ADR' : 'Temperatura kontrolowana', trigger: k }; n.extras.push(x); }
      x.pct = pct;
      if (k === 'temp') { if ($('l-x-win').checked) x.months = x.months || [11, 12, 1, 2, 3]; else delete x.months; }
    }
    if (await saveList(n, l, 'zmiana ustawień')) { renderLists(); toast('Zapisano ustawienia ' + n.short, 'ok'); }
  } else if (id === 'l-edit') {
    if (!S.edit) { startEdit(l); return; }
    if (!readDraft()) return;
    for (const { data: D } of S.draft.sections) for (const k of ['brackets', 'rows']) if (D[k]) D[k].sort((a, b) => (k === 'rows' ? D.types.findIndex(t => t.key === a.type) - D.types.findIndex(t => t.key === b.type) : 0) || a.max - b.max);
    const n = clone(l); n.sections = S.draft.sections; if (S.imgName) n.source = S.imgName;
    endEdit(); if (await saveList(n, l, 'ręczna edycja cen')) toast('Zapisano ceny', 'ok'); renderLists();
  } else if (id === 'l-cancel') { endEdit(); renderLists(); }
  else if (e.target.dataset.radd || e.target.dataset.rdel) {
    if (!readDraft()) return;
    const box = e.target.closest('.sect'), D = S.draft.sections[[...document.querySelectorAll('#l-body .sect')].indexOf(box)].data;
    if (e.target.dataset.rdel) { const [k, i] = e.target.dataset.rdel.split('.'); if (D[k].length < 2 && k !== 'presets') { toast('Musi zostać co najmniej jeden wiersz', 'warn'); return; } D[k].splice(+i, 1); }
    else { const k = e.target.dataset.radd, a = D[k] = D[k] || []; const n = a.length ? clone(a[a.length - 1]) : { label: '', hours: 0 }; if ('label' in n) n.label = ''; delete n.neutralOnly; for (const p of ['price', 'rate', 'hours']) if (p in n) n[p] = 0; a.push(n); }
    renderLists();
  }
  else if (id === 'l-hist') showHistory(l);
  else if (id === 'l-del') confirmBox(`Usunąć cennik ${esc(l.short)} z bazy? Kopia zostanie w historii.`, async () => { await dbWrite('historia/' + l.id + '_' + Date.now(), { listId: l.id, at: new Date().toISOString(), reason: 'usunięcie', list: l }); await dbDel('cenniki/' + l.id); toast('Usunięto ' + l.short, 'ok'); });
  else if (e.target.dataset.restore) {
    const h = S.hist && S.hist[+e.target.dataset.restore]; if (!h) return;
    confirmBox(`Przywrócić wersję z ${esc(h.at.slice(0, 16).replace('T', ' '))}?`, async () => { if (await saveList(migrate(h.list), l, 'przywrócenie wersji')) toast('Przywrócono', 'ok'); });
  }
});
function startEdit(l) { S.edit = true; S.draft = clone(l); renderLists(); }
function endEdit() { S.edit = false; S.draft = null; if (S.img) URL.revokeObjectURL(S.img); S.img = S.imgName = ''; }
function readDraft() {
  let bad = 0;
  document.querySelectorAll('#l-body .sect').forEach((box, si) => {
    const D = S.draft.sections[si].data;
    box.querySelectorAll('[data-p]').forEach(i => { const v = pnum(i.value); i.style.borderColor = isNaN(v) ? 'var(--bad)' : ''; if (isNaN(v)) bad++; else setP(D, i.dataset.p, v); });
    box.querySelectorAll('[data-t]').forEach(i => setP(D, i.dataset.t, i.value.trim()));
  });
  if (bad) toast(`${bad} pól ma niepoprawną liczbę`, 'bad');
  return !bad;
}
async function saveList(n, old, reason) {
  n.updatedAt = new Date().toISOString();
  if (old) await dbWrite('historia/' + old.id + '_' + Date.now(), { listId: old.id, at: n.updatedAt, reason, list: old });
  return dbWrite('cenniki/' + n.id, n);
}
async function showHistory(l) {
  const box = $('l-hbox'); if (!S.db) { box.textContent = 'Baza niedostępna.'; return; }
  box.innerHTML = '<p class="mut small">Wczytywanie…</p>';
  try {
    const s = await S.db.collection('historia').where('listId', '==', l.id).get();
    S.hist = s.docs.map(d => d.data()).sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 15);
    box.innerHTML = S.hist.length ? `<table><thead><tr><th>Kiedy</th><th>Powód</th><th>Wersja od</th><th></th></tr></thead><tbody>${S.hist.map((h, i) => `<tr><td>${esc(h.at.slice(0, 16).replace('T', ' '))}</td><td>${esc(h.reason)}</td><td>${esc(h.list.validFrom || '')}</td><td><button data-restore="${i}">Przywróć</button></td></tr>`).join('')}</tbody></table>` : '<p class="mut small">Brak wcześniejszych wersji.</p>';
  } catch (e) { box.textContent = 'Nie udało się wczytać historii.'; }
}
function confirmBox(html, yes) {
  const d = $('dlg');
  d.innerHTML = `<div style="position:fixed;inset:0;background:#0008;display:grid;place-items:center;z-index:9;padding:16px"><div class="panel" style="background:var(--bg);max-width:440px"><p>${html}</p><div class="tool"><button class="pri" id="dy">Tak</button><button id="dn">Nie</button></div></div></div>`;
  $('dy').onclick = async () => { d.innerHTML = ''; await yes(); }; $('dn').onclick = () => { d.innerHTML = ''; };
}

/* ---------- DOPŁATY ---------- */
function providers() { return [...new Set([...S.lists.map(l => l.surcharge && l.surcharge.provider).filter(Boolean), ...S.rates.map(r => r.provider)])].sort(); }
function renderRates() {
  const pv = providers(), months = [...new Set(S.rates.map(r => r.month))].sort().reverse();
  const cur = today().slice(0, 7); if (!months.includes(cur)) months.unshift(cur);
  const val = (p, m, k) => { const r = S.rates.find(x => x.provider === p && x.month === m); return r && r[k] != null ? r[k] : ''; };
  $('r-table').innerHTML = pv.length ? `<div class="scroll"><table><thead><tr><th>Miesiąc</th>${pv.map(p => `<th class="n">${esc(p)} paliwowa %</th><th class="n">${esc(p)} drogowy %</th>`).join('')}</tr></thead><tbody>
    ${months.map(m => `<tr><th>${esc(m)}</th>${pv.map(p => ['fuel', 'road'].map(k => `<td class="n"><input class="ed" style="width:84px" data-rp="${esc(p)}" data-rm="${esc(m)}" data-rk="${k}" value="${esc(val(p, m, k))}" inputmode="decimal"></td>`).join('')).join('')}</tr>`).join('')}
    </tbody></table></div><div class="row" style="margin-top:12px"><label class="f" style="flex:0 1 200px"><span>Dodaj miesiąc</span><input type="month" id="r-new"></label><button id="r-add" style="margin-bottom:12px">Dodaj</button></div>`
    : '<p class="mut">Brak cenników z dopłatami.</p>';
  $('r-origin').value = S.cfg.origin; $('r-factor').value = S.cfg.factor;
  renderKm();
}
$('r-table').addEventListener('change', async e => {
  const t = e.target; if (!t.dataset.rp) return;
  const p = t.dataset.rp, m = t.dataset.rm, id = p.replace(/[^A-Za-z0-9_-]/g, '') + '_' + m;
  const r = Object.assign({ provider: p, month: m, fuel: null, road: null }, S.rates.find(x => x.provider === p && x.month === m) || {});
  const v = t.value.trim() === '' ? null : pnum(t.value); if (v != null && isNaN(v)) { toast('Niepoprawna liczba', 'bad'); return; }
  r[t.dataset.rk] = v;
  const i = S.rates.findIndex(x => x.provider === p && x.month === m); if (i >= 0) S.rates[i] = r; else S.rates.push(r);
  if (await dbWrite('doplaty/' + id, r)) toast(`Zapisano ${p} ${m}`, 'ok');
  if (S.tms) recomputeTms(); calcOut();
});
$('r-table').addEventListener('click', e => { if (e.target.id === 'r-add') { const m = $('r-new').value; if (!m) return; providers().forEach(p => { if (!S.rates.find(x => x.provider === p && x.month === m)) S.rates.push({ provider: p, month: m, fuel: null, road: null }); }); renderRates(); } });
$('r-origin').addEventListener('change', e => { S.cfg.origin = e.target.value; dbWrite('config/app', { ...S.cfg }); if (S.tms) recomputeTms(); });
$('r-factor').addEventListener('change', e => { const v = pnum(e.target.value); if (v >= 1 && v <= 2) { S.cfg.factor = v; dbWrite('config/app', { ...S.cfg }); if (S.tms) recomputeTms(); } });
function renderKm() {
  const ks = Object.entries(S.km).sort((a, b) => a[0].localeCompare(b[0]));
  $('r-km').innerHTML = `<h4 style="margin:14px 0 6px">Zapamiętane odległości (${ks.length})</h4>` + (ks.length ? `<div class="scroll" style="max-height:360px;overflow-y:auto"><table><tbody>${ks.map(([k, v]) => `<tr><td>${esc(v.code || k)}</td><td>${esc(v.city || '')}</td><td class="n">${esc(v.km)} km</td><td><button data-kdel="${esc(k)}" style="min-height:32px;padding:2px 10px">Usuń</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="mut small">Brak. Poprawione km z importu TMS pojawią się tutaj.</p>');
}
$('r-km').addEventListener('click', e => { const k = e.target.dataset.kdel; if (k) { delete S.km[k]; dbDel('km/' + k); renderKm(); } });

/* ---------- AKTUALIZACJA ---------- */
dropZone($('u-drop'), $('u-file'), f => readUpdate(f).catch(e => { $('u-out').innerHTML = `<p class="msg bad">${esc(e.message || e)}</p>`; }));
async function readDocx(buf) {
  const zip = await JSZip.loadAsync(buf), xml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const txt = el => [...el.getElementsByTagNameNS(W, '*')].map(t => t.localName === 't' ? t.textContent : t.localName === 'tab' && t.parentNode.localName === 'r' ? ' ' : '').join('');
  const body = doc.getElementsByTagNameNS(W, 'body')[0], paras = [], tables = [], flow = [];
  for (const el of body.children) {
    if (el.localName === 'p') { const t = txt(el).trim(); if (t) paras.push(t); }
    else if (el.localName === 'tbl') tables.push([...el.getElementsByTagNameNS(W, 'tr')].map(tr => [...tr.getElementsByTagNameNS(W, 'tc')].map(tc => [...tc.getElementsByTagNameNS(W, 'p')].map(txt).join(' ').trim())));
  }
  { let k = 0; const f2 = []; for (const el of body.children) { if (el.localName === 'p') { const t = txt(el).trim(); if (t) f2.push(t); } else if (el.localName === 'tbl') f2.push(tables[k++]); } flow.splice(0, flow.length, ...f2); }
  return { paras, tables, flow, text: [...paras, ...tables.flat(2)].join('\n') };
}
async function readUpdate(f) {
  const O = $('u-out'); O.innerHTML = '<p class="mut">Odczytuję plik…</p>';
  const ext = f.name.split('.').pop().toLowerCase(), buf = await f.arrayBuffer();
  const src = { name: f.name, ext, text: '', aoa: null, docx: null, image: null };
  if (['xls', 'xlsx', 'csv'].includes(ext)) { const wb = XLSX.read(buf, { type: 'array' }); src.aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }); src.sheets = wb.SheetNames.map(x => XLSX.utils.sheet_to_json(wb.Sheets[x], { header: 1, raw: true, defval: '' })); src.text = src.sheets.flat().map(r => r.join(' ')).join('\n'); }
  else if (ext === 'docx') { src.docx = await readDocx(buf); src.text = src.docx.text; }
  else if (/^(png|jpe?g|webp|gif)$/.test(ext)) src.image = new Blob([buf], { type: f.type || 'image/png' });
  else src.text = new TextDecoder().decode(buf);
  const up = src.text.toUpperCase();
  const hits = S.lists.filter(l => (l.keywords || []).some(k => k && up.includes(k.toUpperCase())));
  const words = f.name.toUpperCase().split(/[^A-Z0-9]+/), byName = S.lists.find(l => words.includes(l.id.toUpperCase()) || words.includes((l.short || '').toUpperCase()));
  if (byName && !hits.includes(byName)) { S.upd = { src, listId: byName.id, how: 'rozpoznano po nazwie pliku', proposal: null }; localParse(); return; }
  S.upd = { src, listId: hits.length === 1 ? hits[0].id : (hits[0] ? hits[0].id : ''), how: hits.length ? `rozpoznano po słowie „${(hits[0].keywords || []).find(k => up.includes(k.toUpperCase()))}”` : '', proposal: null };
  if (S.upd.listId) localParse(); else renderUpd();
}
/* --- parsery wbudowane --- */
function kmLabel(v, prev) { const s = String(v).trim(); let m = s.match(/^(\d+)\s*-\s*(\d+)/); if (m) return [+m[1], +m[2]]; m = s.match(/^(\d+)$/); if (m) return [prev + 1, +m[1]]; return null; }
function parseMatrix(aoa) {
  const tables = []; let parcel = null;
  for (let r = 0; r < aoa.length; r++) {
    const a = String(aoa[r][0] ?? '').trim().toUpperCase();
    if (a === 'WAGA') {
      const cols = []; for (let c = 1; c < aoa[r].length; c++) if (typeof aoa[r][c] === 'number') cols.push(c);
      const hi = cols.map(c => aoa[r][c]); const loRow = aoa[r - 1] || [];
      const wBands = cols.map((c, i) => [typeof loRow[c] === 'number' ? loRow[c] : (i ? hi[i - 1] + 1 : 1), hi[i]]);
      const kmBands = [], prices = []; let prev = 0, started = false;
      for (let k = r + 1; k < aoa.length; k++) {
        const kb = kmLabel(aoa[k][0] ?? '', prev), vals = cols.map(c => aoa[k][c]);
        if (kb && vals.every(v => typeof v === 'number')) { kmBands.push(kb); prices.push(vals.map(v => Math.round(v * 100) / 100)); prev = kb[1]; started = true; }
        else if (started) break;
        else if (k - r > 6) break;
      }
      if (kmBands.length) tables.push({ wBands, kmBands, prices });
    }
    if (/PACZK/.test(a)) {
      const kmBands = [], prices = []; let prev = 0, maxW = 50;
      for (let k = r + 1; k < Math.min(aoa.length, r + 60); k++) {
        const b = String(aoa[k][1] ?? ''); const mw = b.match(/(\d+)\s*kg/i); if (mw) maxW = +mw[1];
        const kb = kmLabel(aoa[k][0] ?? '', prev);
        if (kb && typeof aoa[k][1] === 'number') { kmBands.push(kb); prices.push(Math.round(aoa[k][1] * 100) / 100); prev = kb[1]; }
        else if (kmBands.length) break;
      }
      if (kmBands.length) parcel = { maxW, kmBands, prices };
    }
  }
  return tables.length ? { tables, parcel } : null;
}
const c2 = v => Math.round(v * 100) / 100;
/* Tabele z nagłówkiem „50 km | 100 km | …”, ze wszystkich arkuszy po kolei. */
function parseKmBlocks(sheets) {
  const out = [];
  for (const a of sheets) for (let r = 0; r < a.length; r++) {
    const km = v => { const m = String(v).trim().match(/^(pow\.?\s*)?(\d+)\s*km$/i); return m ? { over: !!m[1], n: +m[2] } : null; };
    for (let c = 1; c < a[r].length; c++) {
      if (!km(a[r][c]) || (km(a[r][c - 1]) && km(a[r][c - 1]).n <= km(a[r][c]).n)) continue;
      const cols = []; for (let k = c; k < a[r].length && km(a[r][k]); k++) { if (cols.length && km(a[r][k]).n < km(a[r][k - 1]).n) break; cols.push(k); }
      if (cols.length < 3) continue;
      const b = { kmBands: [], light: { max: [], prices: [] }, rows: [], prices: [] }; let prev = 0;
      for (const k of cols) { const v = km(a[r][k]); b.kmBands.push(v.over ? [v.n + 1, 9999] : [prev + 1, v.n]); prev = v.n; }
      for (let q = r + 1; q < a.length; q++) {
        const vals = cols.map(k => a[q][k]); if (!vals.every(v => typeof v === 'number')) { if (b.rows.length) break; continue; }
        const l = String(a[q][c - 1]).trim(), nums = (l.match(/\d+/g) || []).map(Number);
        if (/kg/i.test(l)) { b.light.max.push(nums[nums.length - 1]); b.light.prices.push(vals.map(c2)); }
        else if (nums.length) { const p = b.rows.length ? b.rows[b.rows.length - 1][1] : 0; b.rows.push([Math.max(nums[0], p + 1), nums[nums.length - 1]]); b.prices.push(vals.map(c2)); }
      }
      if (b.rows.length) out.push(b);
    }
  }
  return out;
}
function fillKm(D, blocks) {
  const need = D.tables.map(t => blocks[t.block]); if (need.some(b => !b)) return false;
  D.kmBands = need[0].kmBands; D.tables.forEach((t, i) => { t.rows = need[i].rows; t.prices = need[i].prices; });
  if (D.light) { if (!need[0].light.max.length) return false; D.light = need[0].light; }
  return true;
}
/* Układ EUG: „1-600 kg | cena EURO | cena przemysłowa”, „Do 10 kg | cena paczki”. */
function fillTypes(D, a) {
  const rows = [];
  for (const r of a) {
    const i = r.findIndex(v => /^\s*(do\s*\d+|\d+\s*-\s*\d+)\s*kg/i.test(String(v))); if (i < 0) continue;
    const max = lastNum(String(r[i]).replace(/(\d)\s*-\s*(\d)/, '$1 - $2')), p = r.slice(i + 1).filter(v => typeof v === 'number');
    if (/do/i.test(r[i]) && p.length === 1) rows.push({ type: 'PAC', max, price: p[0] });
    else if (p.length === 2) rows.push({ type: 'EUR', max, price: p[0] }, { type: 'IND', max, price: p[1] });
  }
  const order = D.types.map(t => t.key); if (!rows.length || !order.every(k => rows.some(r => r.type === k))) return false;
  D.rows = rows.sort((x, y) => order.indexOf(x.type) - order.indexOf(y.type) || x.max - y.max); return true;
}
/* Układ LQM: „od 1 do 5 | 169 PLN cała Polska”, „Od 1 | 139 PLN aglomeracja Warszawska”, „Paczki | 37 PLN”. */
function fillZones(D, a) {
  const pl = [], wa = []; let par = null;
  for (const r of a) {
    const l = String(r[0]).trim(), t = String(r[1] ?? ''), m = t.match(/(\d+(?:[.,]\d+)?)\s*(PLN|zł)/i); if (!m) continue;
    const price = pnum(m[1]), n = (l.match(/\d+/g) || []).map(Number);
    if (/paczk/i.test(l)) par = price; else if (n.length) (/aglomer|warsz/i.test(t) ? wa : pl).push({ from: n[0], to: n[1] || 999, price });
  }
  if (!pl.length || !wa.length || par == null) return false;
  D.zones.forEach(z => { z.rows = z.prefixes ? wa : pl; }); D.parcel.price = par; return true;
}
/* Odczyt cenników o własnym układzie; sekcja wskazuje swój przez „reader”. */
const cash = s => { const m = String(s).replace(/(\d)\s+(?=\d{3}\b)/g, '$1').match(/(\d+(?:[.,]\d+)?)\s*(?:zł|PLN)/i); return m ? pnum(m[1]) : NaN; };
const clean = s => String(s).replace(/\s+/g, ' ').trim();
const READERS = {
  imcd(D, src) {
    if (!src.aoa) return false;
    const a = src.aoa, h = a.findIndex(r => r.filter(v => typeof v === 'number').length > 20 && r.some(v => /KOD POCZTOWY/i.test(v))); if (h < 0) return false;
    const cols = a[h].map((v, c) => c).filter(c => typeof a[h][c] === 'number' && typeof a[h + 1][c] === 'number'), codes = [], prices = [];
    for (const r of a.slice(h + 2)) { const m = r.map(v => String(v).match(/^PL(\d\d)$/)).find(Boolean); if (!m) continue; const v = cols.map(c => r[c]); if (!v.every(x => typeof x === 'number')) return false; codes.push(m[1]); prices.push(v.map(c2)); }
    if (!codes.length) return false;
    D.wBands = cols.map(c => [a[h][c], a[h + 1][c]]); D.codes = codes; D.prices = prices; return true;
  },
  txm(D, src) {
    const v = []; for (const r of (src.sheets || []).flat()) { const i = r.findIndex(x => /^\s*(do\s*)?\d+,\d.*T\s*\/?.*epl/i.test(String(x))); if (i >= 0 && typeof r[i + 2] === 'number' && typeof r[i + 3] === 'number') v.push({ label: clean(r[i]), km: Math.round(r[i + 2] * 1000) / 1000, price: c2(r[i + 3]) }); }
    if (!v.length) return false;
    D.vehicles = v.map(x => D.kind === 'km' ? { label: x.label, km: x.km } : { label: x.label, price: x.price }); return true;
  },
  univarPalety(D, src) {
    if (!src.docx) return false; const rows = []; let k = '';
    for (const p of src.docx.paras) {
      if (/^paczki/i.test(p)) k = 'PAC'; else if (/^palety/i.test(p)) k = 'PAL';
      const m = k && p.match(/^(do|powyżej)\s*(\d+)\s*kg/i); if (m) rows.push({ type: k, max: /^do/i.test(m[1]) ? +m[2] : 99999, price: cash(p.replace(/^.*?kg/i, '')) });
      else if (k && rows.length && rows[rows.length - 1].type === 'PAL') break;
    }
    if (!rows.some(r => r.type === 'PAC') || !rows.some(r => r.type === 'PAL') || rows.some(r => isNaN(r.price))) return false;
    D.rows = rows; return true;
  },
  univarDed(D, src) {
    if (!src.docx) return false; const v = [];
    for (const p of src.docx.paras) { const m = clean(p).match(/^((?:do\s*)?[\d,]+t(?:\s*-\s*[\d,]+t)?)\s*([\d]+(?:,\d+)?)\s+(?:([\d]+(?:,\d+)?)\s*zł|(ładowny))/i); if (m) v.push(m[4] ? { label: `${m[1]} (km ładowny)`, km: pnum(m[2]) } : { label: m[1], km: pnum(m[2]), hour: pnum(m[3]) }); }
    if (!v.length) return false; D.vehicles = v; return true;
  },
  univarStale(D, src) {
    if (!src.docx) return false; const v = []; let head = '', whole = false;
    for (const x of src.docx.flow) {
      if (Array.isArray(x)) { for (const r of x.slice(1)) v.push({ label: `${head}: ${clean(r[0])}`, price: cash(r[1]) }); continue; }
      if (/^paczki/i.test(x)) break;
      if (/całopojazdowy/i.test(x)) { whole = true; continue; }
      const p = cash(x), l = clean(x.split(/[-–]/)[0]);
      if (isNaN(p)) head = clean(x).replace(/:$/, ''); else if (whole) v.push({ label: `Cały pojazd: ${l}`, price: p }); else if (/^do\s*\d+\s*kg/i.test(x)) v.push({ label: `${head}: ${l}`, price: p });
    }
    if (!v.length || v.some(q => isNaN(q.price))) return false; const own = (D.places || []).filter(p => p.manual); D.places = toPlaces(v); D.places.push(...own.filter(p => !D.places.some(x => x.name === p.name))); return !D.places.some(p => p.tiers.some(t => !t.max));
  }
};
function lastNum(s) { const m = String(s).replace(/(\d)\s+(\d{3})/g, '$1$2').match(/\d+(?:[.,]\d+)?/g); return m ? pnum(m[m.length - 1]) : NaN; }
function parseDocxSections(d, old) {
  const res = {};
  for (const t of d.tables) {
    const head = (t[0] || []).join(' ').toLowerCase(), body = t.slice(1).filter(r => r.some(x => x));
    if (/waga/.test(head)) res.perPallet = { brackets: body.map(r => ({ label: r[0], max: lastNum(r[0].replace(/\(.*?\)/g, '')), price: pnum(r[1]), ...(/neutral/i.test(r[0]) ? { neutralOnly: true } : {}) })) };
    else if (/godzin/.test(head)) res.hourly = { vehicles: body.map(r => ({ label: r[0], rate: pnum(r[1]) })) };
    else if (/pojazd|ładown/.test(head)) res.flat = { vehicles: body.map(r => ({ label: r[0], price: pnum(r[1]) })) };
  }
  const pre = d.paras.map(p => p.match(/^(.+?)\s*[–-]\s*(\d+(?:[.,]\d+)?)\s*h\b/i)).filter(Boolean).map(m => ({ label: m[1].trim(), hours: pnum(m[2]) }));
  if (res.hourly && pre.length) res.hourly.presets = pre;
  else if (res.hourly && old) { const o = old.sections.find(s => s.engine === 'hourly'); if (o) res.hourly.presets = o.data.presets; }
  return res;
}
function findDate(text) { const m = text.match(/(?:od|from)\s*(\d{2})\.(\d{2})\.(\d{4})/i); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; }
function localParse() {
  const U = S.upd, l = listById(U.listId), src = U.src; if (!l) { renderUpd(); return; }
  const n = clone(l), notes = []; let changedAny = false;
  for (const s of n.sections) if (s.reader) { if (READERS[s.reader](s.data, src)) changedAny = true; else notes.push(`Nie odczytano tabeli „${s.label}”`); }
  if (src.sheets) {
    const blocks = parseKmBlocks(src.sheets), flat = src.sheets.flat();
    for (const s of n.sections) {
      if (s.reader) continue;
      const ok = s.engine === 'palletKm' ? fillKm(s.data, blocks) : s.engine === 'palletType' ? fillTypes(s.data, flat) : s.engine === 'palletZone' ? fillZones(s.data, flat) : null;
      if (ok) changedAny = true; else if (ok === false) notes.push(`Nie odczytano tabeli „${s.label}” z arkusza`);
    }
  }
  if (src.aoa) {
    for (const s of n.sections) if (s.engine === 'matrix') { const m = parseMatrix(src.aoa); if (m) { s.data.tables = m.tables; if (m.parcel) s.data.parcel = { ...s.data.parcel, ...m.parcel }; changedAny = true; } else notes.push(`Nie odczytano tabeli „${s.label}” z arkusza`); }
  }
  if (src.docx) {
    const p = parseDocxSections(src.docx, l);
    for (const s of n.sections) { if (s.reader) continue; if (p[s.engine]) { s.data = { ...s.data, ...p[s.engine] }; changedAny = true; } else notes.push(`W dokumencie brak tabeli dla „${s.label}”`); }
    const iz = src.text.match(/izoterm\w*\s*(?:plus|\+)\s*(\d+)\s*%/i); const tex = (n.extras || []).find(x => x.trigger === 'temp');
    if (iz && tex) tex.pct = +iz[1];
  }
  const vf = findDate(src.text); if (vf) n.validFrom = vf;
  n.source = src.name;
  if (!changedAny) { U.proposal = null; U.notes = notes.concat(src.image ? [] : ['Program nie rozpoznał tabel w tym pliku. Stawki możesz wpisać ręcznie.']); renderUpd(); return; }
  U.proposal = n; U.notes = notes; U.by = 'odczyt wbudowany'; renderUpd();
}
const BLANK = {
  perPallet: { brackets: [100, 300, 500, 800, 1000].map(m => ({ label: `Do ${m} kg`, max: m, price: 0 })), overflowToLast: true },
  palletType: { types: [{ key: 'POL', label: '½ palety' }, { key: 'EUR', label: 'Paleta EURO' }, { key: 'IND', label: 'Paleta 100×120' }], rows: [{ type: 'POL', max: 200, price: 0 }, { type: 'EUR', max: 600, price: 0 }, { type: 'EUR', max: 1000, price: 0 }, { type: 'IND', max: 1000, price: 0 }],
    map: { 'PÓŁ': 'POL', KART: 'POL', PACZ: 'POL', DPPL: 'POL', EUR: 'EUR', MAX: 'IND', PRZE: 'IND', JEDN: 'IND', KONT: 'IND', '': 'EUR' } },
  hourly: { vehicles: [{ label: 'Do 1,5 T', rate: 0 }], presets: [] },
  flat: { vehicles: [{ label: 'Do 1,5 T', price: 0 }] }
};
/* Nowy cennik: tabela z pliku, a gdy się nie da, pusty wzór do wypełnienia. */
async function createList() {
  const U = S.upd, src = U.src, short = $('u-short').value.trim(), id = short.toUpperCase().replace(/[^A-Z0-9_-]/g, ''), engine = $('u-eng').value;
  const fail = m => { $('u-msg').textContent = m; };
  if (!id) return fail('Podaj skrót cennika (litery bez polskich znaków lub cyfry).');
  if (listById(id)) return fail(`Cennik o skrócie ${id} już istnieje.`);
  const split = v => v.split(',').map(x => x.trim().toUpperCase()).filter(Boolean);
  let data = null;
  if (engine === 'matrix' && src.aoa) { data = parseMatrix(src.aoa); if (data && data.parcel) data.parcel.types = ['KART', 'PACZ']; }
  else if (src.docx) data = parseDocxSections(src.docx, null)[engine] || null;
  if (data && !validSection({ engine, data })) data = null;
  const fromFile = !!data;
  if (!data) data = clone(BLANK[engine] || null);
  if (!data) return fail('Cennik „waga × odległość” wymaga pliku Excel w układzie jak DRW: wiersz „WAGA” z przedziałami, a pod nim wiersze z km.');
  const n = { id, short, name: $('u-name').value.trim() || short, client: $('u-name').value.trim(), mws: split($('u-mws').value), keywords: split($('u-kw').value), validFrom: findDate(src.text) || today(), source: src.name,
    surcharge: { provider: '', road: true, fuel: true }, extras: [], sections: [{ id: 'main', label: 'Cennik', engine, tms: true, data }] };
  if (fromFile) { U.proposal = n; U.by = 'odczytano z pliku'; U.notes = []; renderUpd(); return; }
  if (!await saveList(n, null)) return;
  openEditor(n, src);
}
function openEditor(l, src) {
  S.upd = null; $('u-out').innerHTML = ''; endEdit(); S.sel = l.id;
  if (src.image) { S.img = URL.createObjectURL(src.image); S.imgName = src.name; }
  show('lists'); startEdit(listById(l.id) || l); toast('Wpisz stawki i kliknij „Zapisz ceny”');
}
function validSection(s) {
  const D = s.data; if (!D) return false;
  const ok = a => Array.isArray(a) && a.length;
  if (s.engine === 'matrix') return ok(D.tables) && D.tables.every(t => ok(t.wBands) && ok(t.kmBands) && t.prices.length === t.kmBands.length && t.prices.every(r => r.length === t.wBands.length && r.every(v => typeof v === 'number')));
  if (s.engine === 'perPallet') return ok(D.brackets) && D.brackets.every(b => typeof b.price === 'number' && typeof b.max === 'number');
  if (s.engine === 'zip') return ok(D.codes);
  if (s.engine === 'routes') return ok(D.places);
  if (s.engine === 'palletKm') return ok(D.tables);
  if (s.engine === 'palletZone') return ok(D.zones);
  if (s.engine === 'palletType') return ok(D.rows) && ok(D.types);
  return ok(D.vehicles);
}
function renderUpd() {
  const U = S.upd, O = $('u-out'), l = listById(U.listId), P = U.proposal;
  let h = `<div class="panel" style="margin-top:16px"><div class="row"><label class="f"><span>Plik: ${esc(U.src.name)} — ${U.listId ? esc(U.how || 'wybrano ręcznie') : 'nowy lub nierozpoznany klient'}</span>
    <select id="u-list"><option value="">— nowy cennik —</option>${S.lists.map(x => `<option value="${esc(x.id)}" ${x.id === U.listId ? 'selected' : ''}>${esc(x.short)} — ${esc(x.name)}</option>`).join('')}</select></label></div>`;
  if (!U.listId && !P) h += `<div class="row"><label class="f"><span>Skrót nowego cennika</span><input id="u-short" placeholder="np. ABC"></label><label class="f"><span>Nazwa klienta</span><input id="u-name"></label></div>
    <div class="row"><label class="f"><span>Kody MWS w TMS</span><input id="u-mws" placeholder="po przecinku"></label><label class="f"><span>Słowa rozpoznające plik</span><input id="u-kw" placeholder="np. nazwa firmy z pliku"></label>
    <label class="f"><span>Rodzaj cennika</span><select id="u-eng">${Object.entries(E.ENGINES).filter(([k]) => !['palletKm', 'palletZone', 'zip', 'dedicated', 'routes'].includes(k)).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label></div>
    <p class="small mut">Jeśli plik dotyczy istniejącego klienta, wybierz go z listy powyżej.</p>`;
  if (U.src.image) h += `<img src="${U.url = U.url || URL.createObjectURL(U.src.image)}" alt="Wgrany obraz cennika" style="max-width:100%;border:1px solid var(--line);border-radius:8px">`;
  h += `<div class="tool">${U.listId ? (P ? '' : '<button id="u-edit" class="pri">Wpisz stawki ręcznie</button>') : (P ? '' : '<button id="u-new" class="pri">Utwórz cennik</button>')}${P ? '' : '<button id="u-no">Anuluj</button>'}</div><p id="u-msg" class="msg bad" role="alert"></p>${(U.notes || []).map(n => `<p class="msg warn small">${esc(n)}</p>`).join('')}</div>`;
  if (P) {
    let changes = 0, h2 = '';
    P.sections.forEach(s => {
      const o = l && l.sections.find(x => x.id === s.id);
      const d = o ? diffData(o.data, s.data) : {}; const nc = Object.keys(d).length; changes += nc;
      h2 += `<div class="sect"><h4>${esc(s.label)} <span class="small ${nc ? 'warn' : 'mut'}">${o ? (nc ? nc + ' zmian' : 'bez zmian') : 'nowa'}</span></h4>${secHtml(s, d, false)}</div>`;
    });
    const exCh = l ? (P.extras || []).filter(x => { const o = (l.extras || []).find(y => y.id === x.id); return !o || o.pct !== x.pct; }) : [];
    h += `<div class="zone" style="margin-top:16px"><h3>Podgląd: ${esc(P.short)} — ${esc(P.name)}</h3>
      <p>${l ? (changes ? `<b>${changes}</b> zmienionych stawek` : '<b>Stawki bez zmian</b> względem obecnego cennika') + `${exCh.length ? ', dodatki: ' + exCh.map(x => `${esc(x.label)} ${esc(x.pct)}%`).join(', ') : ''}. ${changes ? ' Zmienione pola są podświetlone, poprzednia wartość przekreślona.' : ''}` : 'Nowy cennik.'} <span class="mut small">(${esc(U.by)})</span></p>
      <div class="row"><label class="f" style="flex:0 1 220px"><span>Obowiązuje od</span><input type="date" id="u-from" value="${esc(P.validFrom || '')}"></label></div>
      <div class="tool"><button class="pri" id="u-ok">${l ? 'Zatwierdź i zastąp cennik ' + esc(l.short) : 'Zapisz nowy cennik'}</button><button id="u-no">Anuluj</button></div>${h2}</div>`;
  }
  O.innerHTML = h;
}
$('u-blank').addEventListener('click', () => { S.upd = { src: { name: 'wpisany ręcznie', text: '' }, listId: '', how: '', proposal: null }; renderUpd(); });
$('u-out').addEventListener('change', e => { if (e.target.id === 'u-list') { S.upd.notes = []; S.upd.listId = e.target.value; S.upd.how = ''; S.upd.proposal = null; if (S.upd.listId) localParse(); else renderUpd(); } });
$('u-out').addEventListener('click', async e => {
  const id = e.target.id, U = S.upd; if (!U) return;
  if (id === 'u-new') await createList();
  else if (id === 'u-edit') openEditor(listById(U.listId), U.src);
  else if (id === 'u-no') { S.upd = null; $('u-out').innerHTML = ''; }
  else if (id === 'u-ok') {
    const P = U.proposal, old = listById(P.id); P.validFrom = $('u-from').value || P.validFrom;
    if (await saveList(P, old, 'aktualizacja z pliku ' + U.src.name)) { toast(`Zapisano cennik ${P.short}`, 'ok'); S.upd = null; $('u-out').innerHTML = `<p class="msg ok">Cennik ${esc(P.short)} zaktualizowany (obowiązuje od ${esc(P.validFrom || '?')}). Poprzednia wersja jest w historii.</p>`; }
  }
});


show(location.hash.slice(1) || 'calc');
renderCalcSelect();
}
