/* Odczyt eksportu z TMS (tablica wierszy z SheetJS: header:1). */
(function () {
  const s = v => (v == null ? '' : String(v)).trim();
  const n = v => { const x = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : 0; };
  function excelDay(v) {
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5);
      return d.toISOString().slice(0, 10);
    }
    const m = s(v).match(/^(\d{4})-(\d{2})-(\d{2})/) || s(v).match(/^(\d{2})\.(\d{2})\.(\d{4})/);
    if (!m) return '';
    return m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2]}-${m[1]}`;
  }
  function parse(aoa) {
    let h = -1;
    for (let i = 0; i < Math.min(15, aoa.length); i++) {
      const r = (aoa[i] || []).map(s);
      if (r.includes('MWS') && r.some(x => /^Kod p/.test(x))) { h = i; break; }
    }
    if (h < 0) throw new Error('Nie znaleziono nagłówka TMS (kolumny „MWS” i „Kod p.”)');
    const head = aoa[h].map(s);
    const col = (re) => head.findIndex(x => re.test(x));
    const C = {
      typ: col(/^Typ$/), lp: col(/^Nr LP$/), carrier: col(/^Przewo/), mws: col(/^MWS$/), nr: col(/^Nr$/), date: col(/^Data$/),
      name: col(/^Nazwa odb/), code: col(/^Kod p/), city: col(/^Miasto$/), addr: col(/^Adres$/), wsum: col(/^W\.sum/),
      n1: col(/^uwagi$/), n2: col(/^uwagi2$/), load: col(/^miejsce za/), mag: col(/^Mag$/)
    };
    const pal = [1, 2, 3].map(k => col(new RegExp('^Pal\\.' + k + '$'))).filter(i => i >= 0);
    const rows = [];
    for (let i = h + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      const mws = s(r[C.mws]).toUpperCase();
      const nr = s(r[C.nr]);
      if (!mws && !nr) continue;
      const positions = pal.map(p => ({ type: s(r[p]).toUpperCase(), qty: n(r[p + 1]), weight: n(r[p + 2]), adr: /ADR/i.test(s(r[p + 3])) }))
        .filter(p => p.qty > 0 || p.weight > 0);
      const notes = [s(r[C.n1]), C.n2 >= 0 ? s(r[C.n2]) : ''].filter(Boolean).join(' · ');
      const date = excelDay(r[C.date]);
      rows.push({
        i, raw: r, typ: s(r[C.typ]), lp: s(r[C.lp]), carrier: s(r[C.carrier]), mws, nr, date,
        name: s(r[C.name]), codeRaw: r[C.code], city: s(r[C.city]), addr: s(r[C.addr]),
        wsum: n(r[C.wsum]) || positions.reduce((a, p) => a + p.weight, 0),
        positions, adr: positions.some(p => p.adr), notes,
        temp: window.ENGINE.TEMP_RE.test(notes), mag: C.mag >= 0 ? s(r[C.mag]) : '', load: C.load >= 0 ? s(r[C.load]) : ''
      });
    }
    const year = rows.find(r => r.date) ? Number(rows.find(r => r.date).date.slice(0, 4)) : new Date().getFullYear();
    return { headRow: h, head, rows, year };
  }
  window.TMS = { parse };
})();
