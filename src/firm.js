// Firma (B2B): przychód z umów, ZUS według etapu, podatek i kwota na rękę miesiąc po miesiącu. Bez DOM-u.
const Firm = (() => {
  const idx = m => { const [y, k] = m.split('-').map(Number); return y * 12 + k - 1; };
  const str = i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
  const add = (m, n) => str(idx(m) + n), yr = m => +m.slice(0, 4), mo = m => +m.slice(5, 7);
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;

  // base: podstawa pełnego ZUS, min: płaca minimalna, h1–h3: zdrowotna na ryczałcie, lin: limit odliczenia zdrowotnej na liniowym.
  // Zdrowotna na ryczałcie na 2027 to prognoza, GUS poda dane w styczniu.
  const RATES = {
    2026: { base: 5652, min: 4806, h1: 498.35, h2: 830.58, h3: 1495.04, lin: 14100 },
    2027: { base: 6019.8, min: 4950, h1: 528.28, h2: 880.47, h3: 1584.85, lin: 15100 }
  };
  const FORMS = { ryczalt: 'ryczałt', liniowy: 'liniowy 19%', skala: 'skala 12/32%' };

  function rates(f, y) {
    const own = f.rates || {}, known = [...new Set([...Object.keys(RATES), ...Object.keys(own)])].map(Number).sort((a, b) => a - b);
    const last = known.filter(k => k <= y).at(-1) ?? known[0], r = {};
    for (const k of known) if (k <= last || k === known[0]) Object.assign(r, RATES[k], own[k]);
    const g = y > last ? (1 + (+f.zusUp || 0) / 100) ** (y - last) : 1;
    for (const k in r) r[k] = r2(r[k] * g);
    return r;
  }

  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, (h + l - 7 * m + 114) % 31 + 1);
  }
  const wd = {}, OFF = {};
  const offs = y => { if (OFF[y]) return OFF[y]; const E = easter(y), s = new Set(['1-1', '1-6', '5-1', '5-3', '8-15', '11-1', '11-11', '12-24', '12-25', '12-26']); for (const n of [1, 60]) { const d = new Date(E); d.setDate(d.getDate() + n); s.add(`${d.getMonth() + 1}-${d.getDate()}`); } return OFF[y] = s; };
  // termin w weekend albo święto przechodzi na następny dzień roboczy
  function due(m, day) { const d = new Date(yr(m), mo(m) - 1, day); while (d.getDay() % 6 === 0 || offs(d.getFullYear()).has(`${d.getMonth() + 1}-${d.getDate()}`)) d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  // dni robocze w Polsce, z wolną Wigilią
  function workdays(m, after) {
    if (!after && wd[m]) return wd[m];
    const y = yr(m), k = mo(m), off = offs(y);
    let n = 0;
    for (const d = new Date(y, k - 1, 1); d.getMonth() === k - 1; d.setDate(d.getDate() + 1)) if ((!after || d.getDate() > +after.slice(8)) && d.getDay() % 6 && !off.has(`${k}-${d.getDate()}`)) n++;
    return after ? n : wd[m] = n;
  }

  // godziny albo dni w miesiącu: przepracowane do dziś, a reszta miesiąca w zwykłym tempie
  function qty(c, m) {
    const all = workdays(m), typ = +c.hours || Math.max(0, all - (+c.off || 0) / 12) * (c.mode === 'godz' ? 8 : 1), w = c.hw?.[m];
    return w ? r2(+w.h + (all ? workdays(m, w.d) / all : 0) * typ) : typ;
  }
  const rate = (c, m) => { let v = 0; for (const s of c.steps || []) if (!s.from || s.from <= m) v = +s.amt || 0; return v; };
  // prawdziwe faktury zastępują szacunek; przy liczeniu ostrożnym miesiące bez wpisanych godzin biorą najmniejszą liczbę
  const fold = t => String(t ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const CORP = /^(sp|z|o|oo|sa|s|a|sc|sk|ska|spolka|ltd|inc|llc|gmbh|plc|bv|nv)$/;
  function same(a, b) {
    const fa = fold(a), fb = fold(b); if (!fa || !fb) return false; if (fa === fb) return true;
    const wa = fa.split(' ').filter(w => !CORP.test(w)), wb = fb.split(' ').filter(w => !CORP.test(w));
    if (!wa.length || !wb.length) return false;
    const [s, l] = wa.length <= wb.length ? [wa, wb] : [wb, wa], sj = s.join(' ');
    if (sj.length >= 4 && s.every(w => l.includes(w))) return true;
    if (s.length === 1 && sj.length >= 2 && l.length >= sj.length) {
      const ini = l.map(w => w[0]).join('');
      if (ini === sj || sj.length >= 3 && ini.startsWith(sj)) return true;
    }
    return false;
  }
  const pickC = (K, nm) => K.find(c => fold(c.name) === fold(nm)) || K.filter(c => same(c.name, nm)).sort((a, b) => fold(b.name).length - fold(a.name).length)[0] || null;
  // jednorazowa faktura: premia albo projekt, za dużo jak na godziny w miesiącu (albo tak zaznaczona ręcznie, pole one)
  const maxQ = c => c.mode === 'godz' ? 320 : 31, isOne = (c, o) => o.one != null ? !!o.one : c.mode !== 'mies' && rate(c, o.per) > 0 && (o.amt - o.vat) / rate(c, o.per) > maxQ(c);
  const prep = (f, K) => {
    const by = new Map(K.map(c => [c, [{}, {}]]));
    for (const o of f.ops || []) if (o.t === 'inv') { const c = pickC(K, o.nm); if (c) { const [act, reg] = by.get(c), v = o.amt - o.vat; act[o.per] = r2((act[o.per] || 0) + v); if (!isOne(c, o)) reg[o.per] = r2((reg[o.per] || 0) + v); } }
    return K.map(c => ({ ...c, act: by.get(c)[0], reg: by.get(c)[1], ...(f.safe && +c.hmin && c.mode !== 'mies' ? { hours: +c.hmin } : {}) }));
  };
  // z ilu godzin wyszły dotychczasowe faktury
  const past = (f, c) => { const { act: a, reg: g } = prep(f, [c])[0]; return Object.keys(a).sort().map(m => { const q = rate(c, m), h = q && g[m] != null ? r2(g[m] / q) : null, x = g[m] == null || h > maxQ(c); return { m, net: a[m], h: x ? null : h, x, one: r2(a[m] - (g[m] || 0)) }; }); }; // x: sama jednorazowa faktura, one: jej kwota
  // zwykłe faktury z umowy c za miesiąc m, które już wpłynęły
  const regular = (f, K, c, m) => (f.ops || []).filter(o => o.t === 'inv' && o.per === m && pickC(K, o.nm) === c && !isOne(c, o));
  // kiedy przyjdą pieniądze za miesiąc m: tyle dni po jego końcu, ile wpisano w umowie
  const payDay = (c, m) => c.pd == null || c.pd === '' ? '' : new Date(Date.UTC(yr(m), mo(m), Math.max(0, Math.min(120, Math.round(+c.pd) || 0)))).toISOString().slice(0, 10);
  // Faktura bez miesiąca w numerze: biorę ten, którego termin zapłaty jest najbliżej dnia wpływu. Klienci częściej płacą po terminie niż
  // dużo przed nim, a miesiąc, za który faktura już jest, rzadko trafia się drugi raz.
  function perOf(f, K, o) {
    const c = pickC(K, o.nm), d = o.d.slice(0, 7); if (!c || !payDay(c, d)) return o.per || d;
    const cost = m => { const n = (Date.parse(o.d) - Date.parse(payDay(c, m))) / 864e5; return (n < 0 ? -n * 2 : n) + (regular(f, K, c, m).length ? 20 : 0); };
    return [0, -1, -2, -3, -4, -5].map(n => add(d, n)).filter((m, i) => !i || !c.from || m >= c.from).sort((a, b) => cost(a) - cost(b))[0];
  }
  // stawka, przez którą dzielą się wszystkie faktury (pełne godziny)
  function guess(nets) { if (nets.length < 2) return null; const g = nets.map(x => Math.round(x * 100)).reduce(function gcd(a, b) { return b ? gcd(b, a % b) : a; }) / 100; return g >= 30 && g <= 600 ? g : null; }
  // ile godzin trzeba, żeby w miesiącu m zostało na rękę goal
  function need(f, K, id, m, goal) {
    const net = h => make(f, K.map(c => c.id === id ? { ...c, ov: { ...c.ov, [m]: h * rate(c, m) } } : c)).get(m).net; if (net(400) < goal) return null;
    let a = 0, b = 400; for (let i = 0; i < 14; i++) { const h = (a + b) / 2; net(h) >= goal ? b = h : a = h; } return Math.ceil(b * 2) / 2;
  }

  function revenue(c, m) {
    if (!c.from || m < c.from || (c.to && m > c.to)) return 0;
    if (c.ov && c.ov[m] != null) return +c.ov[m];
    // jednorazowa faktura nie zastępuje wpisanych godzin, dopóki nie przyjdzie zwykła
    if (c.act && c.act[m] != null) return c.hw?.[m] && c.reg[m] == null ? r2(c.act[m] + rate(c, m) * qty(c, m)) : c.act[m];
    let v = 0; for (const s of c.steps || []) if (!s.from || s.from <= m) v = +s.amt || 0;
    if (c.mode === 'mies') return v;
    return r2(v * qty(c, m));
  }

  // ulga na start: 6 miesięcy, a przy starcie w środku miesiąca ten niepełny dochodzi gratis; potem 24 miesiące preferencyjnych
  function stages(f, contracts) {
    const s = f.start || contracts.map(c => c.from).filter(Boolean).sort()[0]; if (!s) return null;
    const m0 = s.slice(0, 7), full = !s[7] || s.slice(8) === '01', ex = contracts.some(c => c.ex);
    const ue = f.ulga && !ex ? add(m0, full ? 5 : 6) : add(m0, -1), pe = f.pref && !ex ? add(ue, 24) : ue;
    return { m0, ulgaEnd: ue, prefEnd: pe, hasU: ue >= m0, hasP: pe > ue, ex };
  }
  const stage = (st, m) => !st || m < st.m0 ? '' : m <= st.ulgaEnd ? 'ulga' : m <= st.prefEnd ? 'pref' : 'pelny';

  function social(f, st, m) {
    const k = stage(st, m); if (!k || k === 'ulga' || f.etat) return 0;
    const r = rates(f, yr(m));
    return k === 'pref' ? r2(r2(r.min * .3) * (f.chor ? .3164 : .2919)) : r2(r.base * (f.chor ? .3409 : .3164));
  }

  function make(f, contracts, form = f.form) {
    contracts = prep(f, contracts);
    const st = stages(f, contracts), years = {}, costs = +f.costs || 0;
    function year(y) {
      if (years[y]) return years[y];
      const R = rates(f, y), prev = rates(f, y - 1), out = {}, ms = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
      const rev = ms.map(m => contracts.map(c => revenue(c, m))), tot = rev.flat().reduce((a, b) => a + b, 0);
      let inc = 0, hp = 0, paid = 0;
      ms.forEach((m, i) => {
        const on = st && m >= st.m0, r = rev[i].reduce((a, b) => a + b, 0), soc = social(f, st, m), hmin = r2(.09 * (i ? R : y - 1 >= 2026 ? prev : R).min);
        let health = 0, tax = 0;
        if (on && form === 'ryczalt') {
          health = tot <= 60000 ? R.h1 : tot <= 300000 ? R.h2 : R.h3;
          const ded = soc + health / 2;
          tax = Math.round(contracts.reduce((t, c, j) => t + (r ? Math.max(0, rev[i][j] - ded * rev[i][j] / r) * (+c.ry || 12) / 100 : 0), 0));
        } else if (on) {
          const d = r - costs - soc; inc += d;
          health = r2(Math.max(hmin, d * (form === 'liniowy' ? .049 : .09))); hp += health;
          const b = Math.max(0, inc - (form === 'liniowy' ? Math.min(hp, R.lin) : 0));
          const due = form === 'liniowy' ? b * .19 : Math.max(0, Math.min(b, 120000) * .12 - 3600) + Math.max(0, b - 120000) * .32;
          tax = Math.max(0, Math.round(due - paid)); paid += tax;
        }
        const vat = contracts.reduce((t, c, j) => t + rev[i][j] * (+c.vat || 0) / 100, 0);
        out[m] = { m, rev: r, by: rev[i], soc, health, zus: soc + health, tax, costs: on ? costs : 0, vat, net: r - soc - health - tax - (on ? costs : 0), stage: stage(st, m) };
      });
      return years[y] = out;
    }
    const get = m => year(yr(m))[m];
    // pieniądze na koncie: faktury z opóźnieniem płatności, ZUS i podatek za poprzedni miesiąc
    // z kontem „Wypłata…” każdy miesiąc liczy się tak samo jak ono: praca z tego miesiąca, już po ZUS i podatku za ten miesiąc
    const cash = (m, acc) => { if (acc) return r2(get(m).net); const p = get(add(m, -1)); return r2(contracts.reduce((t, c) => t + revenue(c, add(m, -(+c.lag || 0))), 0) - p.zus - p.tax - get(m).costs); };
    return { get, cash, st };
  }
  // ---------- rozliczenie z wyciągów ----------
  // Faktury i zapłacone podatki z konta firmowego; ile jeszcze odłożyć za każdy miesiąc. cover: okresy, z których są wyciągi.
  const RY = [17, 15, 14, 12.5, 12, 10, 8.5, 5.5, 3];
  function book(f, contracts, cover, now) {
    const ops = f.ops || [], inv = ops.filter(o => o.t === 'inv'), st = stages(f, contracts), who = [...new Set(inv.map(o => o.nm))], net = o => r2(o.amt - o.vat);
    const paid = (t, m) => { const L = ops.filter(o => o.t === t && o.per === m); return L.length ? r2(L.reduce((s, o) => s + o.amt, 0)) : null; };
    const health = m => { const y = yr(m), r = rates(f, y); if (f.form === 'ryczalt') { const c = inv.filter(o => o.per <= m && yr(o.per) === y).reduce((s, o) => s + net(o), 0); return c <= 60000 ? r.h1 : c <= 300000 ? r.h2 : r.h3; } const hmin = r2(.09 * (mo(m) > 1 ? r : y - 1 >= 2026 ? rates(f, y - 1) : r).min), d = inv.filter(o => o.per === m).reduce((s, o) => s + net(o), 0) - (+f.costs || 0) - social(f, st, m); return r2(Math.max(hmin, d * (f.form === 'liniowy' ? .049 : .09))); };
    const tax = (m, R) => { const L = inv.filter(o => o.per === m), s = L.reduce((t, o) => t + net(o), 0), d = social(f, st, m) + health(m) / 2; return s ? Math.round(L.reduce((t, o) => t + Math.max(0, net(o) - d * net(o) / s) * R[o.nm] / 100, 0)) : 0; };
    const ms = [...new Set(inv.map(o => o.per))].sort(), known = ms.filter(m => (paid('pit', m) || 0) > 0);
    // stawki, przy których wyliczony ryczałt zgadza się z tym, co zapłacono
    let fit = null;
    if (f.form === 'ryczalt' && known.length && who.length < 4) { let best = Infinity; const go = (i, R) => { if (i < who.length) return RY.forEach(q => go(i + 1, { ...R, [who[i]]: q })); const e = known.map(m => Math.abs(tax(m, R) / paid('pit', m) - 1)), t = e.reduce((a, b) => a + b, 0); if (Math.max(...e) < .025 && t < best) { best = t; fit = R; } }; go(0, {}); if (fit) for (const n of who) if (!inv.some(o => o.nm === n && known.includes(o.per))) delete fit[n]; }
    const rate = {}, src = {}; for (const n of who) { const c = pickC(contracts, n), own = f.prate?.[n]; rate[n] = +(own || c?.ry || fit?.[n] || 12); src[n] = own ? 'own' : c ? 'umowa' : fit?.[n] ? 'fit' : ''; }
    const cov = (cover || []).slice().sort((a, b) => a[0] < b[0] ? -1 : 1), from = cov[0]?.[0] || '', inCov = d => cov.some(p => p[0] <= d && d <= p[1]);
    const preCov = (n, d) => !!from && (d <= from || d.slice(0, 7) === from.slice(0, 7) && from > n + '-10');
    const months = ms.map(m => {
      const n = add(m, 1), L = inv.filter(o => o.per === m), it = [['zus', 20, r2(social(f, st, m) + health(m))], ['pit', 20, f.form === 'ryczalt' ? tax(m, rate) : null], ['vat', 25, r2(L.reduce((s, o) => s + o.vat, 0))]].map(([t, day, est]) => {
        const p = paid(t, m), d = due(n, day); return { t, d, amt: p ?? est, st: p != null ? 'paid' : preCov(n, d) || est == null || !est ? 'none' : inCov(d) ? 'miss' : d < now ? 'late' : 'open' };
      });
      return { m, inv: L, net: r2(L.reduce((s, o) => s + net(o), 0)), vat: r2(L.reduce((s, o) => s + o.vat, 0)), it, left: r2(it.reduce((s, x) => s + (/miss|late|open/.test(x.st) ? x.amt : 0), 0)) };
    });
    return { months, who, rate, src, left: r2(months.reduce((s, x) => s + x.left, 0)) };
  }
  // ile firma naprawdę dała w miesiącu: faktury bez VAT minus zapłacony ZUS i podatek
  const earned = (f, m) => r2((f.ops || []).filter(o => o.d.slice(0, 7) === m).reduce((s, o) => s + (o.t === 'inv' ? o.amt - o.vat : o.t === 'vat' ? 0 : -o.amt), 0));
  return { qty, rate, past, regular, isOne, payDay, perOf, guess, need, same, book, earned, due, RY, make, rates, stages, stage, workdays, revenue, RATES, FORMS, add };
})();
if (typeof module !== 'undefined') module.exports = Firm;
