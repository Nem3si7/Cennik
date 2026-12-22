/* Dane aplikacji bez serwera: pamięć przeglądarki + zaszyfrowany plik dane.json z repozytorium.
   dane.json: AES-GCM 256, klucz z hasła przez PBKDF2-SHA256. */
(function () {
  const KEY = 'cennik.db.v1', ITER = 310000, HIST_MAX = 30;
  const clone = o => JSON.parse(JSON.stringify(o));
  const empty = () => ({ docs: {}, base: '', exported: '', dirty: false, pass: '' });
  let st = empty(), subs = [], remote = null, onState = () => { };
  try { st = Object.assign(empty(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch { }

  function persist() {
    const h = Object.keys(st.docs).filter(p => p.startsWith('historia/')).sort((a, b) => st.docs[a].at < st.docs[b].at ? 1 : -1);
    h.slice(HIST_MAX).forEach(p => { delete st.docs[p]; });
    localStorage.setItem(KEY, JSON.stringify(st));
  }
  const inCol = (p, c) => p.startsWith(c + '/') && p.split('/').length === 2;
  const snapDoc = p => ({ id: p.split('/').pop(), exists: p in st.docs, data: () => (p in st.docs ? clone(st.docs[p]) : undefined), metadata: { fromCache: false } });
  const snapCol = (c, f) => ({ docs: Object.keys(st.docs).filter(p => inCol(p, c)).sort().map(snapDoc).filter(d => !f || d.data()[f[0]] === f[1]), metadata: { fromCache: false } });
  const emit = path => subs.forEach(s => { if (path == null || s.path === path || (s.col && inCol(path, s.path))) s.fn(s.col ? snapCol(s.path) : snapDoc(s.path)); });
  function change(path, data) {
    const old = st.docs[path];
    if (data === undefined) delete st.docs[path]; else st.docs[path] = clone(data);
    const wasDirty = st.dirty;
    if (!path.startsWith('historia/') && !path.startsWith('km/')) st.dirty = true;
    try { persist(); } catch (e) { if (old === undefined) delete st.docs[path]; else st.docs[path] = old; st.dirty = wasDirty; throw new Error('pamięć przeglądarki jest pełna lub zablokowana'); }
    emit(path); onState();
  }
  const sub = s => { subs.push(s); setTimeout(() => s.fn(s.col ? snapCol(s.path) : snapDoc(s.path)), 0); return () => { subs = subs.filter(x => x !== s); }; };
  const db = {
    doc: path => ({ get: async () => snapDoc(path), set: async d => change(path, d), delete: async () => change(path, undefined), onSnapshot: fn => sub({ path, fn }) }),
    collection: path => ({ onSnapshot: fn => sub({ path, col: true, fn }), get: async () => snapCol(path), where: (f, op, v) => ({ get: async () => snapCol(path, [f, v]) }) })
  };

  /* --- szyfrowanie --- */
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function keyOf(pass, salt, iter) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function pack(pass) {
    const at = new Date().toISOString(), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const body = new TextEncoder().encode(JSON.stringify({ exportedAt: at, docs: st.docs }));
    const enc = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(pass, salt, ITER), body));
    return { at, text: JSON.stringify({ format: 'cennik-1', exportedAt: at, iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(enc) }) };
  }
  async function unpack(f, pass) {
    if (!f || f.format !== 'cennik-1') throw new Error('To nie jest plik danych tej aplikacji');
    let buf;
    try { buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(f.iv) }, await keyOf(pass, un64(f.salt), f.iter), un64(f.data)); }
    catch { const e = new Error('Nieprawidłowe hasło'); e.badPass = true; throw e; }
    return JSON.parse(new TextDecoder().decode(buf));
  }

  /* Podmiana danych na te z pliku; km poprawione na tym urządzeniu zostają. */
  function adopt(d, pass) {
    const km = Object.fromEntries(Object.entries(st.docs).filter(([p]) => p.startsWith('km/')));
    st = { docs: { ...d.docs, ...km }, base: d.exportedAt, exported: '', dirty: false, pass };
    persist(); emit(null); onState();
  }
  async function fetchRemote() {
    remote = null;
    try { const r = await fetch('dane.json', { cache: 'no-cache' }); if (r.ok) remote = await r.json(); } catch { }
    return remote;
  }
  const hasData = () => Object.keys(st.docs).some(p => p.startsWith('cenniki/'));
  window.STORE = {
    db, pack, unpack, adopt, fetchRemote, hasData,
    get remote() { return remote; }, get info() { return { base: st.base, exported: st.exported, dirty: st.dirty, pass: st.pass }; },
    remoteNewer: () => !!remote && remote.exportedAt > st.base,
    markExported: (at, pass) => { st.base = at; st.exported = at; st.dirty = false; st.pass = pass; persist(); onState(); },
    markPublished: () => { if (st.exported && remote && remote.exportedAt >= st.exported) { st.exported = ''; persist(); } },
    wipe: () => { localStorage.removeItem(KEY); localStorage.removeItem('cennik.calc'); },
    onState: f => { onState = f; }
  };
})();
