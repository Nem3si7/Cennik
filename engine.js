/* Silnik wyceny — czyste funkcje, bez UI. */
(function () {
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const ENGINES = {
    matrix: 'Waga × odległość',
    perPallet: 'Stawka za paletę wg wagi',
    palletType: 'Rodzaj palety + waga',
    palletKm: 'Liczba palet × odległość',
    palletZone: 'Liczba palet i strefa',
    zip: 'Waga × kod pocztowy',
    dedicated: 'Stawka za km i godziny',
    routes: 'Stałe trasy wg wagi',
    hourly: 'Stawka godzinowa',
    flat: 'Stawka za kurs'
  };
  const band = (bands, v) => bands.findIndex(([a, b]) => v >= a && v <= b);
  const posW = p => (p.qty > 0 ? p.weight / p.qty : p.weight);

  /* Wycena bazowa wg silnika. Zwraca {lines:[{label, amount, adr}], errors, warnings, info} */
  function baseOf(section, inp) {
    const D = section.data, out = { lines: [], errors: [], warnings: [], info: [] };
    const err = m => out.errors.push(m), warn = m => out.warnings.push(m);
    switch (section.engine) {
      case 'matrix': {
        const w = Math.ceil(Number(inp.weight) || 0), km = Math.ceil(Number(inp.km) || 0);
        if (!w) { err('Brak wagi'); break; }
        if (!km) { err('Brak odległości (km)'); break; }
        const pc = D.parcel;
        const types = (inp.positions || []).map(p => (p.type || '').toUpperCase());
        const isParcel = pc && w <= pc.maxW && (inp.parcel === true || (inp.parcel !== false && types.length && types.every(t => pc.types.includes(t))));
        if (isParcel) {
          const i = band(pc.kmBands, km);
          if (i < 0) { err(`Odległość ${km} km poza cennikiem paczek`); break; }
          out.lines.push({ label: `Paczka do ${pc.maxW} kg, ${pc.kmBands[i][0]}–${pc.kmBands[i][1]} km`, amount: pc.prices[i], adr: !!inp.adr });
          break;
        }
        const t = D.tables.find(t => w >= t.wBands[0][0] && w <= t.wBands[t.wBands.length - 1][1]);
        if (!t) { err(`Waga ${w} kg poza cennikiem`); break; }
        const c = band(t.wBands, w), r = band(t.kmBands, km);
        if (r < 0) { err(`Odległość ${km} km poza cennikiem (maks. ${t.kmBands[t.kmBands.length - 1][1]} km)`); break; }
        out.lines.push({ label: `${t.wBands[c][0]}–${t.wBands[c][1]} kg, ${t.kmBands[r][0]}–${t.kmBands[r][1]} km`, amount: t.prices[r][c], adr: !!inp.adr });
        break;
      }
      case 'perPallet': {
        const ps = inp.positions || [];
        if (!ps.length) { err('Brak palet'); break; }
        for (const p of ps) {
          const q = Math.max(1, Math.round(p.qty || 1)), pw = (Number(p.weight) || 0) / q;
          const neutral = !(p.adr || inp.adr);
          const b = D.brackets.find(b => pw <= b.max && (!b.neutralOnly || neutral));
          if (!b && D.overflowToLast) { const L = D.brackets[D.brackets.length - 1]; out.info.push(`Paleta ${Math.round(pw)} kg ponad ${L.max} kg — liczona wg „${L.label}”`); out.lines.push({ label: `${q} × ${p.type || 'paleta'} ${fmtKg(pw)} → ${L.label}`, amount: r2(L.price * q), adr: !!(p.adr || inp.adr) }); continue; }
          if (!b) { err(`Paleta ${Math.round(pw)} kg — powyżej ${D.brackets[D.brackets.length - 1].max} kg/paletę`); continue; }
          out.lines.push({ label: `${q} × ${p.type || 'paleta'} ${fmtKg(pw)} → ${b.label}`, amount: r2(b.price * q), adr: !!(p.adr || inp.adr) });
        }
        break;
      }
      case 'palletType': {
        const ps = inp.positions || [];
        if (!ps.length) { err('Brak palet'); break; }
        const order = D.types.map(t => t.key);
        for (const p of ps) {
          const q = Math.max(1, Math.round(p.qty || 1)), pw = (Number(p.weight) || 0) / q;
          const raw = (p.type || '').toUpperCase();
          let key = order.includes(raw) ? raw : (D.map[raw] ?? D.map[''] ?? order[0]);
          let i = order.indexOf(key), row = null;
          for (let k = Math.max(0, i); k < order.length && !row; k++) {
            row = D.rows.filter(r => r.type === order[k]).sort((a, b) => a.max - b.max).find(r => pw <= r.max) || null;
          }
          if (!row) { row = D.rows.reduce((a, b) => (b.price > a.price ? b : a)); warn(`Paleta ${Math.round(pw)} kg przekracza limit cennika (${row.max} kg) — przyjęto najwyższą stawkę`); }
          else if (row.type !== key) warn(`${raw || 'paleta'} ${Math.round(pw)} kg przekracza limit typu — liczona jako „${typeLabel(D, row.type)}”`);
          out.lines.push({ label: `${q} × ${raw || '?'} ${fmtKg(pw)} → ${typeLabel(D, row.type)} ${row.max >= 99999 ? 'ponad najwyższy próg' : `do ${row.max} kg`}`, amount: r2(row.price * q), adr: !!(p.adr || inp.adr) });
        }
        break;
      }
      /* Cena za paletę zależna od liczby palet w przesyłce i km; lekkie przesyłki wg wagi (cena za przesyłkę). */
      case 'palletKm': {
        const ps = inp.positions || [], km = Math.ceil(Number(inp.km) || 0);
        if (!ps.length) { err('Brak palet'); break; }
        if (!km) { err('Brak odległości (km)'); break; }
        const c = band(D.kmBands, km);
        if (c < 0) { err(`Odległość ${km} km poza cennikiem (maks. ${D.kmBands[D.kmBands.length - 1][1]} km)`); break; }
        const kmTxt = D.kmBands[c][1] >= 9999 ? `pow. ${D.kmBands[c][0] - 1} km` : `do ${D.kmBands[c][1]} km`;
        const total = ps.reduce((a, p) => a + (Number(p.weight) || 0), 0), n = ps.reduce((a, p) => a + Math.max(1, Math.round(p.qty || 1)), 0);
        if (!total) { err('Brak wagi'); break; }
        const L = D.light, li = L ? L.max.findIndex(m => total <= m) : -1;
        if (li >= 0) { out.lines.push({ label: `Przesyłka ${fmtKg(total)} → do ${L.max[li]} kg, ${kmTxt}`, amount: L.prices[li][c], adr: !!inp.adr || ps.some(p => p.adr) }); break; }
        for (const p of ps) {
          const q = Math.max(1, Math.round(p.qty || 1)), pw = (Number(p.weight) || 0) / q, raw = (p.type || '').toUpperCase();
          if (D.none && D.none.includes(raw)) { err('Cennik nie ma stawki za paczkę'); break; }
          const key = D.types ? (D.types.some(t => t.key === raw) ? raw : (D.map[raw] ?? D.map[''])) : null;
          let t = D.tables.find(t => (!t.types || t.types.includes(key)) && (!t.maxW || pw <= t.maxW));
          if (!t) { t = D.tables[D.tables.length - 1]; warn(`Paleta ${Math.round(pw)} kg przekracza ${t.maxW} kg — liczona wg „${t.label}”`); }
          const r = band(t.rows, n);
          if (r < 0) { err(`${n} palet w przesyłce — cennik kończy się na ${t.rows[t.rows.length - 1][1]}`); break; }
          out.lines.push({ label: `${q} × ${raw || 'paleta'} ${fmtKg(pw)} → ${t.label}, ${n} pal. w przesyłce, ${kmTxt}`, amount: r2(t.prices[r][c] * q), adr: !!(p.adr || inp.adr) });
        }
        break;
      }
      /* Cena za paletę zależna od strefy (kod pocztowy) i liczby palet; paczki osobno. */
      case 'palletZone': {
        const ps = inp.positions || [];
        if (!ps.length) { err('Brak palet'); break; }
        const zi = inp.zone != null ? inp.zone : zoneOf(D, inp.code), z = D.zones[zi];
        const isP = p => D.parcel.types.includes((p.type || '').toUpperCase());
        const n = ps.filter(p => !isP(p)).reduce((a, p) => a + Math.max(1, Math.round(p.qty || 1)), 0);
        for (const p of ps) {
          const q = Math.max(1, Math.round(p.qty || 1)), pw = (Number(p.weight) || 0) / q;
          if (isP(p)) { out.lines.push({ label: `${q} × paczka`, amount: r2(D.parcel.price * q), adr: !!(p.adr || inp.adr) }); continue; }
          const r = z.rows.find(r => n >= r.from && n <= r.to);
          if (pw > D.maxW) warn(`Paleta ${Math.round(pw)} kg — cennik obejmuje palety do ${D.maxW} kg`);
          out.lines.push({ label: `${q} × ${p.type || 'paleta'} ${fmtKg(pw)} → ${z.label}, ${r.to >= 999 ? 'od ' + r.from : r.from + '–' + r.to} pal.`, amount: r2(r.price * q), adr: !!(p.adr || inp.adr) });
        }
        break;
      }
      /* Cena za przesyłkę: łączna waga × dwie pierwsze cyfry kodu pocztowego. */
      case 'zip': {
        const f = inp.caps && D.capsFactor ? D.capsFactor : 1, gross = Number(inp.weight) || 0; let tare = 0;
        if (D.tare && inp.fromTms) {
          for (const p of inp.positions || []) { const t = D.tare[(p.type || '').toUpperCase()]; if (t == null) warn(`Nieznana waga palety „${p.type || '?'}” — nie odjęto`); else tare += t * p.qty; }
          if (tare >= gross && gross) { warn(`Waga palet (${tare} kg) nie mniejsza niż waga zlecenia — nie odjęto`); tare = 0; }
          if (tare) out.info.push(`Netto ${fmtKg(gross - tare)} (palety ${tare} kg)`);
        }
        const net = gross - tare, w = Math.ceil(Math.round(net * f * 1000) / 1000), z = String(inp.code || '').replace(/\D/g, '').slice(0, 2);
        if (!w) { err('Brak wagi'); break; }
        if (z.length < 2) { err('Brak kodu pocztowego'); break; }
        const r = D.codes.indexOf(z), c = band(D.wBands, w);
        if (r < 0) { err(`Brak strefy ${z} w cenniku`); break; }
        if (c < 0) { err(`Waga ${w} kg poza cennikiem (maks. ${D.wBands[D.wBands.length - 1][1]} kg)`); break; }
        if (f > 1) out.info.push(`Kapsułki: waga ${fmtKg(net)} × ${f} = ${w} kg`);
        out.lines.push({ label: `Strefa ${z}, ${D.wBands[c][0]}–${D.wBands[c][1]} kg${f > 1 ? ` (kapsułki, waga × ${f})` : ''}`, amount: D.prices[r][c], adr: !!inp.adr || (inp.positions || []).some(p => p.adr) });
        break;
      }
      case 'dedicated': {
        const v = D.vehicles[inp.vehicle | 0], km = Number(inp.km) || 0, h = Number(inp.hours) || 0;
        if (!v) { err('Wybierz pojazd'); break; }
        if (D.roundTrip) {
          const one = Number(inp.kmOne) || 0;
          if (!one) { err('Podaj kod pocztowy lub miejscowość odbiorcy albo km w jedną stronę'); break; }
          out.lines.push({ label: `${v.label}: 2 × ${one} km × ${String(v.km).replace('.', ',')} zł`, amount: r2(2 * one * v.km), adr: !!inp.adr });
          break;
        }
        if (km && v.km) out.lines.push({ label: `${v.label}: ${km} km × ${String(v.km).replace('.', ',')} zł`, amount: r2(km * v.km), adr: !!inp.adr });
        if (h && v.hour) out.lines.push({ label: `${v.label}: ${h} h × ${String(v.hour).replace('.', ',')} zł`, amount: r2(h * v.hour), adr: !!inp.adr });
        if (!out.lines.length) err(D.vehicles.some(x => x.hour) ? 'Podaj km lub liczbę godzin' : 'Podaj liczbę km');
        break;
      }
      case 'routes': {
        const p = D.places[inp.place | 0], w = Number(inp.weight) || 0;
        if (!p) { err('Wybierz miejscowość'); break; }
        if (!w) { err('Podaj wagę'); break; }
        if (p.over && w <= p.over) { err(`${p.name}: stawka za trasę obowiązuje powyżej ${p.over} kg. Lżejsze zlecenie policz w „Palety i paczki”.`); break; }
        const t = p.tiers.find(t => w <= t.max);
        if (!t) { err(`${p.name}: cennik kończy się na ${p.tiers[p.tiers.length - 1].max} kg`); break; }
        out.lines.push({ label: `${p.name}, ${t.label}`, amount: t.price, adr: !!inp.adr });
        if (p.whole) out.info.push('Stawka za cały pojazd, bez ADR');
        break;
      }
      case 'hourly': {
        const v = D.vehicles[inp.vehicle | 0], h = Number(inp.hours) || 0;
        if (!v) { err('Wybierz pojazd'); break; }
        if (!h) { err('Podaj liczbę godzin'); break; }
        out.lines.push({ label: `${v.label}: ${h} h × ${v.rate} zł`, amount: r2(v.rate * h), adr: !!inp.adr });
        break;
      }
      case 'flat': {
        const v = D.vehicles[inp.vehicle | 0];
        if (!v) { err('Wybierz pojazd'); break; }
        out.lines.push({ label: v.label, amount: v.price, adr: !!inp.adr });
        break;
      }
      default: err('Nieznany silnik: ' + section.engine);
    }
    return out;
  }
  const zoneOf = (D, code) => { const c = String(code || '').replace(/\D/g, ''); const i = D.zones.findIndex(z => z.prefixes && c && z.prefixes.some(x => c.startsWith(x)) && !(z.except || []).some(x => c.startsWith(x))); return i < 0 ? D.zones.findIndex(z => !z.prefixes) : i; };
  const typeLabel = (D, k) => (D.types.find(t => t.key === k) || {}).label || k;
  const fmtKg = w => (Math.round(w * 10) / 10).toString().replace('.', ',') + ' kg';

  /* Pełna wycena: podstawa + dodatki + dodatek drogowy + korekta paliwowa.
     ctx = {date:'YYYY-MM-DD', surcharge:{fuel, road, month, note}} */
  function quote(list, sectionId, inp, ctx) {
    const section = list.sections.find(s => s.id === sectionId) || list.sections[0];
    if (inp.caps && section.data.capsFactor) inp = { ...inp, temp: true }; // kapsułki zawsze jadą w temperaturze
    const b = baseOf(section, inp);
    const base = r2(b.lines.reduce((s, l) => s + l.amount, 0));
    const month = ctx && ctx.date ? Number(ctx.date.slice(5, 7)) : (new Date().getMonth() + 1);
    const extras = [];
    for (const e of list.extras || []) {
      if (e.sections && !e.sections.includes(section.id)) { if ((e.trigger === 'temp' && inp.temp) || (e.trigger === 'adr' && b.lines.some(l => l.adr))) b.info.push(`${e.label}: tabela „${section.label}” nie przewiduje tej dopłaty`); continue; }
      let on = false, basis = 0;
      if (e.trigger === 'adr') { basis = b.lines.filter(l => l.adr).reduce((s, l) => s + l.amount, 0); on = basis > 0; }
      else if (e.trigger === 'temp') { on = !!inp.temp && !(e.exclusive && extras.length) && (!e.months || !e.months.length || e.months.includes(month)); basis = base + (e.compound ? extras.reduce((s, x) => s + x.amount, 0) : 0); if (inp.temp && !on && !(e.exclusive && extras.length)) b.info.push(`${e.label}: poza okresem naliczania`); }
      else if (e.trigger === 'always') { on = true; basis = base; }
      if (on) extras.push({ label: e.label, pct: e.pct, amount: r2(basis * e.pct / 100) });
    }
    const full = x => (list.round ? Math.round(x) : r2(x));
    const exact = r2(base + extras.reduce((s, e) => s + e.amount, 0));
    const sc = list.surcharge || {}, S = (ctx && ctx.surcharge) || {};
    // opłaty dodatkowe od podstawy, chyba że cennik liczy je od kwoty z ADR/temp. (onExtras)
    const sb = sc.onExtras ? exact : base;
    const subtotal = full(exact);
    const road = sc.road && S.road != null ? { pct: S.road, amount: r2(sb * S.road / 100) } : null;
    const fuel = sc.fuel && S.fuel != null ? { pct: S.fuel, amount: r2(sb * S.fuel / 100) } : null;
    if ((sc.road && S.road == null) || (sc.fuel && S.fuel == null)) b.warnings.push(`Brak stawek dopłat ${sc.provider || ''} na ${ctx && ctx.date ? ctx.date.slice(0, 7) : 'ten miesiąc'}`);
    if (S.note) b.info.push(S.note);
    const total = full(subtotal + (road ? road.amount : 0) + (fuel ? fuel.amount : 0));
    return { section, lines: b.lines, base, extras, subtotal, main: list.mainTotal ? total : subtotal, surBase: sb, road, fuel, total, errors: b.errors, warnings: b.warnings, info: b.info, ok: !b.errors.length };
  }

  /* Stawki dopłat dla dostawcy i miesiąca (z cofnięciem do ostatniego znanego miesiąca). */
  function surchargeFor(rates, provider, ym) {
    if (!provider) return {};
    const own = rates.filter(r => r.provider === provider).sort((a, b) => a.month < b.month ? 1 : -1);
    const exact = own.find(r => r.month === ym);
    if (exact) return { fuel: num(exact.fuel), road: num(exact.road), month: ym };
    const prev = own.find(r => r.month < ym);
    if (prev) return { fuel: num(prev.fuel), road: num(prev.road), month: prev.month, note: `Dopłaty ${provider}: brak stawek na ${ym}, użyto ${prev.month}` };
    const next = own.slice().reverse().find(r => r.month > ym && (r.fuel != null || r.road != null));
    if (next) return { fuel: num(next.fuel), road: num(next.road), month: next.month, note: `Dopłaty ${provider}: brak stawek na ${ym}, użyto ${next.month}` };
    return {};
  }
  const num = v => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));

  /* Odczyt wiersza TMS -> dane wejściowe */
  const TEMP_RE = /izoterm|terma|temp\s*\+|przemarz/i;

  window.ENGINE = { quote, baseOf, surchargeFor, zoneOf, ENGINES, TEMP_RE, r2 };
})();
