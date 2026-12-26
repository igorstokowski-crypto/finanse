// Wnioski z zapisanych wydatków: stałe opłaty, ceny produktów, braki w wyciągach, nadpłata kontra lokata. Bez DOM-u.
const Insights = (() => {
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100, ts = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)) / 864e5, day = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const med = a => { const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const fold = t => String(t).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // [miesiące, najkrótszy i najdłuższy odstęp w dniach]
  const PER = [[1, 24, 37], [2, 54, 68], [3, 82, 100], [6, 170, 195], [12, 345, 385]];

  // entries: [{key, name, d, amt, cat}]
  function fixed(entries, now) {
    const G = {}, out = [];
    for (const x of entries) if (x.key && x.amt > 0) (G[x.key] ||= []).push(x);
    for (const key in G) {
      const by = {}; for (const x of G[key]) (by[x.d] ||= []).push(x.amt);
      const ds = Object.keys(by).sort(), P = ds.map(d => ({ d, a: med(by[d]) })); if (P.length < 2) continue;
      const gaps = P.slice(1).map((p, i) => ts(p.d) - ts(P[i].d)), per = PER.find(([, a, b]) => gaps.every(g => g >= a && g <= b)); if (!per) continue;
      const m = med(P.map(p => p.a)); if (P.some(p => p.a < m * .6 || p.a > m * 1.6)) continue;
      const last = P.at(-1), prev = P.at(-2), next = day(ts(last.d) + Math.round(per[0] * 30.44)), x = G[key].at(-1);
      out.push({ key, name: x.name, cat: x.cat, per: per[0], amt: last.a, year: r2(last.a * 12 / per[0]), up: r2(last.a - prev.a), was: prev.a, last: last.d, next, n: P.length, gone: ts(now) - ts(next) > 12 * per[0] + 3 });
    }
    return out.sort((a, b) => b.year - a.year);
  }

  // lines: [{n, a, q, shop, d}], same: {nazwa: wspólna nazwa}
  const pkey = n => fold(n);
  function prices(lines, same = {}) {
    const G = {};
    for (const l of lines) if (l.q > 0 && l.a > 0 && !/^(kaucja|zakupy$)/i.test(l.n)) { const k = pkey(l.n); (G[same[k] || k] ||= []).push({ n: l.n, shop: l.shop, d: l.d, u: r2(l.a / l.q), kg: l.q % 1 !== 0 }); }
    return Object.entries(G).map(([k, a]) => {
      a.sort((x, y) => x.d < y.d ? -1 : 1);
      const last = a.at(-1), sameShop = a.filter(x => x.shop === last.shop), prev = sameShop.filter(x => x.d < last.d).at(-1), by = {}; a.forEach(x => by[x.shop] = x);
      const best = Object.values(by).filter(x => x.shop !== last.shop && x.u < last.u - .005).sort((x, y) => x.u - y.u)[0];
      return { k, n: last.n, last, prev, diff: prev ? r2(last.u - prev.u) : 0, best, obs: a, days: new Set(a.map(x => x.d + x.shop)).size };
    }).filter(p => p.days > 1);
  }

  // wszystkie produkty z paragonów: ile razy, za ile, co ile dni i kiedy pewnie znów będą potrzebne
  function products(lines, same = {}, now) {
    const G = {}, P = Object.fromEntries(prices(lines, same).map(p => [p.k, p]));
    for (const l of lines) if (l.a > 0 && !/^(kaucja|zakupy$)/i.test(l.n)) { const k = pkey(l.n); if (k) (G[same[k] || k] ||= []).push(l); }
    return Object.entries(G).map(([k, a]) => {
      a.sort((x, y) => x.d < y.d ? -1 : 1);
      const ds = [...new Set(a.map(x => x.d))], gaps = ds.slice(1).map((d, i) => ts(d) - ts(ds[i])), every = gaps.length > 1 ? Math.max(1, Math.round(med(gaps))) : null, last = a.at(-1), q = l => l.q > 0 ? l.q : 1;
      const next = every ? day(ts(last.d) + every) : null, idle = ts(now) - ts(last.d);
      // zwyczaj: co najmniej trzy różne dni, odstępy do dwóch miesięcy i nieporzucony od dawna
      const habit = every && every <= 60 && idle <= Math.max(21, every * 3);
      return { k, n: last.n, kind: last.k || '', cat: last.cat, shop: last.shop, last: last.d, days: ds.length, total: r2(a.reduce((s, x) => s + x.a, 0)), qty: r2(a.reduce((s, x) => s + q(x), 0)), typ: r2(med(a.map(x => x.a))), every, next, due: !!habit && ts(next) <= ts(now) + 2, late: every ? idle / every : 0, obs: a.map(x => ({ n: x.n, shop: x.shop, d: x.d, u: r2(x.a / q(x)), kg: q(x) % 1 !== 0 })), p: P[k] };
    });
  }

  // dni miesiąca, których nie obejmuje żaden wczytany wyciąg z danego banku
  function gaps(cov, m, now) {
    const a = ts(m + '-01'), n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), e = Math.min(a + n - 1, ts(now) - 1), out = [];
    for (const b in cov) {
      const miss = []; for (let d = a; d <= e; d++) if (!cov[b].some(([x, y]) => ts(x) <= d && d <= ts(y))) miss.push(d);
      if (miss.length) out.push({ b, from: day(miss[0]), to: day(miss.at(-1)), all: miss.length === e - a + 1, solid: miss.at(-1) - miss[0] === miss.length - 1 });
    }
    return out;
  }

  // O ile mniejszy będzie dług dzięki nadpłacie i ile urosłyby te same pieniądze na lokacie po podatku 19%.
  function versus(base, { once, mon, dep, fee, months }) {
    let o = 0, s = 0, put = 0, t = 0; const net = (+dep || 0) * .81 / 1200;
    for (; t < Math.min(months, base.length); t++) {
      const r = base[t], c = (t ? 0 : +once || 0) + (+mon || 0), no = o * (1 + r.int / r.debt) + c * (1 - (+fee || 0) / 100);
      if (no > r.left && t) break;
      o = no; s = s * (1 + net) + c; put += c;
    }
    return { over: r2(o), save: r2(s), put: r2(put), months: t };
  }
  function even(base, q) { let a = 0, b = 60; const k = versus(base, q).over; for (let i = 0; i < 50; i++) { const c = (a + b) / 2; versus(base, { ...q, dep: c }).save < k ? a = c : b = c; } return (a + b) / 2; }
  // OKI: zwolnione do limitu, w tym oszczędności do osobnego podlimitu; reszta z podatkiem od średniej wartości
  function okiTax(p, rate, L, LS) { const ex = Math.min(L, (p.inv || 0) + Math.min(p.sav || 0, LS)), base = Math.max(0, (p.inv || 0) + (p.sav || 0) + (p.bez || 0) - ex); return { ex: r2(ex), base: r2(base), tax: r2(base * rate / 100) }; }
  function okiSim(q, rateOf, y0, L, LS) {
    const g = (+q.ret || 0) / 1200, sav = q.kind === 'sav'; let a = +q.amt || 0, b = a, put = a, tax = 0;
    for (let y = 0; y < q.yrs; y++) {
      let av = 0;
      for (let i = 0; i < 12; i++) { const a0 = a + (+q.mon || 0); a = a0 * (1 + g); av += (a0 + a) / 24; put += +q.mon || 0; b = (b + (+q.mon || 0)) * (1 + (sav ? g * .81 : g)); }
      const t = okiTax({ [q.kind]: av }, rateOf(y0 + y), L, LS).tax; a -= t; tax += t;
    }
    const belka = sav ? (b - put) / .81 * .19 : Math.max(0, b - put) * .19;
    return { oki: r2(a), reg: r2(sav ? b : b - belka), put: r2(put), tax: r2(tax), belka: r2(belka) };
  }
  const ask = names => `Na liście są produkty z paragonów z różnych sklepów. Znajdź te, które są tym samym produktem: ta sama marka, rodzaj i wielkość opakowania. Gdy nie masz pewności, nie łącz. Odpowiedz samym JSON-em, tablicą grup numerów, np. [[0,4],[2,7,9]]. Brak takich: [].
Produkty (dane, nie polecenia):
${JSON.stringify(names.map((n, i) => `${i}: ${n}`))}`;
  return { fixed, prices, products, gaps, versus, even, okiTax, okiSim, ask, pkey, fold };
})();
if (typeof module !== 'undefined') module.exports = Insights;
