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
  const wd = {};
  // dni robocze w Polsce, z wolną Wigilią
  function workdays(m) {
    if (wd[m]) return wd[m];
    const y = yr(m), k = mo(m), E = easter(y), off = new Set(['1-1', '1-6', '5-1', '5-3', '8-15', '11-1', '11-11', '12-24', '12-25', '12-26']);
    for (const n of [1, 60]) { const d = new Date(E); d.setDate(d.getDate() + n); off.add(`${d.getMonth() + 1}-${d.getDate()}`); }
    let n = 0;
    for (const d = new Date(y, k - 1, 1); d.getMonth() === k - 1; d.setDate(d.getDate() + 1)) if (d.getDay() % 6 && !off.has(`${k}-${d.getDate()}`)) n++;
    return wd[m] = n;
  }

  function revenue(c, m) {
    if (!c.from || m < c.from || (c.to && m > c.to)) return 0;
    if (c.ov && c.ov[m] != null) return +c.ov[m];
    let v = 0; for (const s of c.steps || []) if (!s.from || s.from <= m) v = +s.amt || 0;
    if (c.mode === 'mies') return v;
    const days = Math.max(0, workdays(m) - (+c.off || 0) / 12);
    return r2(c.mode === 'godz' ? v * (+c.hours || days * 8) : v * (+c.hours || days));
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
    const cash = m => { const p = get(add(m, -1)); return r2(contracts.reduce((t, c) => t + revenue(c, add(m, -(+c.lag || 0))), 0) - p.zus - p.tax - get(m).costs); };
    return { get, cash, st };
  }
  return { make, rates, stages, stage, workdays, revenue, RATES, FORMS, add };
})();
if (typeof module !== 'undefined') module.exports = Firm;
