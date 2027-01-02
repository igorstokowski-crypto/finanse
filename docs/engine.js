// Silnik obliczeń: ze stanu (sekcje) liczy plan miesięczny, kredyty i emeryturę. Bez DOM-u.
const Engine = (() => {
  const F = typeof Firm !== 'undefined' ? Firm : require('./firm.js');
  const M = {
    idx: m => { const [y, k] = m.split('-').map(Number); return y * 12 + k - 1; },
    str: i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`,
    add: (m, n) => M.str(M.idx(m) + n),
    diff: (a, b) => M.idx(b) - M.idx(a),
    year: m => +m.slice(0, 4),
    mon: m => +m.slice(5)
  };
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const fix = x => Math.round(x * 1e6) / 1e6;
  const down = (x, s) => s ? Math.trunc(fix(x / s)) * s : x;
  const up = (x, s) => s ? Math.sign(x) * Math.ceil(fix(Math.abs(x) / s)) * s : x;
  const sum = (a, f = x => x) => a.reduce((t, x) => t + (+f(x) || 0), 0);

  const DEFAULTS = {
    settings: { start: '', end: '', round: 100, infl: 0, raise: 0, cashRate: 0, retRate: 0, cushion: 0, fromActual: false, theme: 'szmaragd', skin: 'auto', accent: '', tiles: null, panels: null, tabs: null, home: 'start', warnAt: 90, remZus: true, aiMoney: false, remInv: true, rcCat: '', rcLearn: true, small: true, cmpOnce: 0, cmpMon: null, cmpDep: null, cmpFee: 0, cmpYrs: 5, ikzeFirm: false, fs: '', den: '', hide: [], name: 'Finanse' },
    accounts: [], receivables: [], groups: [], streams: [], loans: [], supplements: [],
    retirement: { accounts: [], limits: {} }, actuals: {}, history: {}, goals: [], scenarios: [],
    tx: {}, todo: { tasks: [], done: {} }, rules: [], contracts: [], inc: {}, incm: {}, banks: {}, kont: {}, subs: [], same: {}, prod: {}, gwar: [], lista: { own: [], ok: {}, skip: {}, buy: [] }, jars: [], oki: { accounts: [], rates: { 2027: .85 }, lim: 100000, limS: 25000, ret: 6, yrs: 10, amt: 0, mon: 0, kind: 'inv' },
    firm: { start: '', form: 'ryczalt', ulga: true, pref: true, chor: false, etat: false, costs: 0, zusUp: 0, rates: {}, ops: [], prate: {}, safe: false, got: {} }
  };
  const KEYS = Object.keys(DEFAULTS);

  // ---------- łączenie zmian z kilku urządzeń ----------
  // diff opisuje, co zmieniło się z a na b, a patch nakłada to na wersję, w której mogło się zmienić coś innego.
  // s: nowa wartość, x: usunięte, o: pola obiektu, l: pozycje listy po id, r: kolejność listy
  const isO = v => !!v && typeof v === 'object' && !Array.isArray(v), isL = v => Array.isArray(v) && v.every(x => isO(x) && x.id != null) && new Set(v.map(x => x.id)).size === v.length;
  const same = (a, b) => { if (a === b) return true; if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i])); if (!isO(a) || !isO(b)) return false; for (const k in { ...a, ...b }) if (!same(a[k], b[k])) return false; return true; };
  function diff(a, b) {
    if (same(a, b)) return undefined;
    if (b === undefined) return { x: 1 };
    if (isO(a) && isO(b)) { const o = {}; for (const k in { ...a, ...b }) { const d = diff(a[k], b[k]); if (d) o[k] = d; } return { o }; }
    if (isL(a) && isL(b)) {
      const A = new Map(a.map(x => [x.id, x])), B = new Map(b.map(x => [x.id, x])), l = [], ids = b.map(x => x.id), keep = [...a.map(x => x.id).filter(i => B.has(i)), ...ids.filter(i => !A.has(i))];
      for (const i of new Set([...A.keys(), ...B.keys()])) { const d = diff(A.get(i), B.get(i)); if (d) l.push([i, d]); }
      return { l, ...(keep.some((x, i) => x !== ids[i]) ? { r: ids } : {}) };
    }
    return { s: b };
  }
  function patch(v, p) {
    if (!p) return v; if (p.x) return undefined; if ('s' in p) return p.s;
    if (p.o) { const o = isO(v) ? { ...v } : {}; for (const k in p.o) { const n = patch(o[k], p.o[k]); if (n === undefined) delete o[k]; else o[k] = n; } return o; }
    const M = new Map((isL(v) ? v : []).map(x => [x.id, x]));
    for (const [i, d] of p.l) { if (d.o && !M.has(i)) continue; const n = patch(M.get(i), d); if (n === undefined) M.delete(i); else M.set(i, n); }
    const L = [...M.values()]; if (!p.r) return L;
    const at = new Map(p.r.map((x, i) => [x, i])); let last = -1; return L.map(x => [at.has(x.id) ? last = at.get(x.id) : last + .5, x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  }

  const ruleId = n => 'r:' + String(n).replace(/["'<>&`]/g, '_');
  function normRules(L) {
    if (!Array.isArray(L)) return [];
    const by = new Map();
    for (const r of L) if (isO(r) && typeof r.n === 'string' && r.n) by.set(r.n, r);
    const used = new Set(), out = [];
    for (const [n, r] of by) {
      let id = typeof r.id === 'string' && r.id && !/["'<>&`]/.test(r.id) ? r.id : ruleId(n), k = 2;
      while (used.has(id)) id = ruleId(n) + '_' + k++;
      used.add(id); out.push(r.id === id ? r : { ...r, id });
    }
    return out;
  }
  function normVal(d, v) {
    if (Array.isArray(d)) return Array.isArray(v) ? v.filter(x => x != null) : [];
    if (!isO(d)) return v == null ? d : v;
    if (!isO(v)) return structuredClone(d);
    const o = { ...v };
    for (const k of Object.keys(d)) if (d[k] !== null) o[k] = o[k] == null ? structuredClone(d[k]) : normVal(d[k], o[k]);
    return o;
  }
  function normalize(raw) {
    const s = {};
    for (const k of KEYS) s[k] = raw?.[k] == null ? structuredClone(DEFAULTS[k]) : normVal(DEFAULTS[k], raw[k]);
    for (const k of ['accounts', 'receivables', 'groups', 'streams', 'loans', 'supplements', 'goals', 'scenarios', 'contracts', 'subs', 'gwar', 'jars']) s[k] = s[k].filter(isO);
    s.retirement.accounts = s.retirement.accounts.filter(isO); s.oki.accounts = s.oki.accounts.filter(isO);
    s.todo.tasks = s.todo.tasks.filter(isO); s.lista.own = s.lista.own.filter(isO); s.lista.buy = s.lista.buy.filter(isO);
    for (const map of [s.tx, s.inc]) for (const m of Object.keys(map)) { if (!Array.isArray(map[m])) delete map[m]; else map[m] = map[m].filter(isO); }
    for (const m of Object.keys(s.todo.done)) { if (!Array.isArray(s.todo.done[m])) delete s.todo.done[m]; else s.todo.done[m] = s.todo.done[m].filter(x => typeof x === 'string'); }
    if (Array.isArray(s.todo.bk)) s.todo.bk = s.todo.bk.filter(isO); else if ('bk' in s.todo) delete s.todo.bk;
    if (Array.isArray(s.todo.mv)) s.todo.mv = s.todo.mv.filter(isO); else if ('mv' in s.todo) delete s.todo.mv;
    for (const k of Object.keys(s.banks)) if (!Array.isArray(s.banks[k])) delete s.banks[k];
    for (const k of Object.keys(s.kont)) { const K = s.kont[k]; if (!isO(K)) delete s.kont[k]; else { K.n = String(K.n || 'Bank'); K.o = Array.isArray(K.o) ? K.o.filter(isO) : []; K.pts = isO(K.pts) ? K.pts : {}; K.per = Array.isArray(K.per) ? K.per : []; } }
    for (const k of Object.keys(s.prod)) if (!k || !isO(s.prod[k]) || /^\d+(?: \d+)* (?:kg|g|ml|l|szt)$/i.test(k)) delete s.prod[k];
    if (Array.isArray(s.firm.ops)) { const seen = new Set(); s.firm.ops = s.firm.ops.filter(o => isO(o) && o.id != null && !seen.has(o.id) && seen.add(o.id)); }
    for (const k of Object.keys(s.firm.got)) if (!Array.isArray(s.firm.got[k])) delete s.firm.got[k];
    s.rules = normRules(s.rules);
    return s;
  }

  const dayCost = x => x.pen > 0 ? x.mg > 0 ? x.price * x.mg / (x.int > 0 ? x.int : 7) / (x.pen * 4) : 0 : x.pack > 0 ? x.price * x.dose / x.pack : 0;
  const suplMonth = s => sum(s.supplements.filter(x => !x.off), dayCost) * 30;
  const receivable = s => sum(s.receivables, x => x.amt);
  const accAmt = (s, a) => a.link === 'receivables' ? receivable(s) : +a.amt || 0;
  const cashNow = s => sum(s.accounts.filter(a => a.now), a => accAmt(s, a));
  // konto „Wypłata 12” lub „Wypłata grudzień 2026”: pieniądze za pracę w grudniu, które dopiero wpłyną; wpisujesz je już po ZUS i podatku
  // pz: miesiąc, za który wszystko już przyszło; konto ma wtedy 0 zł, ale dalej mówi, że podatki za ten miesiąc są odjęte
  const isPay = a => !a.link && !!a.now && /^wyp[łl]ata(\s|$)/i.test(a.name || ''), payAcc = a => isPay(a) && (+a.amt > 0 || !!a.pz);
  const PMON = [[/^stycz|^sty$/, 1], [/^lut/, 2], [/^marz|^marc|^mar$/, 3], [/^kwie|^kwi$/, 4], [/^maj/, 5], [/^czerw|^cze$/, 6], [/^lip/, 7], [/^sierp|^sie$/, 8], [/^wrzes|^wrz$/, 9], [/^pazdz|^paz$/, 10], [/^listop|^lis$/, 11], [/^grud|^gru$/, 12]];
  // gdy takich kont jest kilka, liczy się najnowszy miesiąc; puste konto działa tylko do następnego miesiąca
  const payMon = (s, start) => s.accounts.filter(payAcc).map(a => [payMonth(a, start), +a.amt > 0]).filter(([m, v]) => v || M.add(m, 1) >= start).map(q => q[0]).sort().at(-1) || '';
  function payMonth(a, start) {
    const raw = String(a.name || ''), f = raw.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let ym = raw.match(/\b(20\d\d)[-/._](0?[1-9]|1[0-2])\b/); if (ym) return `${ym[1]}-${String(ym[2]).padStart(2, '0')}`;
    ym = raw.match(/\b(0?[1-9]|1[0-2])[-/._](20\d\d)\b/); if (ym) return `${ym[2]}-${String(ym[1]).padStart(2, '0')}`;
    const ws = f.replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/), yr = ws.find(w => /^20\d\d$/.test(w));
    let n = 0; for (const w of ws) { const hit = PMON.find(([re]) => re.test(w)); if (hit) { n = hit[1]; break; } }
    if (!n) n = +(raw.match(/(?:^|\s)(0?[1-9]|1[0-2])(?=\s|$)/)?.[1] || 0);
    if (n && yr) return `${yr}-${String(n).padStart(2, '0')}`;
    if (n) for (const d of [0, -1, 1, -2, 2]) if (M.mon(M.add(start, d)) === n) return M.add(start, d);
    return M.add(start, -1); // sama „Wypłata”: pieniądze za miesiąc przed początkiem planu
  }
  const pending = s => sum(s.accounts.filter(a => payAcc(a) || a.link === 'receivables' && a.now), a => accAmt(s, a));
  const cashAll = s => sum(s.accounts, a => accAmt(s, a));

  // Wartość „schodkowa”: ostatnia kwota obowiązująca w miesiącu m, chyba że miesiąc ma własny wpis.
  function rule(x, m, first, linked) {
    if (x.ov && x.ov[m] != null) return +x.ov[m];
    if (first && m < first) return 0;
    if (x.to && m > x.to) return 0;
    if (x.months && x.months.length && !x.months.includes(M.mon(m))) return 0;
    let v = null;
    for (const st of x.steps || []) if (!st.from || st.from <= m) v = +st.amt || 0;
    if (v == null) return 0;
    return linked != null ? linked : v;
  }

  const pmt = (d, i, n) => n <= 0 ? d : i ? d * i / (1 - (1 + i) ** -n) : d / n;

  // Skarbonka: pieniądze leżą na kontach, ale są odłożone. flow liczy wpłaty i stan miesiąc po miesiącu.
  // x.jar przy kategorii: jej zakupy schodzą ze skarbonki od miesiąca x.jf
  const jarSpend = (s, j) => { const o = {}, C = {}; for (const x of s.streams || []) if (x.jar === j.id) C[x.id] = x.jf || '0'; for (const m in s.tx) for (const x of s.tx[m]) if (x.cat === 'jar:' + j.id || C[x.cat] && m >= C[x.cat]) o[m] = (o[m] || 0) + x.amt; return o; };
  // skarbonka na wkład własny: w miesiącu zakupu pieniądze z niej idą na wkład i koszty, a wpłaty się kończą
  const jarLoan = (s, j) => (s.loans || []).find(l => l.jar && l.jar === j.id && l.buy), jarGoal = (s, j) => jarLoan(s, j) ? 0 : +j.goal || 0;
  const loanPrice = l => +l.price || r2((+l.amount || 0) + (+l.down || 0)), loanCost = l => (+l.costs || 0) + (+l.rem || 0);
  // wkład to cała skarbonka bez kosztów i remontu, a kredyt to reszta ceny
  function loanEff(s, L) {
    const j = L.jar && L.buy && (s.jars || []).find(q => q.id === L.jar); if (!j) return L;
    const price = loanPrice(L), k = loanCost(L), jb = r2(jarFlow(s, j, L.buy).u[L.buy] || 0), down = Math.max(0, Math.min(price, r2(jb - k)));
    return { ...L, price, costs: k, jb, down, amount: r2(price - down), auto: 1 };
  }
  function jarFlow(s, j, to) {
    const out = jarSpend(s, j), log = {}; for (const q of j.log || []) { const m = q.d.slice(0, 7); log[m] = (log[m] || 0) + q.amt; }
    const ms = [...Object.keys(out), ...Object.keys(log), ...Object.keys(j.ov || {}), ...(j.steps || []).map(st => st.from || (+st.amt > 0 ? s.settings?.start : '')), jarLoan(s, j)?.buy].filter(Boolean).sort(), c = {}, u = {}, L = jarLoan(s, j), goal = jarGoal(s, j);
    let bal = +j.amt || 0;
    if (ms.length) for (let m = ms[0]; m <= to; m = M.add(m, 1)) {
      bal += log[m] || 0;
      const v = Math.max(0, rule(j, m)); c[m] = L && m > L.buy ? 0 : j.stop && goal > 0 ? Math.min(v, Math.max(0, goal - bal)) : v;
      bal += c[m] - (out[m] || 0); if (L && m === L.buy) { u[m] = Math.min(Math.max(0, bal), loanPrice(L) + loanCost(L)); bal -= u[m]; }
    }
    return { c, u, bal: r2(bal) };
  }
  // ile odjąć od kont przed miesiącem m: wpłaty i wydatki od m w górę rozlicza już plan
  const jarHeld = (s, m) => sum(s.jars, j => { const a = j.acc && s.accounts.find(q => q.id === j.acc); return a && !a.now ? 0 : jarFlow(s, j, M.add(m, -1)).bal + sum((j.log || []).filter(q => q.d.slice(0, 7) >= m), q => q.amt); });

  // ---------- wydatki co jakiś czas: kwota i „co ile” jako stała miesięczna część ----------
  const WPM = 365.25 / 84; // tygodni w miesiącu
  const perMonth = (cost, n, un) => { n = Math.round(+n); return +cost > 0 && n > 0 ? Math.ceil(fix(un === 'w' ? cost * WPM / n : cost / n)) : 0; };
  // dzień następnego razu; 31 stycznia i miesiąc później to koniec lutego
  function nextDate(d, n, un) {
    const [y, k, t] = d.split('-').map(Number); if (un === 'w') return new Date(Date.UTC(y, k - 1, t + 7 * n)).toISOString().slice(0, 10);
    const m = M.add(d.slice(0, 7), n), z = new Date(Date.UTC(M.year(m), M.mon(m), 0)).getUTCDate(); return `${m}-${String(Math.min(t, z)).padStart(2, '0')}`;
  }
  // z prawdziwych zakupów: średnia z pełnych miesięcy (do 12), zwykła kwota i co ile; miesięczna część zawsze wychodzi blisko średniej
  function rhythm(L, now) {
    const cur = now.slice(0, 7), X = L.filter(x => x.amt > 0 && x.d.slice(0, 7) >= M.add(cur, -12) && x.d.slice(0, 7) < cur); if (!X.length) return null;
    const first = X.reduce((a, x) => x.d < a ? x.d : a, '9').slice(0, 7), n = M.diff(first, cur), V = Array(n).fill(0), D = {}; for (const x of X) { V[M.diff(first, x.d.slice(0, 7))] += x.amt; D[x.d] = (D[x.d] || 0) + x.amt; }
    const avg = sum(V, v => v) / n, S = Object.values(D).sort((a, b) => a - b), k = S.length >> 1, typ = S.length % 2 ? S[k] : (S[k - 1] + S[k]) / 2, up = v => Math.ceil(fix(v / 10)) * 10, w = Math.round(typ / avg * WPM);
    const r = w >= 26 ? { cost: up(typ), ev: Math.round(typ / avg), un: 'm' } : w >= 5 ? { cost: up(typ), ev: w, un: 'w' } : { cost: up(avg), ev: 1, un: 'm' };
    return { ...r, avg: r2(avg), lo: r2(Math.min(...V)), hi: r2(Math.max(...V)), n, times: S.length, uneven: n >= 3 && S.length >= 3 && Math.sqrt(sum(V, v => (v - avg) ** 2) / n) > avg * .5 };
  }

  function schedule(L, sim, noOver) {
    const rows = [], n = +L.term || 0;
    let D = +L.amount || 0, rate = null, pay = 0;
    const ex = sim && !noOver ? +sim.over || 0 : 0;
    for (let k = 0; k < n && D > 0.005; k++) {
      const m = M.add(L.first, k);
      let r = 0;
      for (const st of L.rates || []) if (!st.from || st.from <= m) r = +st.amt || 0;
      r = Math.max(0, r + (sim ? +sim.rate || 0 : 0)) / 100;
      if (r !== rate || (L.mode === 'rata' && !noOver && k)) pay = pmt(D, r / 12, n - k);
      rate = r;
      const int = r2(D * r / 12);
      const cap = k === n - 1 ? D : Math.min(pay - int, D);
      const over = noOver ? 0 : Math.max(0, Math.min(rule(L.over || {}, m, L.first) + ex, D - cap));
      const left = Math.max(D - cap - over, 0);
      rows.push({ m, debt: D, int, cap, pay: int + cap, over, left });
      D = left;
    }
    return rows;
  }

  function loan(L, sim) {
    const rows = schedule(L, sim), base = schedule(L, sim, true);
    const last = rows.at(-1), by = {};
    rows.forEach(r => by[r.m] = r);
    return {
      L, rows, base, by, pay: rows[0]?.pay || 0, last: last?.m || '', sooner: base.length - rows.length,
      over: sum(rows, r => r.over), int: sum(rows, r => r.int), intBase: sum(base, r => r.int),
      saved: Math.max(0, sum(base, r => r.int) - sum(rows, r => r.int))
    };
  }

  function compute(s, sim) {
    const S = s.settings, loans = s.loans.map(L => loan(loanEff(s, L), sim)), supl = suplMonth(s);
    const cut = sim && sim.cut && sim.cutM ? s.contracts.map(c => c.id === sim.cut && (!c.to || c.to >= sim.cutM) ? { ...c, to: M.add(sim.cutM, -1) } : c) : s.contracts;
    const firm = F.make(s.firm, cut);
    const start = S.start || '2026-01', end = S.end && S.end >= start ? S.end : M.add(start, 12);
    const type = {}; s.groups.forEach(g => type[g.id] = g.type);
    const items = [];
    for (const x of s.streams) items.push({ id: x.id, name: x.name, grp: x.grp, type: type[x.grp] || 'out', x, edit: true });
    for (const l of loans) {
      const g = l.L.grp, t = 'out';
      items.push({ id: l.L.id + ':rata', name: 'Rata: ' + l.L.name, grp: g, type: t, loan: l, part: 'rata' });
      items.push({ id: l.L.id + ':over', name: 'Nadpłata: ' + l.L.name, grp: g, type: t, loan: l, part: 'over', x: l.L.over, edit: true });
      items.push({ id: l.L.id + ':buy', name: 'Wkład i koszty', grp: g, type: t, loan: l, part: 'buy' });
    }
    const jg = s.groups.find(g => g.type === 'out')?.id || '', held = r2(jarHeld(s, start));
    for (const j of s.jars) { const f = jarFlow(s, j, end); items.push({ id: 'jar:' + j.id, name: 'Skarbonka: ' + j.name, grp: jg, type: 'out', jar: j, flow: f.c, used: f.u, x: { name: j.name, steps: j.steps, link: 'jar', todo: false } }); }
    const n = Math.min(M.diff(start, end) + 1, 900), rows = [], base = S.base || start;
    const payM = s.streams.some(x => x.link === 'b2b') ? payMon(s, start) : '';
    let bal = down(cashNow(s) - held, S.round), ret = sum(s.retirement.accounts, a => a.amt), min = null;
    // stan kont wpisany w trakcie miesiąca ma już w sobie to, co do tego dnia wydane: z planu na ten miesiąc schodzi tylko reszta
    const at = String(S.accD || ''), gone = {}; let used = 0; if (at.slice(0, 7) === start) for (const x of s.tx[start] || []) if (x.d <= at && x.cat) gone[x.cat] = (gone[x.cat] || 0) + (+x.amt || 0);
    const limSum = {};
    // wpłaty z zamkniętych miesięcy nadal liczą się do rocznego limitu
    for (const hm in s.history) if (hm < start) for (const k in s.history[hm].lim || {}) { const q = M.year(hm) + k; limSum[q] = (limSum[q] || 0) + s.history[hm].lim[k]; }
    for (let i = 0; i < n; i++) {
      const m = M.add(start, i), v = {}, yrs = M.year(m) - M.year(base);
      const by = { in: 0, out: 0, ret: 0 }, grp = {};
      for (const it of items) {
        let a = 0;
        if (it.loan) {
          const L = it.loan.L, r = it.loan.by[m];
          a = it.part === 'rata' ? r?.pay || 0 : it.part === 'over' ? r?.over || 0
            : m === L.buy ? (+L.down || 0) + (L.auto ? +L.costs || 0 : loanCost(L)) - (items.find(q => q.jar && q.jar.id === L.jar)?.used[m] || 0) : 0;
        } else if (it.jar) a = it.flow[m] || 0;
        else {
          const x = it.x, own = x.ov && x.ov[m] != null;
          const first = x.loan ? s.loans.find(l => l.id === x.loan)?.first : null;
          a = rule(x, m, first, x.link === 'supl' ? supl : x.link === 'b2b' ? firm.cash(m, !!payM) : null);
          if (!own && yrs > 0 && x.link !== 'b2b') {
            const g = it.type === 'in' ? +S.raise : it.type === 'out' ? +S.infl : 0;
            if (g) a *= (1 + g / 100) ** yrs;
          }
          if (x.jar && m >= (x.jf || '0') && s.jars.some(j => j.id === x.jar)) a = 0;
          if (sim) {
            if (it.type === 'in') {
              a *= 1 + (+sim.inc || 0) / 100;
              if (sim.gapFrom && +sim.gapLen && m >= sim.gapFrom && m < M.add(sim.gapFrom, +sim.gapLen)) a = 0;
            } else if (it.type === 'out') a *= 1 + (+sim.exp || 0) / 100;
          }
          if (x.lim) { const k = M.year(m) + x.lim; limSum[k] = (limSum[k] || 0) + a; }
        }
        v[it.id] = a; by[it.type] += a; grp[it.grp] = (grp[it.grp] || 0) + a; if (!i && it.type !== 'in' && !it.jar && a > 0 && gone[it.id] > 0) used += Math.min(a, gone[it.id]);
      }
      const once = sim && sim.onceM === m ? +sim.once || 0 : 0;
      if (!i && used) bal = down(cashNow(s) - held + used, S.round);
      const interest = S.cashRate > 0 && bal > 0 ? bal * S.cashRate / 1200 : 0;
      const net = by.in + once + interest - by.out - by.ret;
      const plan = bal + (net < 0 ? up(net, S.round) : down(net, S.round));
      ret = ret * (1 + (+S.retRate || 0) / 1200) + by.ret;
      const act = s.actuals[m];
      const row = { m, v, grp, in: by.in, out: by.out, ret: by.ret, net, bal: plan, act: act ?? null, diff: act != null ? act - plan : null, retBal: ret, ...(!i && used ? { used } : {}) };
      rows.push(row);
      if (!min || plan < min.bal) min = row;
      bal = S.fromActual && act != null && !sim ? +act : plan;
    }
    const byM = {}; rows.forEach(r => byM[r.m] = r);
    return { base, firm, rows, byM, items, loans, supl, min, last: rows.at(-1), start, end: rows.at(-1).m, limSum, held, now: r2(cashNow(s) - held), nowEnd: r2(cashNow(s) - jarHeld(s, M.add(start, 1))), oki: r2(sum(s.oki.accounts, a => a.amt)), pend: r2(pending(s)), payM, all: r2(cashAll(s)), recv: r2(receivable(s)), ret: r2(sum(s.retirement.accounts, a => a.amt)) };
  }

  const IKZE_FIRM = { 2024: 14083.2, 2025: 15611.4, 2026: 16956, 2027: 18059.4 };
  function limit(s, y, k) {
    let v = null, ly = 0;
    for (const yy of Object.keys(s.retirement.limits).sort()) if (+yy <= y && s.retirement.limits[yy][k] != null) { v = +s.retirement.limits[yy][k]; ly = +yy; }
    if (v != null && k === 'ikze' && s.settings.ikzeFirm) return IKZE_FIRM[ly] && Math.abs(v - IKZE_FIRM[ly]) < .05 ? v : r2(v * 1.5);
    return v;
  }
  return { perMonth, nextDate, rhythm, jarFlow, jarLoan, jarGoal, loanEff, M, sum, normalize, normRules, diff, patch, KEYS, compute, limit, dayCost, suplMonth, accAmt, payAcc, isPay, payMonth, rule };
})();
if (typeof module !== 'undefined') module.exports = Engine;
