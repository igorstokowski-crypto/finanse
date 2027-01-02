// Księgi bankowe, zwroty, dzielenie sekcji na dokumenty (tx_RRRR-MM i kont_<id>) oraz ikony rodzajów produktów. Bez DOM-u.
const Ledger = (() => {
  const E = typeof Engine !== 'undefined' ? Engine : require('./engine.js');
  const Sl = typeof Slownik !== 'undefined' ? Slownik : require('./slownik.js');
  const R = typeof Receipts !== 'undefined' ? Receipts : require('./receipts.js');
  const Bk = typeof Bank !== 'undefined' ? Bank : require('./bank.js');
  const In = typeof Insights !== 'undefined' ? Insights : require('./insights.js');
  const U = typeof Ui !== 'undefined' ? Ui : require('./ui.js');
  const { M, sum } = E;

  const isO = v => !!v && typeof v === 'object' && !Array.isArray(v);

  // ---------- dzielenie stanu na dokumenty w bazie ----------
  // Wydatki są podzielone na miesiące (tx_2026-12), a księgi bankowe na osobne dokumenty kont_<id>, żeby nie dobić do limitu 1 MB w Firestore.
  // Starszy pojedynczy dokument fin/kont dalej wczytuje się bez utraty danych, a kont_<id> ma pierwszeństwo (także przy usunięciu: { k, x: 1 }).
  function kontDoc(k) {
    k = String(k);
    let h = 2166136261;
    for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619) >>> 0;
    const slug = k.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
    return `kont_${slug}_${h.toString(36)}`;
  }

  // Zapamiętujemy znormalizowane pozycje paragonów, żeby przy każdym kolejnym odczycie nie mielić tysięcy starych wierszy przez słownik.
  const lineMemo = new WeakMap();
  const normLine = l => {
    if (lineMemo.has(l)) return lineMemo.get(l);
    const out = Sl.line(l);
    lineMemo.set(l, out);
    if (out && typeof out === 'object') lineMemo.set(out, out);
    return out;
  };
  function normTxList(arr) {
    for (const x of arr) {
      if (Array.isArray(x.it)) x.it = x.it.filter(l => l && typeof l === 'object').map(normLine);
      else delete x.it;
    }
    return arr;
  }
  function normal(j) {
    const o = E.normalize(j);
    for (const m in o.tx) normTxList(o.tx[m]);
    return o;
  }

  function flat(s, knownKont = null, clearLegacy = false) {
    const o = {};
    for (const k of E.KEYS) if (k !== 'tx' && k !== 'kont') o[k] = s[k];
    if (clearLegacy) o.kont = {};
    for (const m in s.tx) o['tx_' + m] = s.tx[m];
    const curDocs = new Set();
    for (const k in s.kont || {}) {
      const d = kontDoc(k);
      curDocs.add(d);
      o[d] = { k, v: s.kont[k] };
    }
    if (knownKont) {
      for (const [d, k] of knownKont) if (!curDocs.has(d)) o[d] = { k, x: 1 };
    }
    return o;
  }

  function unflat(raw, knownKont = null) {
    const o = { tx: {}, kont: isO(raw?.kont) ? { ...raw.kont } : {} };
    if (knownKont && isO(raw?.kont)) for (const k of Object.keys(raw.kont)) knownKont.set(kontDoc(k), k);
    for (const k in raw) {
      if (k === 'kont') continue;
      if (k.startsWith('tx_')) o.tx[k.slice(3)] = raw[k] || [];
      else if (k.startsWith('kont_')) {
        const e = raw[k];
        if (!isO(e) || typeof e.k !== 'string' || !e.k) continue;
        if (knownKont) knownKont.set(k, e.k);
        if (e.x) delete o.kont[e.k];
        else if (isO(e.v)) o.kont[e.k] = e.v;
      } else o[k] = raw[k];
    }
    return normal(o);
  }

  const secSame = (a, b) => a === b || U.canon(a) === U.canon(b);

  // ---------- zwroty i kwoty brutto ----------
  const gross = x => x.full ?? R.r2(x.amt + (x.zw || 0) + (x.zf || 0));
  const gKey = x => x.rid || x.id;
  const zAuto = z => R.r2(Math.max(z.o || 0, sum(z.m || [], q => q), sum(z.b || [], q => q[1])));
  const zEff = z => !z ? 0 : z.r ?? zAuto(z);
  const zParts = (s, k) => { const L = []; for (const m in s.tx) for (const x of s.tx[m]) if (gKey(x) === k) L.push(x); return L; };

  function zPick(L, a) {
    const eq = q => Math.abs(sum(q, l => l.a) - a) < .005, was = L.filter(l => l.z); if (was.length && eq(was)) return was;
    const P = L.filter(l => l.a > 0), one = P.filter(l => eq([l])); if (one.length) return [one[0]];
    const cut = L.filter(l => l.a < 0), net = cut.length ? P.filter(l => eq([l, ...cut])) : []; if (net.length === 1) return [net[0], ...cut];
    if (P.length <= 12) {
      const H = [];
      for (let i = 1; i < 1 << P.length && H.length < 2; i++) { const q = P.filter((l, j) => i >> j & 1); if (q.length > 1 && eq(q)) H.push(q); }
      if (H.length === 1) return H[0];
    }
    return [];
  }

  function zApply(s, k) {
    const P = zParts(s, k); if (!P.length) return;
    const h = P.find(x => x.zs) || P[0], tot = R.r2(sum(P, x => (x.za == null ? gross(x) : x.full ?? x.za))), L = P.flatMap(x => x.it || []);
    for (const x of P) { if (x.za != null) x.amt = x.za; delete x.za; delete x.zw; delete x.zf; }
    let a = Math.min(zEff(h.zs), tot);
    if (h.zs?.w && h.zs.w > tot - a + .005) { const w = R.r2(tot - a); if (w > .01) h.zs.w = w; else { delete h.zs.w; delete h.zs.t; } }
    const all = a > 0 && a >= tot - .005;
    const pick = all ? L : a > 0 ? (q => P.some(x => { const s1 = sum((x.it || []).filter(l => q.includes(l)), l => l.a); return s1 < 0 || s1 > gross(x) + .005; }) ? [] : q)(zPick(L, a)) : [];
    for (const l of L) if (pick.includes(l)) l.z = 1; else delete l.z;
    const part = P.map(x => all ? gross(x) : pick.length ? R.r2(sum((x.it || []).filter(l => l.z), l => l.a)) : 0);
    if (!pick.length && !all) P.map((x, i) => [gross(x), i]).sort((p, q) => q[0] - p[0]).forEach(([g, i]) => { const z = Math.min(g, a); part[i] = z; a = R.r2(a - z); });
    P.forEach((x, i) => { const z = part[i]; if (z > 0) { const f = x.full ? x.amt / x.full : 1; x.za = x.amt; x.zw = z; x.amt = Math.max(0, R.r2(x.amt - z * f)); } });
    let fz = Math.min(h.zs?.w || 0, R.r2(tot - sum(part, q => q)));
    P.map((x, i) => [R.r2(gross(x) - part[i]), x]).sort((p, q) => q[0] - p[0]).forEach(([g, x]) => {
      const z = Math.min(g, fz);
      if (z > .004) { x.za ??= x.amt; x.zf = R.r2(z); x.amt = Math.max(0, R.r2(x.amt - z * (x.full ? x.za / x.full : 1))); fz = R.r2(fz - z); }
    });
    if (h.zs && !zEff(h.zs) && !h.zs.w && !h.zs.b?.length && !h.zs.m?.length) delete h.zs;
  }

  const zMove = (s, a, b) => { if (a !== b) for (const q of s.receivables) if (q.k === a) q.k = b; };
  const zDrop = (s, k, shop) => {
    s.receivables = s.receivables.filter(q => q.k !== k || q.kind !== 'Zwroty' || !(shop && String(q.name || '').startsWith(shop + ': ')));
    for (const q of s.receivables) if (q.k === k) delete q.k;
  };
  function zPut(s, k, c, v) {
    const P = zParts(s, k); if (!P.length) return false;
    const h = P.find(x => x.zs) || P[0], z = h.zs ||= {}, was = zAuto(z), was0 = zEff(z);
    if (c === 'o') { if (v.a || v.w) { z.o = v.a || 0; z.w = v.w || 0; } }
    else if (c === 'b') { if (!(z.b ||= []).some(q => q[0] === v.id)) z.b.push([v.id, v.a]); }
    else if (c === 'm') { if (!(z.m ||= []).some(q => Math.abs(q - v.a) < .005)) z.m.push(v.a); }
    else if (c === 'w') z.w = v;
    else { z.r = v; if (z.w && v >= z.w - .005) delete z.w; }
    if (z.r != null && c !== 'r' && zAuto(z) > was && zAuto(z) > z.r) delete z.r;
    if ('bm'.includes(c) && z.w) z.w = R.r2(Math.max(0, z.w - Math.max(0, zEff(z) - was0)));
    else if (c === 'o' && v.w) z.w = R.r2(Math.max(0, Math.min(v.w, (v.a || 0) + v.w - zEff(z))));
    if (!(z.w > .004)) { delete z.w; delete z.t; }
    zApply(s, k);
    if (c === 'b') {
      const w = zParts(s, k).find(x => x.zs)?.zs.w || 0;
      if (w) { for (const q of s.receivables) if (q.k === k && q.kind === 'Zwroty' && q.amt > w) q.amt = w; }
      else s.receivables = s.receivables.filter(q => q.k !== k || q.kind !== 'Zwroty');
    }
    return true;
  }

  function dropTx(s, m, f) {
    const out = (s.tx[m] || []).filter(f);
    for (const x of out) if (x.chk?.startsWith('sup:')) {
      const u = s.supplements.find(q => q.id === x.chk.slice(4));
      if (u) {
        if (x.prev) u.bought = x.prev; else delete u.bought;
        if (x.prevE) u.end = x.prevE; else delete u.end;
        if (x.prevL) u.log = x.prevL;
      }
    }
    s.tx[m] = (s.tx[m] || []).filter(x => !out.includes(x));
    for (const k of new Set(out.map(gKey))) {
      const Z = out.find(x => gKey(x) === k && x.zs), P = zParts(s, k);
      if (!P.length) { zDrop(s, k, out.find(x => gKey(x) === k).shop); continue; }
      if (Z && !P.some(x => x.zs)) P[0].zs = Z.zs;
      if (P.some(x => x.zs)) zApply(s, k);
    }
  }

  // ---------- zgodność z bankiem i konta ----------
  const zNear = (g, n) => {
    const a = Bk.fold(g.shop), b = Bk.fold(n || ''), w = b.split(' ')[0];
    return !!a && !!b && (a.includes(b) || b.includes(a) || w.length > 3 && a.includes(w)) || g.shop === 'Amazon' && /amzn|amazon/.test(b) || g.shop === 'Allegro' && /allegro|payu/.test(b);
  };
  const ebId = i => /^eb/.test(i || '');
  const perM = L => {
    const O = [];
    for (const p of [...L].sort((p, q) => p[0] < q[0] ? -1 : 1)) {
      const l = O.at(-1);
      if (l && p[0] <= U.addD(l[1], 1)) { if (p[1] > l[1]) l[1] = p[1]; }
      else O.push([...p]);
    }
    return O;
  };
  const perIn = (L, d) => L.some(p => d >= p[0] && d <= p[1]);
  const perOf = (K, e) => {
    if (K[e ? 'pe' : 'pf']) return K[e ? 'pe' : 'pf'];
    const L = K.o.filter(o => ebId(o.id) === !!e || o.x && ebId(o.x) === !!e);
    return L.length ? perM([[L[0].d, L.at(-1).d], ...(L.length === K.o.length ? K.per : [])]) : [];
  };
  const kontOf = (K, e) => K.o.filter(o => ebId(o.id) === !!e && !o.x);
  const kontGen = n => /^(Przelew (na telefon|bez odbiorcy|wychodz|przychodz)|Płatność w internecie)/.test(n || '');
  const opNear = (a, b) => !!a.n && !!b.n && (zNear({ shop: a.n }, b.n) || zNear({ shop: b.n }, a.n));
  const opGap = (a, b) => U.dd(a.d, b.d);
  const opSame = (a, b) => opNear(a, b) || kontGen(a.n) || kontGen(b.n) || opGap(a, b) === 0 && Math.abs(a.a % 1) > .004;

  function kontPair(A, B) {
    const free = [...B], P = new Map();
    for (const [n, name] of [[0, 1], [1, 1], [3, 1], [0, 0], [1, 0], [3, 0]]) {
      for (const o of A) if (!P.has(o)) {
        const i = free.findIndex(q => Math.abs(q.a - o.a) < .005 && opGap(o, q) <= n && (!name || opNear(o, q)));
        if (i >= 0) P.set(o, free.splice(i, 1)[0]);
      }
    }
    return P;
  }
  function kontTw(F0, B) {
    const f = perOf(F0, 0), e = perOf(B, 1), inW = o => perIn(f, o.d) && perIn(e, o.d);
    const A1 = kontOf(F0, 0), B1 = kontOf(B, 1), a = A1.filter(inW), b = B1.filter(inW), P = kontPair(a, b), used = new Set(P.values());
    const more = (L, M1, put) => {
      const free = M1.filter(o => !inW(o));
      for (const o of L) {
        const i = free.findIndex(q => Math.abs(q.a - o.a) < .005 && opGap(o, q) <= 3 && (opSame(o, q) || Math.abs(o.a % 1) > .004));
        if (i >= 0) put(o, free.splice(i, 1)[0]);
      }
    };
    const m = Math.max(a.length, b.length);
    more(a.filter(o => !P.has(o)), B1, (o, q) => P.set(o, q));
    more(b.filter(o => !used.has(o)), A1, (o, q) => P.set(q, o));
    return { P, m };
  }
  const kontAl = (seen, K0) => {
    for (const K of Object.values(K0 || {})) for (const o of K.o) if (o.x) {
      if (seen.has(o.id)) seen.add(o.x);
      else if (seen.has(o.x)) seen.add(o.id);
    }
    return seen;
  };
  function kontPts(K) {
    const df = (a, b) => {
      const x = sum(K.o.filter(o => o.d > a && o.d <= b), o => o.a);
      return K.pts[b].flatMap(p => K.pts[a].map(q => R.r2(p - q - x))).sort((p, q) => Math.abs(p) - Math.abs(q))[0];
    };
    const fit = (a, b) => Math.abs(df(a, b)) < .005;
    const L = Object.keys(K.pts || {}).sort();
    const bad = L.filter((d, i) => i && i < L.length - 1 && !fit(L[i - 1], d) && !fit(d, L[i + 1]) && fit(L[i - 1], L[i + 1]));
    const P = L.filter(d => !bad.includes(d));
    return { df, P, bad, ok: P.slice(1).flatMap((b, i) => fit(P[i], b) ? [[P[i], b]] : []) };
  }
  const kontUniq = L => {
    const by = new Map(), one = [];
    for (const o of L) {
      const q = by.get(o.id) || o.x && by.get(o.x);
      if (!q) { one.push(o); by.set(o.id, o); if (o.x) by.set(o.x, o); continue; }
      const y = [o.id, o.x].find(i => i && i !== q.id && i !== q.x);
      if (y && !q.x) { q.x = y; by.set(y, q); }
      if (o.t) q.t = 1;
    }
    return one.sort((p, q) => p.d < q.d ? -1 : p.d > q.d ? 1 : 0);
  };
  function kontSelf(K) {
    const one = kontUniq(K.o), n = K.o.length - one.length; K.o = one;
    const { P } = kontTw(K, K); if (!P.size) return n;
    const left = K.o.filter(o => !P.has(o)), miss = o => { const q = kontPts({ ...K, o }); return q.P.length - 1 - q.ok.length; };
    if (miss(left) > miss(K.o)) return n;
    for (const [f, o] of P) { o.x = f.id; if (f.t) o.t = 1; if (f.n && (!o.n || kontGen(o.n))) o.n = f.n; }
    K.o = left; return n + P.size;
  }
  const kontBank = K => K.n.split(',')[0] + '|' + (K.cur || '');
  function kontJoin(s, keep = '') {
    const K = s.kont || {}; let n = 0;
    for (const i of Object.keys(K)) {
      if (/^(PLN|XXX)$/.test(K[i].cur || '')) { delete K[i].cur; n++; }
      if (i !== keep && !K[i].o.length && !Object.keys(K[i].pts || {}).length) { delete K[i]; n++; }
    }
    for (const i in K) n += kontSelf(K[i]);
    for (const i of Object.keys(K)) for (const j of Object.keys(K)) {
      const a = K[i], b = K[j];
      if (i === j || i === keep || !a?.o.length || !b?.o.length || kontBank(a) !== kontBank(b) || j !== keep && a.o.length > b.o.length) continue;
      const ids = new Set(b.o.flatMap(o => [o.id, o.x]));
      if (!a.o.some(o => ids.has(o.id) || o.x && ids.has(o.x))) {
        const T = [kontTw(a, b), kontTw(b, a)], c = T[0].P.size + T[1].P.size, m = T[0].m + T[1].m;
        if (!(c >= 5 && c >= .7 * m || c > 1 && c === m && T.every(t => [...t.P].every(([p, q]) => opSame(p, q))))) continue;
      }
      b.pe = perM([...perOf(a, 1), ...perOf(b, 1)]); b.pf = perM([...perOf(a, 0), ...perOf(b, 0)]); b.per = perM([...a.per, ...b.per]);
      b.pts ||= {}; for (const d in a.pts || {}) b.pts[d] = [...new Set([...(b.pts[d] || []), ...a.pts[d]])].slice(0, 6);
      b.o = kontUniq([...b.o, ...a.o]); if (a.n.length > b.n.length) b.n = a.n;
      kontSelf(b); delete K[i]; n++;
    }
    for (const i in K) for (const d of kontPts(K[i]).bad) { delete K[i].pts[d]; n++; }
    return n;
  }
  function kontDup(s) {
    const W = {}, put = (i, t, x) => { if (i) (W[i] ||= []).push([t, x]); }, del = new Set(), out = [], G = {};
    for (const m in s.tx) for (const x of s.tx[m]) {
      (G[gKey(x)] ||= []).push(x);
      for (const i of [x.bid, ...(x.bx || [])]) put(i, 'w', x);
      for (const i of x.rb || []) put(i, 'o', x);
      for (const q of x.zs?.b || []) put(q[0], 'z', x);
    }
    for (const m in s.inc) for (const x of s.inc[m]) put(x.bid, 'p', x);
    for (const o of s.firm.ops) put(o.id, 'f', o);
    for (const q of s.todo.mv || []) put(q.id, 'r', q);
    const rich = k => G[k].some(x => x.it?.length || x.rid || x.zs || x.full != null || x.note) ? 2 : G[k].some(x => x.u) ? 1 : 0;
    for (const K of Object.values(s.kont || {})) for (const o of K.o) {
      const A1 = W[o.id], B1 = o.x && W[o.x]; if (!A1 || !B1) continue;
      const [ta, a] = A1[0], [tb, b] = B1[0]; if (a === b) continue;
      if (ta === 'w' && tb === 'w') {
        const ka = gKey(a), kb = gKey(b); if (ka === kb) continue;
        const na = a.shop || '', nb = b.shop || ''; if (na && nb && !zNear({ shop: na }, nb) && !zNear({ shop: nb }, na)) continue;
        const ra = rich(ka), rb = rich(kb), k = ra === rb ? (ebId(o.id) ? ka : kb) : ra > rb ? kb : ka;
        if (rich(k) === 2 && ra === rb || G[k].length > 1 || [G[k][0].bid, ...(G[k][0].bx || [])].filter(Boolean).length > 1) continue;
        del.add(G[k][0]); out.push(G[k][0]);
      } else if (ta === 'r' || tb === 'r') {
        const q = ta === 'r' && tb === 'r' ? (!a.ok === !b.ok ? (ebId(a.id) ? a : b) : a.ok ? b : a) : ta === 'r' ? a : b;
        del.add(q); out.push(q);
      } else if (ta === 'p' && tb === 'p' || ta === 'f' && tb === 'f') {
        const q = ebId(o.id) ? a : b;
        del.add(q); out.push(q);
      }
    }
    if (del.size) {
      for (const m in s.tx) s.tx[m] = s.tx[m].filter(x => !del.has(x));
      for (const m in s.inc) s.inc[m] = s.inc[m].filter(x => !del.has(x));
      s.firm.ops = s.firm.ops.filter(x => !del.has(x));
      s.todo.mv = (s.todo.mv || []).filter(x => !del.has(x));
    }
    return out;
  }
  function kontPut(s, leds, nowMon = U.today()) {
    s.kont ||= {}; const lim = M.add(nowMon, -24) + '-01';
    for (const L of leds) {
      if (!L?.k || !Array.isArray(L.o) || !L.per || !s.kont[L.k] && !L.o.length) continue;
      const K = s.kont[L.k] ||= { n: L.n, per: [], pts: {}, o: [] }, e = L.e || L.o.some(o => ebId(o.id)) ? 1 : 0, pe = perOf(K, 1), pf = perOf(K, 0);
      K.n = L.n; if (L.cur) K.cur = L.cur;
      const by = new Map(); for (const o of K.o) { if (o.x) by.set(o.x, null); by.set(o.id, o); }
      for (const o of L.o) if (by.has(o.id)) { const q = by.get(o.id); if (q) q.d = o.d; } else if (o.d >= lim) K.o.push({ id: o.id, d: o.d, a: o.a, n: o.n, ...(o.t ? { t: 1 } : {}) });
      K.o = K.o.filter(o => o.d >= lim).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
      for (const d in L.pts) if (d >= U.addD(lim, -1)) K.pts[d] = L.pts[d];
      K.per = perM([...K.per, L.per]); K.pe = e ? perM([...pe, L.per]) : pe; K.pf = e ? pf : perM([...pf, L.per]);
      kontJoin(s, L.k);
    }
  }

  const ownCsv = t => {
    const h = In.fold(String(t || '').replace(/^\ufeff/, '').split(/\r?\n/, 1)[0].replace(/[";,\t]+/g, ' '));
    return /^data pozycja kwota sklep\b/.test(h) || /^miesiac\b.*\bfaktyczne saldo\b/.test(h);
  };
  const closeEarly = (m, nowIso = U.iso(), nowMon = nowIso.slice(0, 7)) => m > nowMon ? 2 : m === nowMon && nowIso < U.lastOf(m) ? 1 : 0;

  // ---------- ikony rodzajów produktów ----------
  const KI = { 'mięso i ryby': ['#ff9f91', 'M3 12c4-6 11-6 15 0-4 6-11 6-15 0zM18 12l3-4v8zM7.500 11h.01'], 'nabiał i jajka': ['#9fc3ff', 'M8 3h8v3l2 4v11H6V10l2-4zM6 13h12'], 'warzywa i owoce': ['#a8e08f', 'M12 8c-3-2.500-7-.5-7 4 0 4 3 8 5 8 1 0 1-.6 2-.6s1 .6 2 .6c2 0 5-4 5-8 0-4.500-4-6.500-7-4zM12 8c0-2 1-4 3-4'], pieczywo: ['#ffd479', 'M5 9a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4c0 1-.5 2-1 2.500V19H6v-7.500C5.500 11 5 10 5 9z'], 'gotowe jedzenie': ['#ffb87a', 'M4 11h16v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM9 7V4M12 7V3M15 7V4'], 'słodycze i przekąski': ['#f5a8cf', 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M8.500 10 4 7v10l4.500-3M15.500 10 20 7v10l-4.500-3'], napoje: ['#8fe0d6', 'M6 8h12l-1.500 13h-9zM12 8l2-5h3'], alkohol: ['#d9b3ff', 'M7 3h10l-1 6a4 4 0 0 1-8 0zM12 13v8M8 21h8'], 'suche i przyprawy': ['#e3cf9f', 'M7 3h10v4H7zM6 7h12v14H6zM6 12h12'], 'chemia i kosmetyki': ['#b9cbe0', 'M9 9h6v12H9zM10 9V5h5l2 2M10 5H7'], elektronika: ['#b9c7ff', 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2'], 'zwierzęta': ['#d2bfaa', 'M12 12c-3 0-5 3-5 5s2 3 5 2c3 1 5 0 5-2s-2-5-5-5zM7 9h.01M10.500 6h.01M13.500 6h.01M17 9h.01'], 'zdrowie i suplementy': ['#8fe0b0', 'M12 5v14M5 12h14M4 4h16v16H4z'], 'dom i ogród': ['#ffc9a3', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6'], 'ubrania i dodatki': ['#d8c4ff', 'M8 4 3 8l3 3 1-1v10h10V10l1 1 3-3-5-4c-1 2-7 2-8 0z'], 'sport i auto': ['#a9d8ff', 'M5 17a3 3 0 1 0 .01 0M19 17a3 3 0 1 0 .01 0M5 17l4-8h6l4 8M9 9l4 8'], 'gry i hobby': ['#ffe08a', 'M4 8h16v9H4zM8 11v3M6.500 12.500h3M15 12h.01M17 13.500h.01'], książki: ['#c9b8ff', 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6'], 'gry planszowe': ['#ffe08a', 'M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01'], rozrywka: ['#ffb3d1', 'M4 7h16v4a1.500 1.500 0 0 0 0 3v3H4v-3a1.500 1.500 0 0 0 0-3zM14 7v10'], 'hobby i zabawki': ['#a5e3d0', 'M12 4l2.300 5 5.200.600-3.900 3.600 1.100 5.300-4.700-2.700-4.700 2.700 1.100-5.300L4.500 9.600 9.700 9z'], przesyłki: ['#e3c49a', 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'], rachunki: ['#b9c9dc', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'], inne: ['#cbd3de', 'M4 9h16l-2 11H6zM8 9l3-5M16 9l-3-5'] };
  const kIco = k => `<i class="mono" style="--c:${(KI[k] || KI.inne)[0]}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${(KI[k] || KI.inne)[1]}"/></svg></i>`;

  return {
    kontDoc, normal, normTxList, flat, unflat, secSame,
    gross, gKey, zAuto, zEff, zParts, zPick, zApply, zMove, zDrop, zPut, dropTx, zNear,
    ebId, perM, perIn, perOf, kontOf, kontGen, opNear, opGap, opSame, kontPair, kontTw, kontAl, kontPts, kontUniq, kontSelf, kontBank, kontJoin, kontDup, kontPut,
    ownCsv, closeEarly, KI, kIco
  };
})();
if (typeof module !== 'undefined') module.exports = Ledger;
