// Rozliczanie wypłaty z B2B (konto „Wypłata…”), spóźnione faktury i przygotowanie kolejnego miesiąca przy zamykaniu. Bez DOM-u.
const Pay = (() => {
  const E = typeof Engine !== 'undefined' ? Engine : require('./engine.js');
  const F = typeof Firm !== 'undefined' ? Firm : require('./firm.js');
  const R = typeof Receipts !== 'undefined' ? Receipts : require('./receipts.js');
  const U = typeof Ui !== 'undefined' ? Ui : require('./ui.js');
  const { M, sum } = E;

  function bind(ctx) {
    const S = () => ctx.s(), C = () => ctx.c();
    const nowIso = () => (ctx.iso ? ctx.iso() : U.iso());
    const nowMon = () => (ctx.today ? ctx.today() : nowIso().slice(0, 7));
    const mn = m => (ctx.mn ? ctx.mn(m) : U.mn(m));
    const num = t => (ctx.num ? ctx.num(t) : U.num(t));
    const hasB2b = () => (ctx.b2b ? ctx.b2b() : S().streams.some(x => x.link === 'b2b'));

    const payGot = (k, m) => S().firm.got?.[k.id + ':' + m];
    const payRev = (k, m) => C().firm.get(m).by[S().contracts.indexOf(k)] || 0;
    const payOps = (k, m) => F.regular(S().firm, S().contracts, k, m);
    const payNet = (k, m, v = payRev(k, m)) => { const q = C().firm.get(m); return q.rev > 0 ? Math.max(0, q.net * v / q.rev) : 0; };
    const payAccs = () => S().accounts.filter(a => E.payAcc(a) && +a.amt > .5).map(a => [a, E.payMonth(a, S().settings.start)]);

    function payIn() {
      const s = S(), done = new Set(Object.values(s.firm.got || {}).flat());
      return payAccs().flatMap(([a, m]) => s.contracts.map(k => ({ a, k, m, L: (payGot(k, m) || []).includes('man') ? [] : payOps(k, m).filter(o => o.d > U.lastOf(m) && !done.has(o.id)) })).filter(q => q.L.length));
    }

    const payLate = () => {
      const s = S(), iso = nowIso(), mon = nowMon();
      return [1, 2, 3, 4, 5].flatMap(i => {
        const m = M.add(mon, -i);
        return s.contracts.filter(k => F.payDay(k, m) && payRev(k, m) > 0 && !payGot(k, m) && !payOps(k, m).length).map(k => {
          const p = F.payDay(k, m);
          return { k, m, d: F.due(p.slice(0, 7), +p.slice(8)) };
        });
      }).filter(q => q.d < iso && U.dd(q.d, iso) <= 45);
    };

    function paidPlan(id, m) {
      const s = S(), k = s.contracts.find(q => q.id === id), a = payAccs().find(q => q[1] === m)?.[0]; if (!k || !a) return null;
      const L = payIn().find(q => q.k === k && q.m === m)?.L || [];
      const all = L.length ? payNet(k, m, sum(L, o => o.amt - o.vat)) : payNet(k, m);
      const last = !s.contracts.some(q => q !== k && payRev(q, m) > 0 && !payGot(q, m) && !payOps(q, m).some(o => o.d <= U.lastOf(m)));
      const def = last && Math.abs(a.amt - all) <= 15 ? +a.amt : Math.floor(all);
      const t = String((ctx.paid ? ctx.paid() : '') ?? ''), v = t.trim() ? Math.max(0, num(t) || 0) : def;
      return { k, a, L, last, def, v, rest: last ? 0 : Math.max(0, R.r2(a.amt - v)) };
    }

    const payRest = () => payAccs().filter(([, m]) => { const L = S().contracts.filter(k => payRev(k, m) > 0); return L.length && L.every(k => payGot(k, m)); });
    const planEnd = c => { const h = S().history[M.add(c.start, -1)]?.now, r = c.rows[0]; return h == null ? null : h + r.in - r.out - r.ret; };

    function payNext(c) {
      const s = S(), m = c.start, P = s.accounts.filter(E.isPay);
      if (!P.length || !hasB2b() || P.some(a => +a.amt > .5 && E.payMonth(a, m) === m)) return null;
      const def = Math.max(0, Math.floor(sum(s.contracts.filter(k => payRev(k, m) > 0 && !payGot(k, m) && !payOps(k, m).length), k => payNet(k, m)) / 10) * 10);
      const t = String((ctx.cpay ? ctx.cpay() : '') ?? '');
      return { name: 'Wypłata ' + mn(m).toLowerCase(), old: P.find(a => !(+a.amt > .5))?.id || '', def, v: t.trim() ? Math.max(0, num(t) || 0) : def };
    }

    return { payGot, payRev, payOps, payNet, payAccs, payIn, payLate, paidPlan, payRest, planEnd, payNext };
  }

  return { bind };
})();
if (typeof module !== 'undefined') module.exports = Pay;
