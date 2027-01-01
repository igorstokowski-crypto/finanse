{
const { M, sum } = Engine, FIN = window.FIN; // FIN: tylko w wersji samodzielnej (cloud.js)
const $ = id => document.getElementById(id);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// porównanie niezależne od kolejności kluczy, bo baza może ją zmienić
const canon = x => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
const clone = x => JSON.parse(JSON.stringify(x));

// ---------- liczby i daty ----------
const nf0 = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0, useGrouping: 'always' });
const nf2 = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
const nfi = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2, useGrouping: 'always' });
const n0 = x => nf0.format(Math.round(x) || 0), zl = x => n0(x) + ' zł', sg = x => (x > 0 ? '+' : '') + n0(x);
const MN = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const ML = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
const MS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const mn = m => m ? `${MN[M.mon(m) - 1]} ${M.year(m)}` : '—';
const ml = m => `${ML[M.mon(m) - 1]} ${M.year(m)}`;
const ms = m => `${MS[M.mon(m) - 1]} ${M.year(m)}`;
const D2 = x => String(x).padStart(2, '0');
const iso = (d = new Date()) => `${d.getFullYear()}-${D2(d.getMonth() + 1)}-${D2(d.getDate())}`;
const pd = t => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d); };
const dim = m => new Date(M.year(m), M.mon(m), 0).getDate();
const GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const dg = t => `${+t.slice(8)} ${GEN[+t.slice(5, 7) - 1]}`;
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : "";
const today = () => { const d = new Date(); return M.str(d.getFullYear() * 12 + d.getMonth()); };
const plur = (n, a, b, c) => n === 1 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
// „1 600,50”, ale też „72000+500-20” – proste działania w polu kwoty
function num(t) {
  t = String(t).replace(/zł|[\s\u00a0\u202f']/g, '').replace(/,/g, '.').replace(/[−–]/g, '-');
  if (!t) return null;
  if (!/^[-+]?\d*\.?\d+([-+*/]\d*\.?\d+)*$/.test(t)) return NaN;
  const r = Math.round(t.match(/[+-]?[^+-]+/g).reduce((s, p) => {
    const q = p.split(/([*/])/); let v = +q[0];
    for (let i = 1; i < q.length; i += 2) v = q[i] === '*' ? v * q[i + 1] : v / q[i + 1];
    return s + v;
  }, 0) * 10000) / 10000;
  return Number.isFinite(r) ? r : NaN;
}

// ---------- stan ----------
// nazwy z wagą z Kauflandu („Banany kg 0,910 KG”) poprawiam przy każdym odczycie
const normal = j => { const o = Engine.normalize(j); for (const m in o.tx) for (const x of o.tx[m]) if (Array.isArray(x.it)) x.it = x.it.filter(l => l && typeof l === 'object').map(Slownik.line); else delete x.it; return o; };
let S = Engine.normalize(null), C = null, ready = false, empty = false, db = null, dl = null, ai = null, aiImg = 0;
const R = Receipts, RF = {}; // RF: pliki czekające na odczyt
let past = [], next = [];
const ui = { year: null, mode: 'mies', range: '', dlg: null, fwd: false, sim: {}, loan: 0, open: null, simName: '', fold: {}, sop: {}, rc: [], rz: [], bk: null, st: null };
const pend = {}, busy = {}, fails = {};
// wydatki trzymamy w osobnym dokumencie na każdy miesiąc (tx_2026-12), resztę po jednym na sekcję
const flat = s => { const o = {}; for (const k of Engine.KEYS) if (k !== 'tx') o[k] = s[k]; for (const m in s.tx) o['tx_' + m] = s.tx[m]; return o; };
const unflat = raw => { const o = { tx: {} }; for (const k in raw) if (k.startsWith('tx_')) o.tx[k.slice(3)] = raw[k] || []; else o[k] = raw[k]; return normal(o); };

function status() {
  const p = Object.keys(pend).length || Object.values(busy).some(Boolean);
  return !ready ? '' : Object.keys(fails).length ? 'Nie zapisano – ponawiam' : FIN && FIN.off() ? 'Bez internetu, zapisane na urządzeniu' : p ? 'Zapisuję…' : 'Zapisane';
}
// base: wersja każdej sekcji, od której liczę własne niewysłane zmiany
// going: co właśnie wysyłam, last: ostatnia wersja, jaka przyszła
let base = {}, going = {}, last = null, lastN = 0, lastT = 0;
async function flush(k) {
  if (busy[k] || !pend[k] || !db) return;
  const was = base[k], v = flat(S)[k], n0 = lastN; busy[k] = true; delete pend[k]; going[k] = Engine.diff(was, v); base[k] = v;
  try { await db.doc('fin/' + k).set({ v: clone(v), b: was }); delete fails[k]; }
  catch (e) { base[k] = was; fails[k] = 1; pend[k] = 1; setTimeout(() => flush(k), 4000); }
  busy[k] = false; delete going[k]; if ((db.again || fails[k]) && lastN > n0) { clearTimeout(lastT); lastT = setTimeout(() => recv(last), 60); } top();
  if (pend[k] && !fails[k]) flush(k);
}
// chowana albo zamykana aplikacja: zapisz od razu, bez czekania na dalsze zmiany
const flushAll = () => Object.keys(pend).forEach(flush);
addEventListener('pagehide', flushAll); document.addEventListener('visibilitychange', () => { if (document.hidden) flushAll(); });
// co przyszło, łączę z tym, co jest w drodze i czego jeszcze nie wysłałem: żadna strona nie kasuje zmian drugiej
function recv(raw) {
  const first = !ready, mine = flat(S), got = flat(unflat(clone(raw))), fresh = {}; let news = false;
  if (first) base = { ...got };
  else for (const k in { ...got, ...base, ...mine }) {
    if (!(k in got) && k.startsWith('tx_')) got[k] = [];
    if (going[k]) got[k] = Engine.patch(got[k], going[k]);
    const d = Engine.diff(base[k], got[k]); if (d) { fresh[k] = d; news = true; }
    const my = pend[k] && Engine.diff(base[k], mine[k]); base[k] = got[k]; if (my) got[k] = Engine.patch(got[k], my);
  }
  if (!first && canon(got) === canon(mine)) return false;
  // „Cofnij” ma cofać tylko własne zmiany, więc wcześniejsze stany też dostają to, co przyszło
  if (news) { const up = z => { const f = flat(z); for (const k in fresh) f[k] = Engine.patch(f[k], fresh[k]); return unflat(clone(f)); }; past = past.slice(-20).map(up); next = next.slice(-20).map(up); }
  S = unflat(clone(got)); C = null; ready = true; empty = !S.settings.start; render(); return true;
}
function put(nextState) {
  for (const m in S.tx) nextState.tx[m] ??= [];
  nextState.rules = Engine.normRules(nextState.rules); // reguły ze stałym id łączą się między urządzeniami po jednej
  const a = flat(S), b = flat(nextState);
  for (const k in b) if (JSON.stringify(b[k]) !== JSON.stringify(a[k])) { pend[k] = 1; setTimeout(() => flush(k), 200); }
  S = nextState; C = null;
}
function edit(fn, msg) {
  if (!ready) return toast('Jeszcze wczytuję dane.');
  const n = clone(S); fn(n);
  if (JSON.stringify(n) === JSON.stringify(S)) return render();
  past.push(S); if (past.length > 100) past.shift(); next = [];
  put(n); render();
  if (msg) toast(msg, true);
}
// porządki samej aplikacji: bez wpisu na liście cofania, a wcześniejsze stany dostają to samo
function quiet(fn) { const on = z => { const c = clone(z); fn(c); return c; }; past = past.slice(-20).map(on); next = next.slice(-20).map(on); put(on(S)); render(); }
function undo(a, b) { if (!a.length) return; b.push(S); put(a.pop()); render(); }
const calc = () => C ||= Engine.compute(S);

// ścieżka „streams.#id.name”
function walk(o, path) {
  const p = path.split('.'); const last = p.pop();
  for (const k of p) { if (!o) return [null, last]; o = k[0] === '#' ? (Array.isArray(o) ? o.find(x => x.id === k.slice(1)) : null) : (o[k] ??= {}); }
  return [o || null, last];
}
const get = path => path.split('.').reduce((o, k) => k[0] === '#' ? o?.find?.(x => x.id === k.slice(1)) : o?.[k], S); // tylko czyta, niczego nie dopisuje

// ---------- pola ----------
const at = o => Object.entries(o).map(([k, v]) => v == null || v === false ? '' : ` ${k}="${esc(v === true ? '' : v)}"`).join('');
const inp = (b, o = {}) => `<input class="n" inputmode="decimal" autocomplete="off" id="i-${esc(b)}" data-b="${esc(b)}" data-t="${o.t || 'num'}" value="${o.v !== undefined ? esc(o.v) : get(b) == null ? '' : nfi.format(get(b))}"${at({ 'aria-label': o.l, placeholder: o.ph, disabled: o.dis })}>`;
const txt = (b, l) => `<input id="i-${esc(b)}" data-b="${esc(b)}" data-t="text" autocomplete="off" value="${esc(get(b))}" aria-label="${esc(l || 'Nazwa')}">`;
const sw = (b, l, on = get(b)) => `<input type="checkbox" id="i-${esc(b)}" data-b="${esc(b)}" data-t="bool"${on ? ' checked' : ''} aria-label="${esc(l)}">`;
const opt = (v, t, c) => `<option value="${esc(v)}"${String(v) === String(c) ? ' selected' : ''}>${esc(t)}</option>`;
const sel = (b, os, l, c = get(b)) => `<select id="i-${esc(b)}" data-b="${esc(b)}" data-t="text" data-v="${esc(c ?? '')}" aria-label="${esc(l)}">${os.map(([v, t]) => opt(v, t, c ?? '')).join('')}</select>`;
function mf(b, l, none, cur = get(b) || '') {
  const y0 = Math.min(M.year(S.settings.start || today()), cur ? M.year(cur) : 9999) - 2, y1 = Math.max(M.year(S.settings.end || today()) + 5, cur ? M.year(cur) : 0);
  const y = cur ? M.year(cur) : '', m = cur ? M.mon(cur) : '';
  return `<span class="mf" data-m="${esc(b)}"><select id="m-${esc(b)}" data-v="${m}" aria-label="${esc(l)}, miesiąc">${none || !cur ? opt('', none || 'miesiąc', m) : ''}${MN.map((t, i) => opt(i + 1, t, m)).join('')}</select><select id="y-${esc(b)}" data-v="${y}" aria-label="${esc(l)}, rok">${none || !cur ? opt('', '—', y) : ''}${Array.from({ length: y1 - y0 + 1 }, (_, i) => opt(y0 + i, y0 + i, y)).join('')}</select></span>`;
}
const F = (l, x) => `<div class="f"><span>${l}</span>${x}</div>`;
// rzadko zmieniane rzeczy: nagłówek ze skrótem, a pola dopiero po rozwinięciu
const fold = (k, t, note, body) => { const op = !!ui.fold[k]; return `<section class="panel fold"><button type="button" class="fh" data-a="fold" data-v="${k}" aria-expanded="${op}"><span><b>${t}</b>${note ? `<small>${note}</small>` : ''}</span><i aria-hidden="true">${op ? '▴' : '▾'}</i></button>${op ? `<div class="fb">${body()}</div>` : ''}</section>`; };
const pf = (l, v, n, bad) => `<div><span>${l}</span><b class="nw${bad ? ' bad' : ''}">${v}</b>${n ? `<small>${n}</small>` : ''}</div>`;
const vhero = (l, v, note, figs = [], bad) => `<section class="hero panel"><div class="hmain"><h1><span class="mut">${l}</span><span class="big${bad ? ' bad' : ''}">${v}</span></h1>${note ? `<span class="mut">${note}</span>` : ''}</div>${figs.length ? `<div class="pfig pf${figs.length}">${figs.join('')}</div>` : ''}</section>`;
const act = (a, t, o = {}, c = '') => `<button type="button" class="${c}" data-a="${a}"${at(o)}>${t}</button>`;
const X = (path, l) => act('del', '✕', { 'data-p': path, 'aria-label': 'Usuń ' + l, title: 'Usuń' }, 'gh ic rm');
const UP = (path, i) => act('up', '↑', { 'data-p': path, 'aria-label': 'Przesuń wyżej', title: 'Przesuń wyżej', disabled: !i }, 'gh ic up');
const seg = (a, os, cur) => `<div class="seg" role="group">${os.map(([v, t]) => `<button type="button" data-a="${a}" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${esc(t)}</button>`).join('')}</div>`;
const fig = (l, v, s, bad) => `<div><span>${l}</span><b class="nw${bad ? ' bad' : ''}">${v}</b><span>${s || ''}</span></div>`;
const bar = (l, v, w, c, a) => `<${a ? `button type="button" ${a}` : 'div'}><span>${l}</span><span class="nw">${v}</span><i style="--w:${Math.max(0, Math.min(100, w)).toFixed(1)}%;--c:${c || 'var(--c1)'}"></i></${a ? 'button' : 'div'}>`;

// ---------- wykresy ----------
let charts = {};
const chart = (id, o) => { charts[id] = o; return `<div class="chart" id="ch-${id}" data-skip tabindex="0" role="img" aria-label="${esc(o.label)}"${o.h ? ` style="--h:${o.h}px"` : ''}></div>`; };
function ticks(a, b) {
  const s0 = (b - a) / 4 || 1, p = 10 ** Math.floor(Math.log10(s0)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= s0);
  const r = []; for (let v = Math.floor(a / s) * s; v < b + s; v += s) r.push(v); return r;
}
const short = v => Math.abs(v) >= 1e6 ? nfi.format(v / 1e6) + ' mln' : Math.abs(v) >= 1000 ? nfi.format(v / 1000) + ' tys.' : nfi.format(v);
// wygładzona krzywa monotoniczna: nie wystrzeliwuje ponad prawdziwe kwoty w punktach
function curve(pts) {
  const m = pts.length; if (!m) return '';
  if (m === 1) return `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  if (m === 2) return `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}L${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`;
  const d = [], t = new Array(m);
  for (let i = 0; i < m - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / ((pts[i + 1][0] - pts[i][0]) || 1));
  t[0] = d[0]; t[m - 1] = d[m - 2];
  for (let i = 1; i < m - 1; i++) t[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < m - 1; i++) if (d[i]) { const a = t[i] / d[i], b = t[i + 1] / d[i], h = Math.hypot(a, b); if (h > 3) { t[i] = 3 / h * a * d[i]; t[i + 1] = 3 / h * b * d[i]; } }
  let s = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < m - 1; i++) { const dx = (pts[i + 1][0] - pts[i][0]) / 3; s += `C${(pts[i][0] + dx).toFixed(1)} ${(pts[i][1] + t[i] * dx).toFixed(1)},${(pts[i + 1][0] - dx).toFixed(1)} ${(pts[i + 1][1] - t[i + 1] * dx).toFixed(1)},${pts[i + 1][0].toFixed(1)} ${pts[i + 1][1].toFixed(1)}`; }
  return s;
}
function draw(id) {
  const el = $('ch-' + id), o = charts[id]; if (!el || !o) return;
  const W = el.clientWidth, H = el.clientHeight, L = 66, R = 14, T = 26, B = 28, n = o.xs.length; if (!W || !n) return;
  const all = o.series.flatMap(s => s.v).filter(v => v != null), tk = ticks(Math.min(0, ...all), Math.max(1, ...all));
  const lo = tk[0], hi = tk.at(-1), x = i => L + (n > 1 ? i / (n - 1) : .5) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B), y0 = Math.min(H - B, Math.max(T, y(0))).toFixed(1);
  let defs = '', g = tk.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="${v ? 1 : 1.5}"${v ? ' stroke-dasharray="3 4"' : ''}/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`).join('');
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L) / 74))));
  if (n > 30) {
    const jan = o.xs.map((m, i) => M.mon(m) === 1 ? i : -1).filter(i => i >= 0), e = Math.ceil(jan.length / Math.max(2, Math.floor((W - L) / 60)));
    jan.forEach((i, k) => { if (k % e === 0 && x(i) < W - 26) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${M.year(o.xs[i])}</text>`; });
  } else o.xs.forEach((m, i) => { if (i % every === 0 && x(i) < W - 18) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${MS[M.mon(m) - 1]} ${String(M.year(m)).slice(2)}</text>`; });
  o.series.forEach((s, si) => {
    if (s.dots) { s.v.forEach((v, i) => { if (v != null) g += `<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="${s.c}" stroke="var(--panel)" stroke-width="2"/>`; }); return; }
    if (s.area) defs += `<linearGradient id="cg-${id}-${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${s.c}" stop-opacity=".28"/><stop offset="100%" stop-color="${s.c}" stop-opacity="0"/></linearGradient>`;
    const runs = []; let cur = [];
    s.v.forEach((v, i) => { if (v == null) { if (cur.length) { runs.push(cur); cur = []; } } else cur.push([x(i), y(v)]); });
    if (cur.length) runs.push(cur);
    for (const pts of runs) {
      const p = curve(pts);
      if (s.area && pts.length > 1) g += `<path d="${p}L${pts.at(-1)[0].toFixed(1)} ${y0}L${pts[0][0].toFixed(1)} ${y0}Z" fill="url(#cg-${id}-${si})"/>`;
      g += `<path d="${p}" fill="none" stroke="${s.c}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="5 5"' : ''}/>`;
    }
  });
  for (const k of o.marks || []) {
    const px = x(k.i), py = y(k.v), end = px > W - 150, w = k.below;
    g += `<circle cx="${px}" cy="${py}" r="5" fill="${k.c || 'var(--acc)'}" stroke="var(--panel)" stroke-width="2.2"/><text class="k" x="${px + (end ? -8 : px < L + 70 ? 4 : 0)}" y="${w ? Math.min(py + 22, H - B - 5) : Math.max(py - 11, 13)}" text-anchor="${end ? 'end' : px < L + 70 ? 'start' : 'middle'}" paint-order="stroke" stroke="var(--panel)" stroke-width="4">${esc(k.t)}</text>`;
  }
  el.innerHTML = `<svg>${defs ? `<defs>${defs}</defs>` : ''}${g}<line class="cx" y1="${T}" y2="${H - B}" stroke="var(--mut)" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/><g class="hd"></g></svg>`;
  const cx = el.querySelector('.cx'), hd = el.querySelector('.hd'), tip = $('tip');
  const show = i => {
    i = Math.max(0, Math.min(n - 1, i)); el._i = i;
    cx.setAttribute('x1', x(i)); cx.setAttribute('x2', x(i)); cx.setAttribute('visibility', 'visible');
    hd.innerHTML = o.series.map(s => s.v[i] == null ? '' : `<circle class="hdot" cx="${x(i)}" cy="${y(s.v[i])}" r="5.5" fill="${s.c}" stroke="var(--panel)" stroke-width="2.5"/>`).join('');
    tip.textContent = ''; const sm = document.createElement('small'); sm.textContent = cap(mn(o.xs[i])); tip.append(sm);
    for (const s of o.series) if (s.v[i] != null) { const b = document.createElement('b'); b.textContent = zl(s.v[i]); tip.append(b, s.name); }
    tip.hidden = false; const r = el.getBoundingClientRect(), tw = tip.offsetWidth, px = r.left + x(i);
    tip.style.left = Math.max(8, px + 14 + tw > innerWidth - 8 ? px - tw - 14 : px + 14) + 'px'; tip.style.top = Math.max(8, r.top + 20) + 'px';
  };
  const hide = () => { cx.setAttribute('visibility', 'hidden'); hd.innerHTML = ''; tip.hidden = true; };
  el.onpointermove = el.onpointerdown = e => show(Math.round((e.clientX - el.getBoundingClientRect().left - L) / (W - L - R) * (n - 1)));
  el.onpointerleave = el.onblur = hide;
  el.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show((el._i ?? 0) + d); } };
  el.onclick = o.click ? () => el._i != null && o.click(o.xs[el._i]) : null;
}

// ---------- widoki ----------
const VIEWS = { start: 'Start', wydatki: 'Wydatki', zakupy: 'Zakupy', rozliczenia: 'Rozliczenia', podsumowanie: 'Podsumowanie', plan: 'Plan', budzet: 'Budżet', oplaty: 'Opłaty', skarbonki: 'Skarbonki', firma: 'Firma', majatek: 'Majątek', kredyt: 'Mieszkanie', emerytura: 'Emerytura', oki: 'OKI', suplementy: 'Suplementy', symulacja: 'Co jeśli', zapytaj: 'Zapytaj', ustawienia: 'Ustawienia', wiecej: 'Więcej' };
const view = () => { const h = location.hash.slice(1); return VIEWS[h] ? h : VIEWS[S.settings.home] ? S.settings.home : 'start'; };
// cztery główne ekrany; pokrewne widoki są zakładkami wewnątrz
const NAV = { start: ['Start', ['start']], wydatki: ['Wydatki', ['wydatki', 'zakupy', 'rozliczenia', 'podsumowanie']], plan: ['Plan', ['plan', 'budzet', 'oplaty', 'symulacja']], majatek: ['Majątek', ['majatek', 'skarbonki', 'kredyt', 'emerytura', 'oki']], wiecej: ['Więcej', ['zapytaj', 'firma', 'suplementy', 'ustawienia']] };
// widoki bez własnej zakładki: wchodzisz do nich z ekranu nadrzędnego
const PAR = { symulacja: 'plan', oki: 'emerytura' };
const SUBN = { wydatki: 'Wpisy', plan: 'Miesiące', majatek: 'Konta' }, navOf = v => Object.keys(NAV).find(k => k === v || NAV[k][1].includes(v)) || 'start', shown = v => k => (k !== 'zapytaj' || !!FIN) && (k === v || !S.settings.hide.includes(k));
const ICO = { start: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', wydatki: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', plan: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', majatek: 'M4 7h15v12H4zM4 7l11-3v3M15 13h4', wiecej: 'M5 12h.01M12 12h.01M19 12h.01', firma: 'M4 8h16v11H4zM9 8V5h6v3', suplementy: 'M8 4h8v4H8zM7 8h10v12H7zM7 13h10', ustawienia: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4' };
Object.assign(ICO, { mail: 'M3 6h18v12H3zM3 7l9 7 9-7', zapytaj: 'M4 5h16v11H11l-5 4v-4H4zM8 10h.01M12 10h.01M16 10h.01', plus: 'M12 5v14M5 12h14', cam: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10.5a3 3 0 1 0 .01 0', up: 'M12 16V4M7 9l5-5 5 5M5 20h14', pig: 'M5 12a6 5 0 0 1 12-1l3 1v3l-3 1-1 3h-3v-2h-3v2H7l-1-4a5 5 0 0 1-1-3z' });
const DARK = matchMedia('(prefers-color-scheme: dark)'); DARK.addEventListener('change', () => ready && render());
const SKINS = [["auto", "Automatyczny", "linear-gradient(135deg,#ffffff 50%,#131824 50%)", "#2563eb", "#f2f5f9"], ["jasny", "Jasny", "#ffffff", "#2563eb", "#f2f5f9"], ["noc", "Ciemny", "#131824", "#6ea8ff", "#0b0e15"], ["granat", "Granat", "#16223b", "#ffb38a", "#0e1628"], ["morski", "Morski", "#132f38", "#67e8f9", "#0c2027"], ["sage", "Szmaragd", "#172923", "#6ee7b7", "#0f1c18"], ["sliwka", "Śliwka", "#221b36", "#ffd76e", "#161124"], ["blekit", "Chłodny błękit", "#f8faff", "#1d4ed8", "#e4ebf5"], ["piasek", "Ciepły piasek", "#fcfaf6", "#1f6147", "#efe9df"], ["slate", "Grafit", "#1c222f", "#93bbfd", "#131720"], ["kawa", "Kawa", "#27201c", "#f6c992", "#1b1613"], ["szary", "Stalowy", "#22262e", "#7dd3fc", "#181b20"]], LIGHT = ['jasny', 'blekit', 'piasek'], skinMode = () => SKINS.some(q => q[0] === S.settings.skin) ? S.settings.skin : 'auto', skinOf = () => { const m = skinMode(); return m === 'auto' ? (DARK.matches ? 'noc' : 'jasny') : m; };
const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[k]}"/></svg>`;
function subnav(v) {
  const g = navOf(v), L = g === 'wiecej' ? [] : NAV[g][1].filter(k => !PAR[k]).filter(shown(PAR[v] || v)); if (L.length < 2) return '';
  return `<nav class="sub" aria-label="${NAV[g][0]}">${L.map(k => `<a href="#${k}"${k === (PAR[v] || v) ? ' aria-current="page"' : ''}>${SUBN[k] || VIEWS[k]}</a>`).join('')}</nav>`;
}
const RANGES = [['24', '2 lata'], ['60', '5 lat'], ['120', '10 lat'], ['all', 'Całość']];
const cut = a => { const r = ui.range || '60'; return r === 'all' ? a : a.slice(0, +r + 1); };
const TILES = {
  jars: ['W skarbonkach', c => [zl(jarSum()), S.jars.length ? `${S.jars.length} ${plur(S.jars.length, 'skarbonka', 'skarbonki', 'skarbonek')}` : 'jeszcze żadnej']],
  all: ['Ile mam gotówki', c => [zl(c.all), 'wszystkie konta']],
  recv: ['Do odebrania', c => [zl(c.recv), 'zwroty i zmienna wartość']],
  min: ['Najniższe saldo', c => [zl(c.min.bal), mn(c.min.m), c.min.bal < 0]],
  year: ['Saldo na koniec wybranego roku', c => { const y = +S.settings.tileYear || 2030, r = c.byM[y + '-12']; return [r ? zl(r.bal) : '—', 'grudzień ' + y]; }],
  end: ['Saldo na koniec planu', c => [zl(c.last.bal), mn(c.end)]],
  net: ['Zostaje średnio', c => [zl(sum(c.rows.slice(0, 12), r => r.net) / Math.min(12, c.rows.length)), 'na miesiąc, najbliższe 12']],
  pay: ['Rata kredytu', c => [zl(sum(c.loans, l => l.pay)), c.loans[0] ? 'od: ' + mn(c.loans[0].L.first) : 'brak kredytu']],
  lastpay: ['Ostatnia rata', c => { const q = c.loans.filter(l => l.last).sort((a, b) => a.last < b.last ? -1 : 1).at(-1); return [q ? ms(q.last) : '—', q ? `${q.sooner} mies. szybciej` : '']; }],
  saved: ['Oszczędzasz na odsetkach', c => [zl(sum(c.loans, l => l.saved)), 'dzięki nadpłatom ' + zl(sum(c.loans, l => l.over))]],
  ikze: ['IKZE – zostało w tym roku', c => lim(c, 'ikze')],
  ike: ['IKE – zostało w tym roku', c => lim(c, 'ike')],
  dep: ['Zysk z lokat i kont', () => { const q = dep12(); return [zl(q.i), 'po podatku, ostatnie 12 mies.']; }],
  ret: ['Emerytalne razem', c => [zl(c.ret), S.retirement.accounts.map(a => a.name).join(' + ')]]
};
const lim = (c, k) => { const y = M.year(c.start), L = Engine.limit(S, y, k), w = c.limSum[y + k] || 0; return [L == null ? '—' : zl(L - w), `wpłacone w planie ${y}: ${n0(w)}`, L != null && w > L]; };
const PANELS = { saldo: 'Ile możesz wydać i wolne pieniądze', miesiac: 'Do zrobienia i ostatnie wydatki', skarb: 'Skarbonki', liczby: 'Liczby', dalej: 'Najbliższe miesiące i cele' };
const panels = () => (S.settings.panels || ['saldo', 'miesiac', 'skarb']).filter(k => PANELS[k]);
const tiles = () => S.settings.tiles || Object.keys(TILES).filter(k => k !== 'net' && (k !== 'jars' || S.jars.length));

// ---------- AI ----------
const keep = k => ui.keep?.[k] || '', drop = k => { if (ui.keep) ui.keep[k] = ''; const e = document.querySelector(`[data-keep="${k}"]`); if (e) e.value = ''; };
const area = (k, ph, l, go, rows = 2) => `<textarea id="k-${k}" data-keep="${k}"${go ? ` data-go="${go}"` : ''} rows="${rows}" placeholder="${esc(ph)}" aria-label="${esc(l)}">${esc(keep(k))}</textarea>`;
const pick = (k, t, acc = 'image/*,.pdf,application/pdf') => `<label class="btn">${t}<input type="file" data-aif="${k}" id="aif-${k}" accept="${acc}"></label>`;
// polskie imiona: przelewy do osób nie idą do AI z nazwiskiem
const NAMES = new Set('adam adrian agata agnieszka aleksander aleksandra alicja andrzej aneta anna antoni artur barbara bartek bartlomiej bartosz beata bogdan bozena cezary damian daniel daria dariusz dawid dominik dominika dorota edyta elzbieta emilia ewa ewelina filip franciszek gabriela grzegorz hanna henryk hubert igor ilona irena iwona izabela jacek jakub jan janusz jaroslaw jerzy joanna jolanta jozef julia justyna kamil kamila karol karolina katarzyna kinga klaudia konrad krystian krystyna krzysztof lena leszek lukasz maciej magdalena maja malgorzata marcin marek maria mariusz marta martyna mateusz michal mikolaj milena miroslaw monika natalia nikodem norbert ola oliwia oskar asia basia gosia kasia ania zosia hania magda aga iza kama ala jola renia tomek maciek krzysiek piotrek wojtek kuba bartus adas jurek staszek radek darek slawek mietek zbyszek jarek wiesiek lidia malwina nina kornelia sabina marzena bogumila grazyna halina dagmara ireneusz marian zygmunt ryszard tymoteusz tymon leon hugo aleks olaf eryk ernest dorian oliwier patrycja patryk paulina pawel piotr przemyslaw radoslaw rafal renata robert roman ryszard sandra sebastian slawomir stanislaw stefan sylwia szymon tadeusz teresa tomasz urszula weronika wiktor wiktoria wojciech zbigniew zofia zuzanna'.split(' '));
const anon = t => { const w = Ai.fold(t).split(' '); return w.length > 1 && w.length < 5 && w.some(x => NAMES.has(x)) ? 'osoba prywatna' : t; };
async function aiDo(prompt, o) { if (!ai) throw { code: 'noai' }; return ai.json(prompt, o || {}); }
const aiErr = e => RCERR[e?.code] || 'AI nie poradziło sobie z tym. Spróbuj inaczej.';
async function aiFile(f, max = 3) { const hd = await f.slice(0, 5).text(); if (hd.startsWith('%PDF')) { const p = await R.pdf(f, max); return p.text ? { text: p.text } : { images: p.images }; } return { images: await R.image(f, max) }; }
function askCtx() {
  const L = allTx(), now = today(), c = calc(), sh = {}; L.forEach(x => { if (x.shop) { const k = anon(x.shop); sh[k] = (sh[k] || 0) + 1; } });
  const ms = [...new Set([...Object.keys(S.tx).filter(m => txs(m).length && m <= now).sort().slice(-5), now])], money = m => { const g = {}; txs(m).forEach(x => { const k = catName(txCat(x)); g[k] = R.r2((g[k] || 0) + x.amt); }); const r = planRow(m), i = income(m); return { miesiac: m, ...(m === now ? { trwa: true } : {}), wydane: R.r2(sum(txs(m), x => x.amt)), kategorie: g, przychod: Math.round(i[0]), skad_przychod: i[1], plan: Object.fromEntries(c.items.filter(q => q.type === 'out' && r.v[q.id]).map(q => [q.name, Math.round(r.v[q.id])])) }; };
  const b = S.firm.ops.some(o => o.t === 'inv') ? bookNow() : null, nx = M.add(now, 1);
  const base = { wolne_pieniadze: Math.round(c.now), miesiace: ms.map(money), skarbonki: S.jars.map(j => ({ nazwa: j.name, jest: Math.round(jarBal(j)), cel: jarG(j) || null })), saldo_w_planie: c.rows.slice(0, 13).filter((_, i) => i % 3 === 0).map(q => [q.m, Math.round(q.bal)]),
    ...(b ? { podatki_do_odlozenia: b.left, faktury: b.months.slice(-6).map(q => ({ miesiac: q.m, netto: q.net, vat: q.vat })) } : {}), ...(S.contracts.length ? { firma_za_miesiac: [now, nx].map(m => { const x = c.firm.get(m); return { miesiac: m, faktury_netto: Math.round(x.rev), zus: Math.round(x.zus), podatek: Math.round(x.tax), na_reke: Math.round(x.net), godziny: S.contracts.filter(k => k.mode === 'godz').map(k => Firm.qty(k, m)) }; }) } : {}),
    limity: Object.fromEntries(['ikze', 'ike'].map(k => { const l = Engine.limit(S, M.year(now), k); return [k, l == null ? null : Math.round(l - (c.limSum[M.year(now) + k] || 0))]; })) };
  return { today: iso(), from: L.map(x => x.d).sort()[0] || iso(), cats: [...rcCats().map(q => q.name), 'Poza planem'], shops: Object.entries(sh).sort((a, b) => b[1] - a[1]).slice(0, 40).map(q => q[0]), kinds: R.KINDS, base, before: (ui.chat || []).filter(q => q.a).slice(-2).map(q => `Pytanie: ${q.q}\nOdpowiedź: ${q.a}`).join('\n') };
}
// ostatnie pytanie na górę ekranu, odpowiedź pod nim
const chatEnd = () => { if (view() === 'zapytaj') requestAnimationFrame(() => [...document.querySelectorAll('.chat .me')].at(-1)?.scrollIntoView({ block: 'start' })); };
const ASKS = ['Podsumuj ten miesiąc', 'Na czym najłatwiej zaoszczędzić?', 'Co kupuję najczęściej?', 'Ile wydaję na słodycze i przekąski?', 'Ile zostanie mi z firmy w tym miesiącu?'];
const zlFmt = t => t.replace(/\d+(?:[.,]\d{1,2})?(?= ?(?:zł|PLN))/g, (n, i) => /[\d\s.,]/.test(t[i - 1] || '') && /\d[\s.,]$/.test(t.slice(Math.max(0, i - 2), i)) ? n : (v => Number.isInteger(v) && !/[.,]/.test(n) ? n0(v) : nf2.format(v))(+n.replace(',', '.')));
const askLab = (q, g) => `${q.co === 'produkty' ? 'Produkty' : 'Wydatki'}${[...q.szukaj, ...q.sklep, ...q.kategoria, ...q.rodzaj].length ? ': ' + [...q.szukaj, ...q.sklep, ...q.kategoria, ...q.rodzaj].join(', ') : ''}${q.od ? `, od ${dg(q.od)} ${q.od.slice(0, 4)}` : ''}${q.do ? ` do ${dg(q.do)} ${q.do.slice(0, 4)}` : ''}`;

const V = {
  zakupy() {
    const on = ZK[ui.zk] || ui.zk === 'koszyk' ? ui.zk : ZKO[ui.zk] || 'paragony', L = on === 'paragony' && !ui.zp ? receipts() : [];
    return `<h1>${L.length ? `Zakupy: ${L.length} ${plur(L.length, 'paragon', 'paragony', 'paragonów')}` : 'Zakupy'}</h1>${zkTabs(on)}${ZV[on]()}`;
  },
  zapytaj() {
    const L = ui.chat || [], bub = (h, c = 'ai') => `<div class="m ${c}">${h}</div>`, go = ai && S.settings.aiMoney;
    const ans = q => q.err ? `<p class="bad" role="status">${esc(q.err)}</p><div>${act('ask', 'Spróbuj ponownie', { 'data-q': q.q, disabled: !!ui.asking })}</div>` : !q.a ? '<p class="dotz" role="status"><span class="vh">Sprawdzam…</span><i></i><i></i><i></i></p>' : `<p${q.a.length < 90 ? ' class="big"' : ''} role="status">${esc(zlFmt(q.a))}</p>${q.p.length ? `<ul>${q.p.map(x => `<li>${esc(zlFmt(x))}</li>`).join('')}</ul>` : ''}${q.odd?.length ? `<p class="mut">Tych liczb nie ma wprost w Twoich danych, model policzył je sam: ${q.odd.map(esc).join(', ')}.</p>` : ''}
      ${q.res.length ? `<details><summary>Z czego to policzyłem</summary>${q.res.map(z => `<div class="row sp"><span>${esc(askLab(z.q))}</span><b class="nw">${nf2.format(z.r.sum)} zł</b></div>${z.r.groups.length ? `<div class="bars">${z.r.groups.map(([n, s]) => bar(esc(/^\d{4}-\d\d$/.test(n) ? mn(n) : n), nf2.format(s), s / Math.max(...z.r.groups.map(x => x[1]), 1) * 100)).join('')}</div>` : ''}`).join('')}</details>` : ''}`;
    const hello = !ai ? bub(`<p>Cześć! Odpowiem na pytania o Twoje wydatki, zakupy, plan i firmę. Potrzebuję do tego darmowego klucza Gemini.</p><div>${act('aiset', 'Dodaj klucz', {}, 'pri')}</div>`)
      : !go ? bub(`<p>Zanim zaczniemy: żeby odpowiedzieć, wyślę do Gemini sumy z Twoich miesięcy, kategorie, sklepy, produkty, budżet, wolne pieniądze i kwoty z firmy.</p><p>Bez numerów kont. Nazwiska z przelewów zamieniam na „osoba prywatna”.</p><div>${act('aimoney', 'Zgadzam się', {}, 'pri')}</div>`)
      : bub('<p>Cześć! O co chcesz zapytać? Możesz pisać zwyczajnie, np. „ile poszło na kawę od października?”.</p>') + (L.length ? '' : `<div class="sug">${ASKS.map(q => act('ask', esc(q), { 'data-q': q })).join('')}</div>`);
    return `<section class="chat"><div class="chh"><h1>Zapytaj</h1>${L.length ? act('ask0', 'Nowa rozmowa', { disabled: !!ui.asking }, 'gh') : ''}</div><div class="msgs">${hello}${go ? L.map(q => bub(esc(q.q), 'me') + bub(ans(q))).join('') : ''}</div>
      ${go ? `<div class="comp">${area('ask', 'Napisz pytanie', 'Pytanie', 'ask', 1)}${act('ask', '↑', { 'aria-label': 'Wyślij', disabled: !!ui.asking }, 'pri ic')}</div>` : ''}</section>`;
  },
  start(c) {
    const h = Object.entries(S.history).filter(([m]) => m < c.start).sort(), xs = [...h.map(x => x[0]), ...cut(c.rows).map(r => r.m)];
    const plan = [...h.map(x => +x[1].now), ...cut(c.rows).map(r => r.bal)], real = xs.map(m => m < c.start ? null : c.byM[m]?.act ?? null);
    const vis = cut(c.rows), mi = vis.reduce((a, r) => r.bal < a.bal ? r : a), e = vis.at(-1), marks = [];
    if (mi !== e) marks.push({ i: xs.indexOf(mi.m), v: mi.bal, t: zl(mi.bal), below: true, c: mi.bal < 0 ? 'var(--bad)' : null });
    marks.push({ i: xs.length - 1, v: e.bal, t: zl(e.bal) });
    const neg = c.rows.find(r => r.bal < 0), cu = +S.settings.cushion || 0, low = !neg && cu && c.rows.find(r => r.bal < cu);
    const late = today() > c.start, m1 = c.rows[1] ? c.rows[c.rows[0].m < today() ? Math.min(c.rows.length - 1, M.diff(c.start, today())) : 0] : c.rows[0];
    // komputer: po lewej stan i wpisy, po prawej to, co trzeba zrobić
    const W = WIDE.matches, quick = `<div class="quick">${act('tx', `<i>${ico('plus')}</i>Wydatek`, { 'aria-label': 'Dodaj wydatek' })}${rcBtns(`<i>${ico('cam')}</i>`)}${bkBtn(`<i>${ico('up')}</i>`)}${act('go', `<i>${ico('pig')}</i>Skarbonki`, { 'data-v': 'skarbonki' })}</div>`;
    const P = {
      saldo: () => {
        const q = leftNow(), mo = ml(today()).split(' ')[0], over = q.free < -.5, nx = c.byM[M.add(today(), 1)], w = weekNow(), pct = q.p ? Math.round(q.s / q.p * 100) : 0;
        const fig1 = (l, v, t, a) => `<button type="button" ${a}><span>${l}</span><b class="nw">${v}</b><small>${t}</small></button>`;
        const top = !q.p ? ['Wydane w ' + mo, q.s, 'Bez planu na ten miesiąc'] : over ? ['Ponad plan w ' + mo, -q.free, q.bills ? billSay(q) : `wydane ${zl(q.s)}, plan ${zl(q.p)}`] : ['Możesz jeszcze wydać w ' + mo, q.free, q.days > 1 ? `ok. ${zl(Math.floor(q.free / q.days))} dziennie · ${q.days} ${plur(q.days, 'dzień', 'dni', 'dni')} do końca` : 'ostatni dzień miesiąca'];
        return `<section class="hero panel"><button type="button" class="hmain" data-a="go" data-v="wydatki"><span class="mut">${top[0]}</span><span class="big nw${over && q.p ? ' bad' : ''}">${zl(top[1])}</span><span class="hpill${over && q.p ? ' bad' : ''}">${top[2]}</span></button>
          ${q.p ? `<div class="wbar"><i role="img" aria-label="Wydane ${pct}% planu" style="--w:${Math.min(100, q.s / q.p * 100).toFixed(1)}%;--c:${over ? 'var(--bad)' : 'var(--acc)'}"></i><div class="row sp"><span>Wydane <b class="nw">${zl(q.s)}</b> <span class="mut">(${pct}%)</span></span><span class="mut nw">plan ${zl(q.p)}</span></div>${q.bills && !over ? `<p class="mut">Odłożone na rachunki: <b class="nw">${zl(q.bills)}</b></p>` : ''}</div>` : ''}</section>
          ${W ? '' : quick}<section class="hfig${junkM(today()) >= 1 && nx ? ' hf4' : ''}">${fig1(S.jars.length ? 'Wolne pieniądze, bez skarbonek' : 'Wolne pieniądze', zl(c.nowEnd), c.pend > .5 ? `<span class="nw">w tym ${n0(c.pend)}</span> jeszcze nie wpłynęło` : 'na kontach', 'data-a="go" data-v="majatek"')}${fig1('Ten tydzień', zl(w[0]), `zeszły: <span class="nw">${zl(w[1])}</span>`, 'data-a="go" data-v="wydatki"')}${nx ? fig1(`W ${ml(nx.m).split(' ')[0]} w planie`, `<span class="nw ${nx.net < 0 ? 'bad' : ''}">${sg(nx.net)} zł</span>`, 'po wszystkich opłatach', `data-a="month" data-v="${nx.m}"`) : ''}${junkM(today()) >= 1 ? fig1(`Zbędne w ${mo}`, zl(junkM(today())), junkAv(today()) ? `zwykle <span class="nw">${zl(junkAv(today()))}</span>` : 'śmieciowe jedzenie, alkohol, opłaty', 'data-a="jkgo"') : ''}</section>`;
      },
      miesiac: () => W ? lastPanel() : nextPanel() + lastPanel(),
      skarb: () => S.jars.length ? `<section class="panel"><div class="head"><h2>Skarbonki</h2>${act('go', 'Wszystkie', { 'data-v': 'skarbonki' })}</div><div class="bars">${S.jars.map(j => { const b = jarBal(j); return bar(esc(j.name), n0(b) + (+j.goal ? ' z ' + n0(j.goal) : ''), +j.goal ? b / j.goal * 100 : b > 0 ? 100 : 0, b < 0 ? 'var(--bad)' : `var(--${jc(j)})`, `data-a="jar" data-v="${esc(j.id)}"`); }).join('')}</div></section>` : '',
      liczby: () => `<section class="figs">${tiles().filter(k => TILES[k]).map(k => { const [v, s, b] = TILES[k][1](c); return fig(TILES[k][0].replace('wybranego roku', 'roku'), v, esc(s), b); }).join('')}</section>`,
      dalej: () => `<section class="panel"><div class="head"><h2>Prognoza salda</h2>${seg('range', RANGES, ui.range || '60')}</div>${chart('start', { label: 'Prognoza salda w czasie', xs, series: [{ name: 'plan', v: plan, c: 'var(--acc)', area: true }, ...(real.some(v => v != null) ? [{ name: 'faktyczne', v: real, c: 'var(--c2)', dots: true }] : [])], marks, click: m => c.byM[m] && open({ t: 'month', m }) })}</section><div class="two"><section class="panel"><h2>Najbliższe miesiące</h2><table><thead><tr><th>Miesiąc</th><th>Zostaje</th><th>Saldo</th></tr></thead><tbody>${c.rows.slice(M.diff(c.start, m1.m)).slice(0, 6).map(r => `<tr data-a="month" data-v="${r.m}"><td>${act('month', cap(mn(r.m)), { 'data-v': r.m }, 'ln')}</td><td class="${r.net < 0 ? 'bad' : ''}">${sg(r.net)}</td><td><b>${n0(r.bal)}</b></td></tr>`).join('')}</tbody></table></section><section class="panel"><div class="head"><h2>Cele</h2>${act('add', 'Dodaj cel', { 'data-v': 'goal' })}</div>${S.goals.length ? `<div class="list">${S.goals.map(g => { const hit = c.now >= g.amt ? c.start : c.rows.find(r => r.bal >= g.amt)?.m; return `<div class="li"><div class="acc3 row" style="display:grid">${txt(`goals.#${g.id}.name`)}${inp(`goals.#${g.id}.amt`, { l: 'Kwota celu' })}${X(`goals.#${g.id}`, 'cel')}</div><div class="bars">${bar(c.now >= g.amt ? 'Masz już tyle' : hit ? 'W planie: ' + mn(hit) : 'Poza zasięgiem planu', g.amt > 0 ? Math.min(100, Math.round(c.now / g.amt * 100)) + '%' : '', g.amt > 0 ? c.now / g.amt * 100 : 0, 'var(--acc)')}</div></div>`; }).join('')}</div>` : '<p class="mut">Np. auto za 60 000. Zobaczysz, w którym miesiącu saldo do tego dojdzie.</p>'}</section></div>`
    };
    return `${late ? `<div class="note"><span><b>${cap(mn(c.start))} już minął.</b> Wpisz stan kont i przejdź do kolejnego miesiąca.</span>${act('dlg', 'Zamknij miesiąc', { 'data-v': 'close' })}</div>` : ''}
    ${neg ? `<div class="note warn"><span><b>W ${ml(neg.m)} zabraknie ${zl(-neg.bal)}.</b></span>${act('month', 'Pokaż miesiąc', { 'data-v': neg.m })}</div>` : low ? `<div class="note warn"><span><b>W ${ml(low.m)} saldo spada poniżej poduszki</b> (${zl(low.bal)} przy progu ${zl(cu)}).</span>${act('month', 'Pokaż miesiąc', { 'data-v': low.m })}</div>` : ''}
${chkLine()}${alerts()}${W ? (() => { const L = panels(), side = `${L.includes('saldo') ? `<div class="row wact">${rcBtns('', 'cam')}${bkBtn('', 'up')}</div>` : ''}${L.includes('miesiac') ? nextPanel() + owePanel() : ''}${L.includes('skarb') ? P.skarb() : ''}`, main = L.filter(k => k !== 'skarb').map(k => P[k]?.() || '').join(''); return side && main ? `<div class="wyd st"><div class="w2">${main}</div><div class="w1">${side}</div></div>` : main + side; })() : panels().map(k => P[k]?.() || '').join('')}`;
  },

  wydatki(c) {
    const now = today(), ms0 = Object.keys(S.tx).filter(m => S.tx[m].length).sort()[0] || now, lo = [ms0, now, S.settings.start].sort()[0], m = ui.wm && ui.wm >= lo && ui.wm <= M.add(now, 1) ? ui.wm : now;
    const rng = ui.pr, q = Insights.fold(ui.wq || ''), cat = ui.wc, t = rng ? okMons(rng).flatMap(k => txs(k)).filter(x => okIn(x.d, rng)) : txs(m), by = L => [...L].sort((a, b) => a[0].d < b[0].d ? 1 : a[0].d > b[0].d ? -1 : 0);
    // szukanie idzie przez wszystkie miesiące, filtr kategorii tylko przez wybrany
    const hits = joinTx(q ? by(Object.keys(S.tx).flatMap(k => txs(k).filter(x => okIn(x.d, rng) && txHit(x, q)).map(x => [x, k]))) : by([...t].reverse().filter(x => cat == null || txCat(x) === cat).map(x => ui.wk ? part(x, ui.wk) : x).filter(Boolean).map(x => [x, x.d.slice(0, 7)])));
    const [sm, rest] = q || cat != null ? [[], hits] : smallG(hits), days = [...new Set(rest.map(x => x[0].d))], few = !q && cat == null && !ui.txAll, dshow = few ? days.filter((d, i) => i < 3 || rest.filter(x => x[0].d > d).length < 14) : days.slice(0, q ? 60 : rng ? ui.rn || 60 : 99), tot = zl(sum(hits, x => x[0].amt));
    return `${rng ? `<div class="mnav rng"><h1>${okBtn('pr')}</h1>${act('okset', 'Wróć do miesiąca', { 'data-f': 'pr', 'data-k': '' }, 'gh')}</div>${rng.n ? `<p class="mut rsp">${okSpan(rng)}</p>` : ''}` : monthNav(m, lo, M.add(now, 1), 1)}
    <div class="wyd"><div class="w1">${WIDE.matches ? chkLine() : ''}${rng ? rangePanel(rng) : spendPanel(m)}${WIDE.matches ? `<div class="row wact">${wAdd()}</div>` : ''}${rcWait()}</div>
    <section class="w2"><div class="wsr"><input id="wq" type="search" data-ui="wq" data-live="1" value="${esc(ui.wq || '')}" placeholder="Szukaj sklepu, produktu albo kwoty" aria-label="Szukaj w wydatkach">${WIDE.matches ? '' : act('tx', ico('plus'), { 'aria-label': 'Dodaj wydatek' }, 'pri ic')}</div>
      ${q ? `<p class="mut" role="status">${hits.length ? `${hits.length} ${plur(hits.length, 'wydatek', 'wydatki', 'wydatków')} ${rng ? 'z wybranego okresu' : 'ze wszystkich miesięcy'}, razem ${tot}` : 'Nic nie pasuje.'}</p>` : cat != null ? `<div class="row sp wfil"><span><b>${esc(ui.wk || (cat === '' ? 'Poza planem' : catName(cat)))}</b>, ${hits.length} ${ui.wk ? plur(hits.length, 'zakup', 'zakupy', 'zakupów') : plur(hits.length, 'wydatek', 'wydatki', 'wydatków')}, ${tot}</span>${act('wall', 'Pokaż wszystko')}</div>` : ''}
      ${days.length || sm.length ? `<div class="txs">${smallRows(sm)}${byDay(rest, dshow, q, TAB.matches)}</div>${days.length > dshow.length && !q && !few ? `<div>${act('rmore', 'Pokaż starsze')}</div>` : ''}${days.length > dshow.length && !q && few || ui.txAll && days.length > 3 ? `<div>${act('txall', ui.txAll ? 'Pokaż mniej' : `Pokaż ${rng ? 'cały okres' : 'cały miesiąc'} (${hits.length})`)}</div>` : ''}` : q || cat != null ? '' : `<p class="mut">Nic nie zapisane w tym ${rng ? 'okresie' : 'miesiącu'}.</p><div>${act('tx', 'Dodaj wydatek', { 'data-m': m })}</div>`}</section></div>`;
  },

  podsumowanie(c) {
    return SUM.miesiac(c, '');
  },

  oplaty(c) { return SUM.oplaty(c, ''); },

  // pieniądze, które nie są wydatkiem: zwroty, znajomi, przelewy z bliskimi i gotówka
  rozliczenia() {
    const a = `<section class="panel zwv"><h2>Zwroty</h2>${zwrBody()}</section>`, h = backPanel(), b = owePanel() + mvPanel();
    return `<h1>Rozliczenia</h1>${h + b && WIDE.matches ? `<div class="two">${a}<div class="rows">${h}${b}</div></div>` : h + a + b}`;
  },

  plan(c) {
    // „12” to najbliższe dwanaście miesięcy, reszta to lata kalendarzowe
    const ys = [12, ...new Set(c.rows.map(r => M.year(r.m)))], y = ys.includes(+ui.year) ? +ui.year : 12, at = ys.indexOf(y), W = TAB.matches, nxt = c.rows.filter(r => r.m >= today()).slice(0, 12);
    const rows = y > 12 ? c.rows.filter(r => M.year(r.m) === y) : nxt.length ? nxt : c.rows.slice(0, 12), t = k => sum(rows, r => r[k]), cu = +S.settings.cushion || 0, name = q => q > 12 ? 'Plan ' + q : `Najbliższe ${rows.length} ${plur(rows.length, 'miesiąc', 'miesiące', 'miesięcy')}`;
    const nav = `<div class="row ynav">${act('year', '‹', { 'data-v': ys[at - 1] ?? 12, 'aria-label': 'Wcześniej', disabled: !at }, 'ic')}<select id="yearsel" data-ui="year" data-v="${y}" aria-label="Okres">${ys.map(q => opt(q, q > 12 ? q : '12 mies.', y)).join('')}</select>${act('year', '›', { 'data-v': ys[at + 1] ?? y, 'aria-label': 'Później', disabled: at === ys.length - 1 }, 'ic')}</div>`;
    const cur = W && (rows.find(r => r.m === ui.pm) || rows[0]), low = r => r.bal < cu || r.bal < 0, mm = (r, i) => `${cap(MN[M.mon(r.m) - 1])}${y === 12 && (!i || M.mon(r.m) === 1) ? ` <span class="mut">${M.year(r.m)}</span>` : ''}`;
    const list = () => W ? `<table class="pmt"><thead><tr><th>Miesiąc</th><th>Przychód</th><th>Wydatki</th>${t('ret') ? '<th>Emerytura</th>' : ''}<th>Zostaje</th><th>Saldo</th></tr></thead><tbody>${rows.map((r, i) => `<tr data-a="pmon" data-v="${r.m}" class="${low(r) ? 'low' : ''}${cur === r ? ' on' : ''}"><td>${act('pmon', mm(r, i), { 'data-v': r.m, 'aria-pressed': String(cur === r) }, 'ln')}</td><td>${n0(r.in)}</td><td>${n0(r.out)}</td>${t('ret') ? `<td>${n0(r.ret)}</td>` : ''}<td class="${r.net < 0 ? 'bad' : ''}">${sg(r.net)}</td><td><b>${n0(r.bal)}</b></td></tr>`).join('')}<tr class="sumr"><td><b>Razem</b></td><td><b>${n0(t('in'))}</b></td><td><b>${n0(t('out'))}</b></td>${t('ret') ? `<td><b>${n0(t('ret'))}</b></td>` : ''}<td><b>${sg(t('net'))}</b></td><td></td></tr></tbody></table>`
      : `<div class="list">${rows.map((r, i) => `<button type="button" class="li pml${low(r) ? ' low' : ''}" data-a="month" data-v="${r.m}"><span>${mm(r, i)}<small>wpływy ${n0(r.in)}, wydatki ${n0(r.out + r.ret)}</small></span><span class="r nw"><b class="${r.net < 0 ? 'bad' : ''}">${sg(r.net)} zł</b><small>saldo ${n0(r.bal)}</small></span></button>`).join('')}</div>`;
    const grid = () => `<div class="scroll"><table class="grid"><thead><tr><th class="name">Pozycja</th>${rows.map(r => `<th>${MS[M.mon(r.m) - 1]}</th>`).join('')}<th>Rok</th></tr></thead><tbody>${S.groups.map(g => { const its = c.items.filter(i => i.grp === g.id && (i.part !== 'buy' || rows.some(r => r.v[i.id]))); return its.length ? `<tr class="g"><td class="name">${esc(g.name)}</td><td colspan="${rows.length + 1}"></td></tr>` + its.map(i => `<tr><td class="name" title="${esc(i.name)}">${esc(i.name)}</td>${rows.map(r => i.edit ? `<td>${cell(i, r)}</td>` : `<td class="ro">${r.v[i.id] ? n0(r.v[i.id]) : ''}</td>`).join('')}<td class="ro">${n0(sum(rows, r => r.v[i.id]))}</td></tr>`).join('') : ''; }).join('')}<tr class="t"><td class="name">Zostaje</td>${rows.map(r => `<td class="${r.net < 0 ? 'bad' : ''}">${n0(r.net)}</td>`).join('')}<td>${n0(t('net'))}</td></tr><tr class="t"><td class="name">Saldo</td>${rows.map(r => `<td>${n0(r.bal)}</td>`).join('')}<td></td></tr></tbody></table></div>`;
    const modes = seg('mode', [['mies', 'Miesiące'], ['siatka', 'Siatka']], ui.mode);
    if (ui.mode === 'siatka') return `<div class="head"><h1>${name(y)}</h1><div class="row">${nav}${modes}${simBtn()}</div></div><label class="sw"><input type="checkbox" id="fwd" data-ui="fwd"${ui.fwd ? ' checked' : ''}>Zmiana działa też na wszystkie następne miesiące</label>
    <section class="panel">${grid()}</section><p class="sm mut">Podświetlona kwota to wpis tylko na ten miesiąc. Wyczyść pole, żeby wróciła reguła z Budżetu.</p>`;
    const net = t('net'), mx = Math.max(1, t('in'), t('out')), mi = rows.reduce((a, r) => r.bal < a.bal ? r : a), e = rows.at(-1);
    // jeden duży zakup potrafi zasłonić zwykłe miesiące, więc nazywam go wprost
    const big = rows.flatMap(r => c.items.filter(i => i.type === 'out' && r.v[i.id] > 0).map(i => ({ i, r, a: r.v[i.id] }))).sort((a, b) => b.a - a.a)[0], one = big && big.a > t('out') * .3 && rows.filter(r => r.v[big.i.id] > 0).length === 1 && rows.length > 2 ? big : null;
    const hero = `<section class="hero panel"><div class="hmain"><span class="mut">${net < 0 ? 'Ubędzie' : 'Zostanie Ci'} ${y > 12 ? 'w ' + y : 'przez ' + rows.length + ' mies.'}</span><span class="big nw${net < 0 ? ' bad' : ''}">${zl(Math.abs(net))}</span><span class="mut">Saldo na koniec: <span class="nw">${zl(e.bal)}</span>${mi !== e ? `, najniższe <span class="nw">${zl(mi.bal)}</span> w ${ml(mi.m)}` : ''}</span></div>
      <div class="bars">${bar('Przychód', zl(t('in')), t('in') / mx * 100, 'var(--acc)')}${bar('Wydatki', zl(t('out')), t('out') / mx * 100, 'var(--c3)')}${t('ret') ? bar('Emerytura', zl(t('ret')), t('ret') / mx * 100, 'var(--c2)') : ''}</div>${one ? `<p class="mut">W tym jednorazowo <b class="nw">${zl(one.a)}</b> w ${ml(one.r.m)}: ${esc(one.i.name)}. Bez tego ${net + one.a < 0 ? 'ubyłoby' : 'zostałoby'} <b class="nw">${zl(Math.abs(net + one.a))}</b>.</p>` : ''}</section>`;
    const det = r => { const G = S.groups.map(g => [g, c.items.filter(i => i.grp === g.id && Math.abs(r.v[i.id] || 0) > .004).sort((a, b) => r.v[b.id] - r.v[a.id])]).filter(q => q[1].length); return `<section class="panel pdt"><div class="head"><h2>${cap(mn(r.m))}</h2>${act('month', 'Zmień kwoty', { 'data-v': r.m }, 'pri')}</div>
      <div class="pfig"><div><span>Zostaje</span><b class="nw${r.net < 0 ? ' bad' : ''}">${sg(r.net)}</b></div><div><span>Saldo</span><b class="nw">${n0(r.bal)}</b></div>${r.diff != null ? `<div><span>Faktycznie</span><b class="nw${r.diff < 0 ? ' bad' : ''}">${sg(r.diff)}</b></div>` : ''}</div>${usedSay(r)}
      ${G.map(([g, L]) => `<div><div class="row sp gh1"><b>${esc(g.name)}</b><b class="nw">${n0(sum(L, i => r.v[i.id]))}</b></div>${L.map(i => `<div class="row sp"><span>${esc(i.name)}${i.x?.ov?.[r.m] != null ? '<small class="mut"> tylko ten miesiąc</small>' : ''}</span><span class="nw">${n0(r.v[i.id])}</span></div>`).join('')}</div>`).join('') || '<p class="mut">W tym miesiącu nic nie ma w planie.</p>'}</section>`; };
    return `<div class="head"><h1>${name(y)}</h1><div class="row">${nav}${modes}${simBtn()}</div></div>
    ${W ? `<div class="wyd plw"><div class="w2">${hero}${bigPanel(c)}<section class="panel">${list()}</section></div><div class="w1">${cur ? det(cur) : ''}</div></div>` : `${hero}${bigPanel(c)}<section class="panel pmo">${list()}</section>`}`;
  },

  budzet(c) {
    const hid = new Set([...noAmt().map(i => i.id), ...Object.keys(jarCats())]);
    const r12 = c.rows.slice(0, 12), avg = i => sum(r12, r => r.v[i.id]) / r12.length;
    const buy = sum(c.items.filter(i => i.part === 'buy'), i => sum(r12, r => r.v[i.id])), G = S.groups.map(g => [g, sum(c.items.filter(i => i.grp === g.id && i.part !== 'buy'), avg)]).filter(q => q[1]), gin = sum(G.filter(q => q[0].type === 'in'), q => q[1]), gout = sum(G.filter(q => q[0].type !== 'in'), q => q[1]), mg = Math.max(1, ...G.map(q => q[1]));
    const box = `<section class="panel hero bsum"><div class="hmain"><span class="mut">Średnio zostaje na miesiąc</span><span class="big nw${gin < gout ? ' bad' : ''}">${zl(gin - gout)}</span><span class="mut">z najbliższych ${r12.length} mies.${buy ? `, bez wkładu i kosztów zakupu (<span class="nw">${zl(buy)}</span>)` : ''}</span></div><div class="bars">${G.map(([g, a]) => bar(esc(g.name), zl(a), a / mg * 100, g.type === 'in' ? 'var(--acc)' : g.type === 'ret' ? 'var(--c2)' : 'var(--c3)')).join('')}</div></section>`;
    return `<div class="head"><h1>Budżet</h1>${act('add', 'Dodaj grupę', { 'data-v': 'group' })}</div><div class="wyd bd"><div class="w1">${box}</div><div class="w2">
    ${S.groups.map((g, gi) => { const its = c.items.filter(i => i.grp === g.id && !hid.has(i.id)), a = its.map(avg), mx = Math.max(1, ...a); return `<section class="panel"><div class="head"><div class="row"><h2>${esc(g.name)}</h2>${act('dlg', 'Zmień grupę', { 'data-v': 'group', 'data-i': g.id }, 'gh')}</div><div class="row"><b class="nw">${zl(sum(a))}</b>${act('add', 'Dodaj pozycję', { 'data-v': 'stream', 'data-g': g.id })}</div></div>
      <div class="list">${its.map((i, k) => `<button type="button" class="li item" ${i.loan ? 'data-a="go" data-v="kredyt"' : i.jar ? `data-a="jar" data-v="${esc(i.jar.id)}"` : `data-a="stream" data-v="${esc(i.id)}"`}><span>${esc(i.name)}<small>${esc(i.loan ? 'z kredytu' : describe(i.x))}</small></span><span class="bars when"><span><i style="display:block;--w:${(a[k] / mx * 100).toFixed(1)}%;--c:${g.type === 'ret' ? 'var(--c3)' : g.type === 'in' ? 'var(--acc)' : 'var(--c1)'}"></i></span></span><span class="r nw">${n0(a[k])}</span><span class="mut" aria-hidden="true">›</span></button>`).join('') || '<p class="mut">Pusto. Dodaj pierwszą pozycję.</p>'}</div></section>`; }).join('')}${ideas()}</div></div>`;
  },

  skarbonki(c) {
    const has = new Set(S.jars.map(j => j.name.toLowerCase())), mon = sum(S.jars, j => jarNow(j));
    return `${S.jars.length ? vhero('W skarbonkach', zl(jarSum()), '', [pf('Wolne', zl(c.nowEnd), 'poza nimi', c.nowEnd < 0), pf('Odkładasz', zl(mon), 'w tym miesiącu'), pf('Wydane', zl(sum(txs(today()).filter(jarTx), x => x.amt)), 'w tym miesiącu')]) : '<h1>Skarbonki</h1>'}
    ${S.jars.length ? `${c.nowEnd < 0 ? '<div class="note warn"><span><b>W skarbonkach jest więcej niż na kontach.</b> Wyjmij część albo popraw stan kont w Majątku.</span></div>' : ''}
    <div class="jarw">${buyPanel()}<div class="jars">${S.jars.map((j, i) => { const W = buyL().filter(q => !q.ok && q.jar === j.id), b = jarBal(j), g = jarG(j), mo = jarNow(j), p = jarPlan(j); return `<section class="panel jar" style="--c:var(--${jc(j)})"><div class="row sp"><h2>${esc(j.name)}</h2>${act('jar', 'Zmień', { 'data-v': j.id, 'aria-label': 'Zmień: ' + j.name }, 'gh')}</div><div><b class="big3 nw${b < 0 ? ' bad' : ''}">${zl(b)}</b>${b < 0 ? '<p class="bad">Wydane więcej, niż było odłożone</p>' : ''}</div>${g ? `<div class="bars">${bar(b >= g ? 'Cel osiągnięty' : 'Cel: ' + zl(g), Math.max(0, Math.round(b / g * 100)) + '%', b / g * 100, `var(--${jc(j)})`)}</div>` : ''}<p class="mut sm">${mo ? n0(mo) + ' zł na miesiąc' : 'Bez stałej wpłaty'}${p.say ? `. ${p.say}` : ''}</p>${W.length ? `<small class="mut">Do kupienia: ${W.length === 1 ? esc(W[0].n) : `${W.length} ${plur(W.length, 'rzecz', 'rzeczy', 'rzeczy')}`}${sum(W, q => +q.a || 0) ? `, ${zl(sum(W, q => +q.a || 0))}` : ''}</small>` : ''}${p.need ? act('jarset', `Odkładaj ${n0(p.need)} zł, żeby zdążyć`, { 'data-v': j.id, 'data-i': p.need }) : ''}<div class="row">${act('jarmv', 'Dołóż', { 'data-v': j.id })}${Engine.jarLoan(S, j) ? '' : act('tx', 'Wydaj', { 'data-c': jarSp(j.id) })}</div></section>`; }).join('')}</div></div>` : buyPanel()}
    <section class="panel"><h2>${S.jars.length ? 'Dodaj kolejną' : 'Na co chcesz odkładać?'}</h2><div class="row">${act('add', 'Własna nazwa', { 'data-v': 'jar', 'data-g': '' }, 'pri')}${JART.filter(n => !has.has(n.toLowerCase())).map(n => act('add', n, { 'data-v': 'jar', 'data-g': n })).join('')}</div><p class="sm mut">Pieniądze dalej leżą na Twoich kontach, ale nie liczą się jako wolne. Stała wpłata wchodzi sama 1. dnia miesiąca i jest w planie. Wydatek ze skarbonki nie obciąża budżetu.</p></section>`;
  },

  oki(c) {
    const o = S.oki, y = Math.max(2027, M.year(today())), rate = okiRate(y), P = { inv: 0, sav: 0, bez: 0 }; for (const a of o.accounts) P[a.kind] = (P[a.kind] || 0) + (+a.amt || 0);
    const t = Insights.okiTax(P, rate, +o.lim, +o.limS), q = Insights.okiSim(o, okiRate, y, +o.lim, +o.limS), any = +o.amt > 0 || +o.mon > 0, d = q.oki - q.reg, be = rate / .19, k = { inv: 'inwestycje (ETF-y, akcje, fundusze)', sav: 'oszczędności (lokata, obligacje)', bez: 'bez zwolnienia (np. waluty)' }, full = P.inv + P.sav, sv = Math.min(P.sav, +o.limS);
    return `${c.oki ? vhero('Na kontach OKI', zl(c.oki), t.base ? `Podatek za ${y}: około ${zl(t.tax)}, od ${zl(t.base)} bez zwolnienia.` : 'Mieścisz się w limicie, podatek wynosi 0 zł.') : '<h1>OKI: konto bez podatku Belki</h1>'}
    ${today() < '2027-01' ? '<div class="note"><span><b>Osobiste Konta Inwestycyjne ruszają 1 stycznia 2027.</b> Możesz już policzyć, czy Ci się opłaci.</span></div>' : ''}
    <div class="two"><section class="panel"><h2>Czy mi się opłaci?</h2><div class="form">${F('Na start', inp('oki.amt'))}${F('Co miesiąc', inp('oki.mon'))}${F('Zysk (% rocznie)', inp('oki.ret'))}${F('Na ile lat', inp('oki.yrs'))}${F('Co trzymasz', sel('oki.kind', [['inv', 'inwestycje'], ['sav', 'oszczędności'], ['bez', 'bez zwolnienia']], 'Co trzymasz'))}</div>
      ${any ? `<p class="big2">${Math.abs(d) < 1 ? 'Wychodzi na to samo' : `${d > 0 ? 'OKI' : 'Zwykłe konto'} daje więcej o ${zl(Math.abs(d))}`}</p><div class="bars">${bar('OKI', zl(q.oki), q.oki / Math.max(q.oki, q.reg) * 100, 'var(--acc)')}${bar('Zwykłe konto po podatku', zl(q.reg), q.reg / Math.max(q.oki, q.reg) * 100, 'var(--c3)')}</div><p class="sm mut">Wpłacone ${zl(q.put)}. Podatek: w OKI ${zl(q.tax)}, na zwykłym koncie ${zl(q.belka)}. Przyjmuję ten sam zysk co roku i stawkę ${nf2.format(rate)}% także na kolejne lata, dopóki nie wpiszesz innej.</p>` : '<p class="mut">Wpisz, ile chcesz wpłacić na start albo co miesiąc.</p>'}</section>
    <div class="rows"><section class="panel"><div class="head"><h2>Moje konta OKI</h2>${act('add', 'Dodaj konto', { 'data-v': 'okiacc' })}</div>${o.accounts.length ? `<div class="list oki">${o.accounts.map(a => { const p = `oki.accounts.#${a.id}`; return `<div class="li">${txt(p + '.name')}${sel(p + '.kind', Object.entries(k), 'Co tam leży')}${inp(p + '.amt', { l: 'Kwota ' + a.name })}${X(p, a.name)}</div>`; }).join('')}</div>` : '<p class="mut">Dodaj konto, gdy je założysz. Kwota wejdzie do Majątku.</p>'}
      <div class="bars">${bar('Zwolnione razem', `${n0(t.ex)} z ${n0(o.lim)}`, t.ex / (+o.lim || 1) * 100, 'var(--acc)')}${bar('W tym oszczędności', `${n0(sv)} z ${n0(o.limS)}`, sv / (+o.limS || 1) * 100, 'var(--c1)')}</div>${S.streams.some(x => x.oki) ? act('stream', 'Wpłaty w planie', { 'data-v': S.streams.find(x => x.oki).id }) : act('add', 'Dodaj stałe wpłaty do planu', { 'data-v': 'okistream' })}</section></div></div>
    <div class="fg">${fold('oh', 'Jak to działa', 'Limity, podatek i wyjątki', () => `<ul class="pl"><li>W OKI nie płacisz 19% od zysków. Do ${n0(o.lim)} zł nie płacisz też podatku od wartości konta.</li><li>Oszczędności (lokaty, obligacje skarbowe) są zwolnione do ${n0(o.limS)} zł. To część limitu ${n0(o.lim)}, a nie dodatek.</li><li>Limit jest jeden na osobę, choć kont możesz mieć kilka. Liczy się średnia wartość w roku, a nie wpłaty.</li><li>Powyżej limitu płacisz ${nf2.format(rate)}% od nadwyżki, także w roku ze stratą. Ta część opłaca się przy zysku powyżej mniej więcej ${nf2.format(be)}% rocznie.</li><li>Część aktywów nie ma zwolnienia wcale, np. pieniądze na rachunku walutowym. Sprawdź to przed zakupem.</li></ul>`)}
    ${fold('os', 'Stawki i limity', `${nf2.format(rate)}% powyżej ${n0(o.lim)} zł`, () => `<p class="mut">Stawkę na kolejny rok ogłasza minister finansów do 30 listopada. Wpisz ją tutaj.</p><div class="form">${[y, y + 1].map(q => F('Stawka ' + q + ' (%)', inp('oki.rates.' + q, { t: 'opt', ph: nf2.format(okiRate(q)), l: 'Stawka ' + q }))).join('')}${F('Limit razem', inp('oki.lim'))}${F('W tym oszczędności', inp('oki.limS'))}</div>`)}</div>`;
  },

  firma(c) {
    const f = S.firm, K = S.contracts, fm = c.firm, st = fm.st, now = today() > c.start ? today() : c.start, m = M.add(now, 1), inc = S.streams.filter(x => S.groups.find(g => g.id === x.grp)?.type === 'in'), lk = inc.find(x => x.link === 'b2b');
    const addC = act('add', 'Dodaj umowę', { 'data-v': 'contract' }, K.length ? '' : 'pri');
    const cond = `<section class="panel"><h2>Działalność</h2><div class="form">${F('Data rozpoczęcia', DATE('f-start', f.start, 'Data rozpoczęcia działalności', { 'data-d': 'firm.start' }))}${F('Podatek', sel('firm.form', Object.entries(Firm.FORMS), 'Forma opodatkowania'))}${F('Koszty firmy na miesiąc', inp('firm.costs'))}${F('ZUS rośnie co rok (%)', inp('firm.zusUp'))}</div>
      ${[['ulga', 'Ulga na start (6 miesięcy bez składek społecznych)'], ['pref', 'Potem preferencyjny ZUS (24 miesiące)'], ['chor', 'Płacę dobrowolne chorobowe'], ['etat', 'Mam też etat co najmniej na minimalną, więc płacę tylko zdrowotną']].map(([k, t]) => `<label class="sw">${sw('firm.' + k, t)}${t}</label>`).join('')}</section>`;
    if (!K.length) return `<div class="head"><h1>Firma</h1></div>${S.firm.ops.length ? firmBook() : ''}<section class="panel"><h2>Dodaj swoje umowy B2B</h2><p class="mut">Wystarczy stawka i data początku. Policzę ZUS na każdym etapie, podatek i to, ile zostaje na rękę, a potem podstawię to do planu.</p><div>${addC}</div>${addK()}</section>${S.firm.ops.length ? '' : firmBook()}${cond}`;
    const x = fm.get(m), ms12 = Array.from({ length: 12 }, (_, i) => M.add(m, i)), forms = Object.entries(Firm.FORMS).map(([k, n]) => { const z = Firm.make(f, K, k); return [k, n, sum(ms12, q => z.get(q).net)]; }).sort((a, b) => b[2] - a[2]);
    const ch = Array.from({ length: 37 }, (_, i) => M.add(now, i)), r0 = c.rows.filter(r => r.m >= m).slice(0, 12), diff = lk || !inc.length ? null : sum(r0, r => c.items.filter(i => i.type === 'in').reduce((t, i) => t + r.v[i.id], 0)) / Math.max(1, r0.length);
    const mean = sum(r0, r => fm.cash(r.m)) / Math.max(1, r0.length), ys = [M.year(now), M.year(now) + 1], RT = [['base', 'Podstawa pełnego ZUS'], ['min', 'Płaca minimalna'], ['h1', 'Zdrowotna ryczałt do 60 tys.'], ['h2', 'Zdrowotna ryczałt do 300 tys.'], ['h3', 'Zdrowotna ryczałt powyżej'], ['lin', 'Limit odliczenia zdrowotnej (liniowy)']];
    const sg1 = st && [['ulga', 'Ulga na start', st.m0, st.ulgaEnd, st.hasU], ['pref', 'Preferencyjny ZUS', M.add(st.ulgaEnd, 1), st.prefEnd, st.hasP], ['pelny', 'Pełny ZUS', M.add(st.prefEnd, 1), '', true]].filter(q => q[4]);
    const il = Engine.limit(S, M.year(c.start), 'ikze'), bigL = { 2026: 16956, 2027: 18059.4 }[M.year(c.start)];
    return `<div class="head"><h1>Na rękę w ${ml(m)}: ${zl(x.net)}</h1></div>
    <section class="figs">${fig('Faktury netto', zl(x.rev), K.length + ' ' + plur(K.length, 'umowa', 'umowy', 'umów'))}${fig('ZUS', zl(x.zus), x.soc ? `społeczne ${n0(x.soc)}, zdrowotna ${n0(x.health)}` : 'tylko zdrowotna')}${fig('Podatek', zl(x.tax), Firm.FORMS[f.form])}${fig('VAT do oddania', zl(x.vat), 'odłóż, to nie Twoje')}${fig('Wpłynie na konto', zl(fm.cash(m)), 'po ZUS i podatku za ' + MN[M.mon(M.add(m, -1)) - 1])}</section>
    ${st?.ex ? '<div class="note warn"><span><b>Ta sama praca dla byłego pracodawcy odbiera ulgę na start i preferencyjny ZUS.</b> Liczę od razu pełne składki.</span></div>' : ''}
    <div class="two firm2"><section class="panel"><div class="head"><h2>Umowy</h2>${addC}</div><div class="list">${K.map(k => `<button type="button" class="li item" data-a="dlg" data-v="contract" data-i="${esc(k.id)}" style="grid-template-columns:minmax(0,1fr) auto 14px"><span>${esc(k.name)}<small${rate0(k) ? ' class="bad"' : ''}>${rate0(k) ? 'Wpisz stawkę' : esc(ctxt(k))}</small></span><span class="r nw">${n0(Firm.revenue(k, m))}</span><span class="mut" aria-hidden="true">›</span></button>`).join('')}</div>${addK()}
      ${F('Podstaw kwotę na rękę pod pozycję w planie', `<select id="f-link" data-flink="1" data-v="${esc(lk?.id || '')}" aria-label="Pozycja w planie">${opt('', 'nie podstawiaj', lk?.id || '')}${inc.map(q => opt(q.id, q.name, lk?.id || '')).join('')}</select>`)}</section>${hoursPanel()}</div>
    ${lk ? '' : `<div class="note"><span><b>Plan jeszcze nie korzysta z tych umów.</b> Z umów wychodzi średnio ${zl(mean)} miesięcznie${diff == null ? '' : `, w planie masz ${zl(diff)}`}.</span></div>`}
    ${sg1 ? `<div class="stage">${sg1.map(([k, n, a, b]) => `<div class="${Firm.stage(st, now) === k ? 'on' : ''}"><b>${n}</b>${b ? `${ms(a)} – ${ms(b)}` : 'od ' + ms(a)}<br>ZUS ${zl(fm.get(a > now ? a : now > b && b ? b : now).zus)}</div>`).join('')}</div>` : ''}
    ${firmBook()}
    <section class="panel"><div class="head"><h2>Na rękę przez 3 lata</h2></div>${chart('firma', { label: 'Kwota na rękę z firmy', xs: ch, series: [{ name: 'na rękę', v: ch.map(q => fm.get(q).net), c: 'var(--acc)', area: true }, { name: 'faktury netto', v: ch.map(q => fm.get(q).rev), c: 'var(--c3)' }] })}<div class="leg"><span><i style="background:var(--acc)"></i>na rękę</span><span><i style="background:var(--c3)"></i>faktury netto</span></div></section>
    <div class="two"><div class="rows">
      <section class="panel"><h2>Która forma podatku</h2><p class="sm mut">Na rękę przez najbliższe 12 miesięcy, przy Twoich umowach i kosztach.</p><div class="bars">${forms.map(([k, n, v]) => bar(n + (k === f.form ? ' (Twoja)' : ''), zl(v), v / forms[0][2] * 100, k === f.form ? 'var(--acc)' : 'var(--c1)')).join('')}</div><p class="sm mut">Bez wspólnego rozliczenia, ulg i IKZE. Stawkę ryczałtu potwierdź z księgową, zależy od PKWiU.</p></section></div>
    <div class="rows">${cond}${bigL && il < bigL ? `<section class="panel"><h2>Wyższy limit IKZE</h2><p>Prowadząc firmę, możesz wpłacić na IKZE w ${M.year(c.start)} do <b>${nfi.format(bigL)} zł</b>. W aplikacji masz ${nfi.format(il)}.</p><div>${act('ikzefirm', 'Ustaw limity dla firm')}</div></section>` : ''}
      <section class="panel"><h2>Stawki</h2><p class="sm mut">Zdrowotna na ryczałcie na 2027 to prognoza. Popraw ją, gdy GUS poda dane w styczniu.</p><div class="scroll"><table><thead><tr><th></th>${ys.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>${RT.map(([k, n]) => `<tr><td style="white-space:normal">${n}</td>${ys.map(y => `<td>${inp(`firm.rates.${y}.${k}`, { t: 'opt', ph: nfi.format(Firm.rates(f, y)[k]), l: `${n} ${y}` })}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section></div></div>`;
  },

  majatek(c) {
    const kinds = [...new Set(['Zwroty', 'Zmienna wartość', ...S.receivables.map(r => r.kind)])];
    const all = c.all + c.ret + c.oki, js = jarSum(), rest = c.all - c.nowEnd - js, h = Object.entries(S.history).filter(([m, q]) => m < c.start && q.all != null).sort().at(-1), ch = h ? c.all + c.ret - (+h[1].all || 0) - (+h[1].ret || 0) : 0, ed = ui.ed;
    const P = [['Wolne pieniądze', c.nowEnd, 'var(--acc)'], ['W skarbonkach', js, 'var(--c1)'], ['Inne konta', rest, 'var(--c3)'], ['Emerytalne', c.ret, 'var(--c2)'], ['OKI', c.oki, 'var(--c4)']].filter(q => Math.abs(q[1]) > .5), tot = sum(P.filter(q => q[1] > 0), q => q[1]) || 1;
    const hero = `<section class="hero panel"><div class="hmain"><h1><span class="mut">Majątek razem</span> <span class="big nw">${zl(all)}</span></h1>${h ? `<span class="mut">${ch < 0 ? 'mniej' : 'więcej'} o <b class="nw">${zl(Math.abs(ch))}</b> niż na koniec: ${mn(h[0])}</span>` : ''}</div>
      <div class="segb" aria-hidden="true">${P.filter(q => q[1] > 0).map(([, v, col]) => `<i style="--w:${(v / tot * 100).toFixed(2)};--c:${col}"></i>`).join('')}</div><div class="segl">${P.map(([n, v, col]) => `<div><i style="--c:${col}"></i><span>${n}</span><b class="nw">${zl(v)}</b></div>`).join('')}</div>${c.pend > .5 ? `<p class="mut">Na kontach poza skarbonkami masz teraz <b class="nw">${zl(c.nowEnd - c.pend)}</b>. Reszta wolnych pieniędzy, <span class="nw">${zl(c.pend)}</span>, jeszcze nie wpłynęła${payName() ? `: ${esc(payName())}${c.recv > .5 ? ' i do odebrania' : ''}` : ''}.</p>` : ''}</section>`;
    const row = (p, a, i, sub, amt, more, cls) => ed ? `<div class="li ${cls}">${txt(p + '.name')}${amt}${more}${UP(p, i)}${X(p, a.name)}</div>` : `<div class="li acv">${mono({ shop: a.name })}<span>${esc(a.name)}${sub ? `<small class="mut">${sub}</small>` : ''}</span>${amt}</div>`;
    const accs = `<section class="panel"><div class="head"><h2>Konta</h2>${act('add', 'Dodaj konto', { 'data-v': 'account' }, 'gh')}</div>${ed ? '<p class="mut">Przełącznik: czy konto liczy się do wolnych pieniędzy. W kwotę możesz wpisać działanie, np. 72000+500.</p>' : ''}
      <div class="list">${S.accounts.map((a, i) => { const p = `accounts.#${a.id}`; return row(p, a, i, [a.link ? 'z listy do odebrania' : Engine.payAcc(a) ? (q => !(+a.amt > .5) ? 'wszystko już wpłynęło' : !q && payIn().some(x => x.a === a) ? 'wpłynęło, czeka na rozliczenie' : 'jeszcze nie wpłynęło' + (q ? ': ' + esc(q) : ''))(payDays(Engine.payMonth(a, c.start))) : '', a.until ? 'lokata do ' + dg(a.until) + ' ' + a.until.slice(0, 4) : '', a.now ? '' : 'nie liczę do wolnych'].filter(Boolean).join(', '), a.link ? `<span class="r nw" style="padding-right:12px">${n0(Engine.accAmt(S, a))}</span>` : inp(p + '.amt', { l: 'Kwota ' + a.name }), sw(p + '.now', 'Licz do wolnych pieniędzy'), 'acc'); }).join('')}</div></section>`;
    const rets = `<section class="panel"><div class="head"><h2>Emerytalne</h2>${act('add', 'Dodaj', { 'data-v': 'ret' }, 'gh')}</div><div class="list">${S.retirement.accounts.map((a, i) => { const p = `retirement.accounts.#${a.id}`; return row(p, a, i, '', inp(p + '.amt', { l: 'Kwota ' + a.name }), '', 'acc3'); }).join('')}</div></section>`;
    const lok = depPanel();
    const zRow = () => { const z = zSumUp(receipts()), M1 = zMan(), W1 = z.W.filter(g => !zRec(g.k)); return `<div class="ib"><span><b>Zwroty: ${zl(sum(M1, r => +r.amt || 0))}</b><small>${M1.length} ${plur(M1.length, 'wpis', 'wpisy', 'wpisów')}${W1.length ? `, z zakupów jeszcze ${W1.length} na ${zl(sum(W1, g => g.z.w))} poza majątkiem` : ''}</small></span>${act('dlg', 'Pokaż', { 'data-v': 'zwr' })}</div>`; };
    const recs = `<section class="panel recs"><div class="head"><h2>Do odebrania</h2><b class="nw">${zl(c.recv)}</b></div>${zRow()}${kinds.filter(k => k !== 'Zwroty').map(k => `<div><div class="row sp"><h3>${esc(k)}</h3>${act('add', 'Dodaj', { 'data-v': 'rec', 'data-g': k }, 'gh')}</div><div class="list">${S.receivables.filter(r => r.kind === k).map(r => { const p = `receivables.#${r.id}`; return `<div class="li rec">${txt(p + '.name')}${inp(p + '.amt', { l: 'Kwota ' + r.name })}${act('dlg', 'Na konto', { 'data-v': 'back', 'data-i': r.id })}${X(p, r.name)}</div>`; }).join('') || '<p class="mut">Nic tu nie czeka.</p>'}</div></div>`).join('')}</section>`;
    return `<div class="wyd mjt mj${ed ? ' ed' : ''}"><div class="w2">${hero}<div class="row wact">${act('mjed', ed ? 'Gotowe' : 'Edytuj listę', { 'aria-pressed': String(!!ed) })}${act('dlg', 'Zamknij miesiąc', { 'data-v': 'close' })}</div>${payNotes()}${accs}${WIDE.matches ? `<div class="two">${rets}${lok}</div>` : rets}</div><div class="w1">${recs}${WIDE.matches ? '' : lok}</div></div>`;
  },

  kredyt(c) {
    const add = act('add', 'Dodaj kredyt', { 'data-v': 'loan' });
    if (!c.loans.length) return `<div class="head"><h1>Kredyt</h1>${add}</div><p class="mut">Nie masz wpisanego kredytu.</p>`;
    const l = c.loans[Math.min(ui.loan, c.loans.length - 1)], L = l.L, p = `loans.#${L.id}`, ys = {};
    l.rows.forEach(r => (ys[M.year(r.m)] ||= []).push(r));
    const cz = n => [Math.floor(n / 12) && `${Math.floor(n / 12)} ${plur(Math.floor(n / 12), 'rok', 'lata', 'lat')}`, n % 12 && `${n % 12} mies.`].filter(Boolean).join(' i '), ov = L.over?.steps || [], rt = L.rates || [];
    const home = L.auto && today() <= L.buy;
    return `${c.loans.length > 1 ? seg('loan', c.loans.map((q, i) => [i, q.L.name]), Math.min(ui.loan, c.loans.length - 1)) : ''}
    ${home ? homePanel(l, p) + `<section class="panel"><h2>Kredyt</h2>${[['Pierwsza rata', mn(L.first)], ['Ostatnia rata', l.last ? mn(l.last) : 'poza planem'], ['Odsetki razem', zl(l.int)], ...(l.saved ? [['Nadpłaty oszczędzą', zl(l.saved)]] : [])].map(([t, v]) => `<div class="kzr"><span class="mut">${t}</span><b class="nw">${v}</b></div>`).join('')}</section>` : vhero(`${esc(L.name)}: ostatnia rata`, l.last ? mn(l.last) : 'poza planem', l.sooner > 0 ? `${cz(l.sooner)} wcześniej dzięki nadpłatom` : 'bez nadpłat', [pf('Rata', nf2.format(l.pay) + ' zł', 'od: ' + mn(L.first)), pf('Odsetki razem', zl(l.int), 'bez nadpłat ' + zl(l.intBase)), pf('Oszczędzasz', zl(l.saved), 'na odsetkach'), pf('Nadpłaty', zl(l.over), 'przez cały okres')])}
    <section class="panel"><div class="leg"><span><i style="background:var(--acc)"></i>z nadpłatami</span><span><i style="background:var(--c3)"></i>bez nadpłat</span></div>${chart('dlug', { label: 'Zadłużenie z nadpłatami i bez', xs: l.base.map(r => r.m), series: [{ name: 'z nadpłatami', v: l.base.map((r, i) => l.rows[i]?.debt ?? (i === l.rows.length ? 0 : null)), c: 'var(--acc)', area: true }, { name: 'bez nadpłat', v: l.base.map(r => r.debt), c: 'var(--c3)' }] })}</section>
    <div class="fg">${fold('ko', 'Nadpłaty', `${ov.length ? n0(ov.at(-1).amt) + ' zł co miesiąc' : 'brak'}${ov.length > 1 ? `, ${ov.length} ${plur(ov.length, 'próg', 'progi', 'progów')}` : ''}${L.over?.to ? ', do: ' + mn(L.over.to) : ''}`, () => `${steps(p + '.over', L.over)}${F('Ostatnia nadpłata', mf(p + '.over.to', 'Ostatnia nadpłata', 'bez końca'))}${own(p + '.over', L.over)}`)}
    ${fold('kr', 'Oprocentowanie', rt.length ? `${nf2.format(rt.at(-1).amt)}%${rt.length > 1 ? `, ${rt.length} ${plur(rt.length, 'stopa', 'stopy', 'stóp')}` : ''}` : 'brak', () => `<p class="mut">Dodaj zmianę, gdy kończy się stała stopa. Rata przeliczy się od tego miesiąca.</p>${steps(p, L, 'rates', '%')}`)}
    ${fold('kw', 'Warunki kredytu', `${n0(L.amount)} zł na ${L.term} mies., wkład ${n0(L.down || 0)} zł`, () => `<div class="form">${F('Nazwa', txt(p + '.name'))}${home ? '' : F('Kwota kredytu', inp(p + '.amount'))}${F('Okres (miesiące)', inp(p + '.term'))}${F('Pierwsza rata', mf(p + '.first', 'Pierwsza rata'))}${home ? '' : `${F('Wkład własny', inp(p + '.down'))}${F('Koszty zakupu', inp(p + '.costs'))}${F('Miesiąc zakupu', mf(p + '.buy', 'Miesiąc zakupu'))}`}${S.jars.length ? jarPick(L, p) : ''}${F('Nadpłata', sel(p + '.mode', [['okres', 'skraca okres'], ['rata', 'zmniejsza ratę']], 'Co robi nadpłata'))}${F('Grupa w budżecie', sel(p + '.grp', S.groups.filter(g => g.type === 'out').map(g => [g.id, g.name]), 'Grupa'))}</div><div>${act('delloan', 'Usuń kredyt', { 'data-v': L.id }, 'gh')}</div>`)}</div>
    ${versusPanel(l)}
    <section class="panel"><h2>Harmonogram</h2><p class="sm mut">Rozwiń rok, żeby nadpłacić konkretny miesiąc inaczej.</p><div class="scroll"><table><thead><tr><th>Okres</th><th>Odsetki</th><th class="hide">Kapitał</th><th>Nadpłata</th><th>Zostaje</th></tr></thead><tbody>${Object.entries(ys).map(([y, rs]) => `<tr data-a="open" data-v="${y}"><td>${act('open', `${ui.open === y ? '▾' : '▸'} ${y}`, { 'data-v': y, 'aria-expanded': String(ui.open === y) }, 'ln')}</td><td>${n0(sum(rs, r => r.int))}</td><td class="hide">${n0(sum(rs, r => r.cap))}</td><td>${n0(sum(rs, r => r.over))}</td><td><b>${n0(rs.at(-1).left)}</b></td></tr>${ui.open === y ? rs.map(r => `<tr><td class="mut">${MS[M.mon(r.m) - 1]}</td><td>${nf2.format(r.int)}</td><td class="hide">${nf2.format(r.cap)}</td><td>${inp(`${p}.over.ov.${r.m}`, { v: nfi.format(r.over), t: 'opt', l: 'Nadpłata ' + mn(r.m) })}</td><td>${n0(r.left)}</td></tr>`).join('') : ''}`).join('')}</tbody></table></div></section><div>${add}</div>`;
  },

  emerytura(c) {
    const ys = [...new Set(c.rows.map(r => M.year(r.m)))], y = ys[0], dec = q => c.rows.filter(r => M.year(r.m) === q).at(-1).retBal;
    const pr = k => { const L = Engine.limit(S, y, k), w = c.limSum[y + k] || 0; return bar(`${k.toUpperCase()} ${y}: ${n0(w)} z ${L == null ? '—' : n0(L)}`, L == null ? '' : w > L ? 'ponad limit o ' + n0(w - L) : 'zostało ' + n0(L - w), L ? w / L * 100 : 0, w > L ? 'var(--bad)' : 'var(--acc)'); };
    const lim = (q, k) => { const L = Engine.limit(S, q, k); return `<td>${inp(`retirement.limits.${q}.${k}`, { t: 'opt', l: `Limit ${k.toUpperCase()} ${q}`, ph: L == null ? '' : nfi.format(k === 'ikze' && S.settings.ikzeFirm ? L / 1.5 : L) })}</td>`; };
    const paid = (q, k) => { const L = Engine.limit(S, q, k), w = c.limSum[q + k] || 0, ov = L != null && w > L; return `<td class="${ov ? 'bad' : ''}">${n0(w)}${ov ? `<small style="display:block">ponad limit o ${n0(w - L)}</small>` : ''}</td>`; }, YS = ui.retall ? ys : ys.slice(0, 5);
    return `${vhero(`Na kontach emerytalnych, ${mn(c.end)}`, zl(c.last.retBal), +S.settings.retRate ? `Z zyskiem ${nfi.format(S.settings.retRate)}% rocznie, zmienisz go w Ustawieniach.` : 'Same wpłaty, bez zysków. Zysk ustawisz w Ustawieniach.', [pf('Teraz', zl(c.ret)), pf('Koniec ' + y, zl(dec(y)))])}
    <section class="panel"><h2>Limity w tym roku</h2><div class="bars">${pr('ikze')}${pr('ike')}</div><label class="sw">${sw('settings.ikzeFirm', 'Wyższy limit IKZE')}Prowadzę firmę: limit IKZE wyższy o połowę</label>${S.streams.some(x => x.lim) ? `<div class="row">${S.streams.filter(x => x.lim).map(x => act('stream', 'Wpłaty ' + esc(x.name), { 'data-v': x.id })).join('')}</div>` : ''}</section>
    <section class="panel">${chart('emer', { label: 'Stan kont emerytalnych', xs: c.rows.map(r => r.m), series: [{ name: 'na kontach', v: c.rows.map(r => r.retBal), c: 'var(--acc)', area: true }] })}</section>
    <section class="panel"><h2>Rok po roku</h2><table class="yr"><thead><tr><th>Rok</th><th>IKZE</th><th>IKE</th><th>Na kontach</th></tr></thead><tbody>${YS.map(q => `<tr><td>${q}</td>${paid(q, 'ikze')}${paid(q, 'ike')}<td><b>${n0(dec(q))}</b></td></tr>`).join('')}</tbody></table>${ys.length > 5 ? `<div>${act('retall', ui.retall ? 'Zwiń' : `Pokaż wszystkie lata (${ys.length})`, { 'aria-expanded': String(!!ui.retall) })}</div>` : ''}</section>
    ${fold('rl', 'Limity na kolejne lata', 'Wpisz, gdy je ogłoszą', () => `<p class="mut">Szary limit jest przepisany z poprzedniego roku.${S.settings.ikzeFirm ? ' Przy IKZE wpisuj limit podstawowy, połowę doliczam sam.' : ''}</p><table class="yr"><thead><tr><th>Rok</th><th>IKZE</th><th>IKE</th></tr></thead><tbody>${ys.map(q => `<tr><td>${q}</td>${lim(q, 'ikze')}${lim(q, 'ike')}</tr>`).join('')}</tbody></table>`)}${S.settings.hide.includes('oki') ? '' : `<section class="panel"><div class="row sp"><span><b>OKI, konto bez podatku Belki</b><small class="mut" style="display:block">${c.oki ? 'masz tam ' + zl(c.oki) : 'sprawdź, czy Ci się opłaci'}</small></span>${act('go', 'Otwórz', { 'data-v': 'oki' })}</div></section>`}`;
  },

  suplementy(c) {
    const D = Engine.dayCost, who = [...new Set(S.supplements.map(x => x.who))], tot = f => sum(S.supplements.filter(f), D) * 30;
    const line = x => { const p = `supplements.#${x.id}`, pi = x.pen && penInfo(x), d = pi ? pi.all * pi.it : x.dose > 0 ? Math.floor(x.pack / x.dose) : 0, op = !!ui.sop[x.id], e = !x.off && supEnd(x), n = e ? daysTo(e) : 0; return `<div class="su${op ? ' on' : ''}"><div class="sul"><span class="sw1"><input type="checkbox" id="s-${x.id}" data-a="sup" data-v="${x.id}"${x.off ? '' : ' checked'} aria-label="${esc(x.name)}: biorę"></span><button type="button" data-a="supop" data-v="${x.id}" aria-expanded="${op}"><span>${esc(x.name)}<small>${[x.firm && esc(x.firm), pi && x.mg > 0 && mgs(x.mg), pi && e && pi.next && `następna ${pi.next === iso() ? 'dziś' : dg(pi.next)}`, e ? `<span class="${n < 8 ? 'bad' : ''}">${n < 0 ? 'skończyło się' : 'skończy się'} ${supLeft(x)}</span>` : `starcza na ${d} ${plur(d, 'dzień', 'dni', 'dni')}`].filter(Boolean).join(', ')}</small></span><span class="r nw"><b>${nf2.format(D(x) * 30)} zł</b></span></button></div>${op ? `<div class="sud">${pi ? penBox(x, p) : `<div class="form">${F('Nazwa', txt(p + '.name'))}${F('Firma', txt(p + '.firm', 'Firma'))}</div><div class="form f3">${F('Opakowanie', inp(p + '.pack', { l: 'Opakowanie' }))}${F('Dziennie', inp(p + '.dose', { l: 'Porcja dziennie' }))}${F('Cena', inp(p + '.price', { l: 'Cena' }))}</div>${x.off ? '' : supLine(x, p)}`}<div>${act('del', 'Usuń', { 'data-p': p, 'aria-label': 'Usuń ' + x.name }, 'gh')}</div></div>` : ''}</div>`; };
    const next = S.supplements.filter(x => !x.off && supEnd(x)).sort((a, b) => supEnd(a) < supEnd(b) ? -1 : 1)[0];
    const off = S.supplements.filter(x => x.off);
    const run = S.supplements.filter(x => !x.off);
    return `${vhero('Suplementy na miesiąc', nf2.format(c.supl) + ' zł', next ? `${daysTo(supEnd(next)) < 0 ? 'Do kupienia' : 'Najszybciej skończy się'}: <b>${esc(next.name)}</b>, ${daysTo(supEnd(next)) < 0 ? 'koniec był ' : ''}${supLeft(next)}.` : 'Kliknij suplement i wpisz, kiedy go otwierasz, a policzę, kiedy się skończy.', [pf('Bierzesz', String(run.length)), pf('Na przerwie', String(off.length), off.length ? nf2.format(tot(x => x.off)) + ' zł na miesiąc' : ''), pf('Na rok', zl(c.supl * 12))])}
    ${penSup() ? '' : ozStr() ? `<div class="note"><span><b>${esc(ozStr().name)} może być tutaj.</b><small class="mut" style="display:block">Policzę dawki z pena i kiedy kupić następny.</small></span>${act('penadd', 'Przenieś')}</div>` : `<div>${act('penadd', 'Dodaj pen z dawkami')}</div>`}
    ${ai && FIN ? `<div>${pick('sup', ui.reading === 'sup' ? 'Czytam…' : 'Dodaj ze zdjęcia', 'image/*')}</div>` : ''}
    ${who.map(w => { const its = S.supplements.filter(x => x.who === w && !x.off); return `<section class="panel"><div class="head"><div class="row"><input data-a="who" data-v="${esc(w)}" id="w-${esc(w)}" value="${esc(w)}" aria-label="Nazwa listy" style="width:170px;font-weight:600"><span class="mut">${nf2.format(tot(x => x.who === w && !x.off))} zł / 30 dni</span></div>${act('add', 'Dodaj', { 'data-v': 'sup', 'data-g': w })}</div><div class="sus">${its.length ? its.map(line).join('') : '<p class="mut">Wszystko na przerwie.</p>'}</div></section>`; }).join('')}
    ${off.length ? `<section class="panel"><div class="head"><h2>Na przerwie</h2><span class="mut">gdyby wróciły: +${nf2.format(tot(x => x.off))} zł</span></div><div class="sus">${off.map(line).join('')}</div></section>` : ''}
    <div>${act('add', 'Nowa lista', { 'data-v': 'sup', 'data-g': 'Nowa lista ' + (who.length + 1) })}</div>`;
  },

  symulacja(c) {
    const q = ui.sim, d = Engine.compute(S, q), sl = (k, l, a, b, s, u) => `<div class="f"><span class="row sp"><span>${l}</span><b id="v-${k}">${(q[k] || 0) > 0 ? '+' : ''}${nfi.format(q[k] || 0)}${u}</b></span><input type="range" id="sim-${k}" data-sim="${k}" min="${a}" max="${b}" step="${s}" value="${q[k] || 0}" aria-label="${l}"></div>`;
    const si = (k, l) => F(l, `<input class="n" inputmode="decimal" id="sim-${k}" data-sim="${k}" value="${q[k] ? nfi.format(q[k]) : ''}" placeholder="0" aria-label="${l}">`);
    const rows = [['Najniższe saldo', c.min.bal, d.min.bal, x => zl(x)], ['Saldo za 5 lat', (c.rows[60] || c.last).bal, (d.rows[60] || d.last).bal, x => zl(x)], ['Saldo na koniec planu', c.last.bal, d.last.bal, x => zl(x)], ...(c.loans.length ? [['Odsetki od kredytu', sum(c.loans, l => l.int), sum(d.loans, l => l.int), x => zl(x), 1]] : [])];
    const a = cut(c.rows), b = cut(d.rows), on = Object.values(q).some(v => v), lp = x => x.loans.map(l => l.last).filter(Boolean).sort().at(-1) || '', lc = lp(c), ld = lp(d);
    const diff = d.min.bal - c.min.bal, bad = d.min.bal < 0, more = [q.gapFrom && 'przerwa', q.cut && 'umowa', q.onceM && 'jednorazowo'].filter(Boolean);
    const hero = !on ? vhero('Co jeśli…', 'bez zmian', `Zmień przychód, wydatki albo kredyt i zobacz, ile zostanie. Teraz w najgorszym miesiącu masz ${zl(c.min.bal)}.`) : bad ? vhero('Zabraknie pieniędzy', mn(d.rows.find(r => r.bal < 0).m), `Najniższe saldo: ${zl(d.min.bal)}, w planie ${zl(c.min.bal)}.`, [], 1) : vhero('W najgorszym miesiącu zostanie', zl(d.min.bal), `${mn(d.min.m)}. ${Math.abs(diff) < 1 ? 'Tyle samo co w planie.' : `To ${zl(Math.abs(diff))} ${diff < 0 ? 'mniej' : 'więcej'} niż w planie.`}`);
    return `${hero}
    <div class="simg"><section class="panel sims"><div class="head"><h2>Zmień</h2>${act('simreset', 'Wyzeruj', { disabled: !on }, 'gh')}</div>${sl('inc', 'Przychód', -50, 50, 1, '%')}${sl('exp', 'Wydatki bez kredytu', -50, 100, 1, '%')}${c.loans.length ? sl('over', 'Dodatkowa nadpłata co miesiąc', 0, 5000, 100, ' zł') + sl('rate', 'Oprocentowanie', -3, 5, .1, ' p.p.') : ''}
      <div>${act('fold', `${ui.fold.sm ? '▴' : '▾'} Przerwa w pracy, duży wydatek${more.length ? ` (${more.join(', ')})` : ''}`, { 'data-v': 'sm', 'aria-expanded': String(!!ui.fold.sm) }, 'gh')}</div>${ui.fold.sm ? `<div class="form">${F('Bez zarobków od', mf('sim:gapFrom', 'Bez zarobków od', 'bez przerwy', q.gapFrom || ''))}${si('gapLen', 'Przez ile miesięcy')}${lkB2b() ? F('Kończy się umowa', `<select id="sim-cut" data-simcut="1" data-v="${esc(q.cut || '')}" aria-label="Umowa">${opt('', 'żadna', q.cut || '')}${S.contracts.map(k => opt(k.id, k.name, q.cut || '')).join('')}</select>`) + F('Od miesiąca', mf('sim:cutM', 'Od miesiąca', 'nie dotyczy', q.cutM || '')) : ''}${F('Jednorazowo w', mf('sim:onceM', 'Jednorazowo', 'nie dotyczy', q.onceM || ''))}${si('once', 'Kwota (minus to wydatek)')}</div>` : ''}</section>
    <div class="simr"><section class="panel"><div class="head"><div class="leg"><span><i style="background:var(--mut)"></i>plan</span><span><i style="background:var(--acc)"></i>po zmianach</span></div>${seg('range', RANGES, ui.range || '60')}</div>${chart('sim', { label: 'Plan i symulacja', xs: a.map(r => r.m), series: [{ name: 'plan', v: a.map(r => r.bal), c: 'var(--mut)', dash: true }, { name: 'po zmianach', v: b.map(r => r.bal), c: bad ? 'var(--bad)' : 'var(--acc)', area: true }] })}</section>
<section class="panel"><h2>Różnica</h2><table><thead><tr><th></th><th class="hide">Plan</th><th>Po zmianach</th><th>Różnica</th></tr></thead><tbody>${rows.map(([l, x, y, f, inv]) => `<tr><td style="white-space:normal">${l}</td><td class="hide">${f(x)}</td><td><b>${f(y)}</b></td><td class="${(inv ? x - y : y - x) < -1 ? 'bad' : ''}">${Math.abs(y - x) < 1 ? '0' : sg(y - x)}</td></tr>`).join('')}${c.loans.length ? `<tr><td>Ostatnia rata</td><td class="hide">${lc ? ms(lc) : '—'}</td><td><b>${ld ? ms(ld) : '—'}</b></td><td>${lc && ld && M.diff(lc, ld) ? sg(M.diff(lc, ld)) + ' mies.' : '0'}</td></tr>` : ''}</tbody></table></section>
    <section class="panel"><h2>Zapisane warianty</h2><div class="row" style="flex-wrap:nowrap"><input id="simname" data-ui="simName" value="${esc(ui.simName)}" placeholder="np. Zmiana pracy" aria-label="Nazwa wariantu">${act('simsave', 'Zapisz', { disabled: !on }, 'pri')}</div><div class="list">${S.scenarios.map(z => `<div class="li" style="grid-template-columns:minmax(0,1fr) auto 44px"><span>${esc(z.name)}</span>${act('simload', 'Wczytaj', { 'data-v': z.id })}${X(`scenarios.#${z.id}`, z.name)}</div>`).join('')}</div><p class="sm mut">Symulacja niczego nie zmienia w planie.</p></section></div></div>`;
  },

  ustawienia() {
    const s = S.settings, t = tiles(), p = 'settings.';
    const T = { wyglad: 'Wygląd', start: 'Start', plan: 'Plan', wydatki: 'Wydatki i paragony', przyp: 'Przypomnienia', dane: 'Dane' }, on = T[ui.st] ? ui.st : 'wyglad', vs = Object.entries(VIEWS).filter(q => q[0] !== 'wiecej');
    const order = (all, cur, a, name) => `<div class="list">${cur.filter(k => all[k]).map((k, i) => `<div class="li" style="grid-template-columns:44px minmax(0,1fr) 44px"><input type="checkbox" checked data-a="${a}" data-v="${k}" id="${a}-${k}" aria-label="${name(k)}"><span>${name(k)}</span>${act(a + 'up', '↑', { 'data-v': k, 'aria-label': 'Wyżej', disabled: !i }, 'gh ic')}</div>`).join('')}${Object.keys(all).filter(k => !cur.includes(k)).map(k => `<div class="li" style="grid-template-columns:44px minmax(0,1fr)"><input type="checkbox" data-a="${a}" data-v="${k}" id="${a}-${k}" aria-label="${name(k)}"><span class="mut">${name(k)}</span></div>`).join('')}</div>`;
    const B = {
      wyglad: () => `<section class="panel"><div class="form">${F('Nazwa aplikacji', txt(p + 'name'))}${F('Otwieraj na', sel(p + 'home', vs, 'Widok startowy'))}</div><h3>Motyw</h3><div class="chips skins">${SKINS.map(([k, n, a, b]) => `<button type="button" data-a="skin" data-v="${k}" aria-pressed="${skinMode() === k}"><i style="background:${a};--c:${b}"></i>${n}</button>`).join('')}</div><div class="row">${F('Własny kolor akcentu', `<input type="color" id="acc" data-b="settings.accent" data-t="text" value="${esc(s.accent || (SKINS.find(q => q[0] === skinOf()) )[3])}" aria-label="Kolor akcentu">`)}${s.accent ? act('accent0', 'Wróć do koloru motywu', {}, 'gh') : ''}</div></section>
        <section class="panel"><h2>Czytelność</h2><div class="form">${F('Wielkość tekstu', sel(p + 'fs', [['m', 'mniejszy'], ['', 'normalny'], ['d', 'większy']], 'Wielkość tekstu'))}${F('Odstępy', sel(p + 'den', [['', 'normalne'], ['z', 'ciasne']], 'Odstępy'))}</div></section>
        <section class="panel"><h2>Widoczne zakładki</h2><p class="sm mut">Ukryta zakładka znika z menu, dane zostają.</p><div class="chips">${vs.filter(q => q[0] !== 'ustawienia' && !NAV[q[0]]).map(([k, n]) => act('vhide', n, { 'data-v': k, 'aria-pressed': String(!s.hide.includes(k)) })).join('')}</div></section>`,
      start: () => `<div class="two"><section class="panel"><h2>Sekcje na Starcie</h2>${order(PANELS, panels(), 'panel', k => PANELS[k])}</section><section class="panel"><h2>Liczby</h2>${order(TILES, t, 'tile', k => TILES[k][0])}${F('Wybrany rok', inp(p + 'tileYear', { v: +s.tileYear || 2030, l: 'Wybrany rok' }))}</section></div>`,
      plan: () => `<div class="two"><section class="panel"><h2>Plan</h2><div class="form">${F('Pierwszy miesiąc', mf(p + 'start', 'Pierwszy miesiąc'))}${F('Ostatni miesiąc', mf(p + 'end', 'Ostatni miesiąc'))}${F('Zaokrąglanie salda', sel(p + 'round', [[100, 'do setek w dół'], [10, 'do dziesiątek w dół'], [0, 'bez zaokrąglania']], 'Zaokrąglanie'))}${F('Poduszka – ostrzegaj poniżej', inp(p + 'cushion'))}</div><label class="sw">${sw(p + 'fromActual', 'Licz od faktycznego salda')}Po wpisaniu faktycznego salda licz dalej od niego</label></section>
        <section class="panel"><h2>Założenia na lata</h2><p class="sm mut">Zero oznacza brak wpływu, jak w Twoim arkuszu.</p><div class="form">${F('Podwyżka co rok (%)', inp(p + 'raise'))}${F('Wydatki rosną co rok (%)', inp(p + 'infl'))}${F('Odsetki od gotówki (% rocznie)', inp(p + 'cashRate'))}${F('Zysk kont emerytalnych (% rocznie)', inp(p + 'retRate'))}</div></section></div>`,
      wydatki: () => `<div class="two"><section class="panel"><h2>Wydatki</h2><div class="form">${F('Ostrzegaj, gdy zużyte (%)', inp(p + 'warnAt'))}${F('Domyślna kategoria zakupów', `<select id="i-rccat" data-b="settings.rcCat" data-t="text" data-v="${esc(rcDef())}" aria-label="Domyślna kategoria">${rcCats().map(q => opt(q.id, q.name, rcDef())).join('')}</select>`)}</div><label class="sw">${sw(p + 'rcLearn', 'Zapamiętuj kategorie')}Zapamiętuj, do czego przypisuję produkty i sklepy</label><label class="sw">${sw('settings.small', 'Drobne zakupy razem')}Częste drobne zakupy w jednym sklepie pokazuj jako jeden wiersz</label>${S.rules.length ? `<div class="row"><span class="mut">Zapamiętane produkty i sklepy: ${S.rules.filter(q => q.n[0] !== '#').length}</span>${act('rules0', 'Zapomnij wszystkie', {}, 'gh')}</div>` : ''}</section>
        ${ownPanel()}${termPanel()}${FIN ? aiPanel() : ''}<section class="panel"><h2>Skąd wziąć paragony</h2><div class="list"><div class="li"><span><b>Biedronka</b><br><span class="mut">Aplikacja Biedronka, e-paragon, pobierz JSON (najdokładniej) albo PDF.</span></span></div><div class="li"><span><b>Żabka</b><br><span class="mut">Żappka, e-paragon, zapisz JSON albo PDF.</span></span></div><div class="li"><span><b>Kaufland</b><br><span class="mut">Zapisz paragon z aplikacji jako PDF. ${FIN ? '' : 'Czytam go bez Claude.'}</span></span></div><div class="li"><span><b>Lidl i reszta</b><br><span class="mut">Zrzut ekranu z aplikacji albo zdjęcie. Możesz wybrać kilka naraz.</span></span></div></div>${FIN ? `<p class="sm mut">${ai ? 'E-paragony czyta samo urządzenie, a zdjęcia Gemini.' : 'Wszystko czyta samo urządzenie, pliki nigdzie nie są wysyłane.'} Na Androidzie możesz też w aplikacji sklepu wybrać „Udostępnij” i wskazać Finanse.</p>` : `<p class="sm mut">Zdjęcia i nieznane PDF-y czyta Claude w ramach Twojego konta. Wyciągi z banku czyta sama aplikacja. Numery kont i PESEL nie są zapisywane. Przy wyciągach, plikach JSON i Kauflandzie Claude tylko rozdziela nowe produkty i sklepy na kategorie. Same pliki nie są zapisywane, zostają sklep, data i pozycje.</p>`}</section></div>`,
      przyp: () => `<section class="panel"><h2>Co pokazywać na liście</h2><label class="sw">${sw(p + 'remZus', 'ZUS, podatek i VAT')}Terminy ZUS, podatku i VAT</label><label class="sw">${sw(p + 'remInv', 'Faktury')}Wystawienie faktury dla każdej umowy</label><p class="sm mut">Rachunki włączysz lub wyłączysz przy każdej pozycji w Budżecie. Własne przypomnienia dodasz na liście „Do zrobienia”.</p></section>`,
      dane: () => `${FIN ? FIN.panel() + (FIN.lock?.() || '') : ''}${kontPanel()}${kopPanel()}<section class="panel"><h2>Kopia w pliku i eksport</h2><p class="mut">Dane zapisują się same i są dostępne na każdym urządzeniu, na którym zalogujesz się do ${FIN ? 'aplikacji' : 'Claude'}.</p><div class="row">${dl ? act('json', 'Pobierz kopię', {}, 'pri') + act('csv', 'Plan do Excela (CSV)') + act('csvtx', 'Wydatki do Excela (CSV)') : '<span class="sm mut">Pobieranie plików jest tu niedostępne.</span>'}</div>${F('Wczytaj kopię (.json)', '<input type="file" id="file" accept=".json,application/json">')}<p class="sm mut">Wczytanie zastępuje obecne dane. Możesz to cofnąć strzałką u góry.</p></section>`
    };
    const TS = { wyglad: 'motyw, wielkość tekstu, widoczne zakładki', start: 'co pokazywać na pierwszym ekranie', plan: 'miesiące, poduszka, założenia na lata', wydatki: 'zasady sklepów, zwroty, Gemini', przyp: 'terminy i powiadomienia', dane: 'konto, blokada, kopie' };
    if (!WIDE.matches) return T[ui.st] ? `<div class="stb">${act('stab', '‹ Ustawienia', { 'data-v': '' }, 'gh')}</div><h1>${T[on]}</h1>${B[on]()}` : `<h1>Ustawienia</h1><section class="panel more">${Object.entries(T).map(([k, t]) => `<button type="button" data-a="stab" data-v="${k}"><span>${t}<small>${TS[k]}</small></span></button>`).join('')}</section>`;
    return `<h1>Ustawienia</h1>${seg('stab', Object.entries(T), on)}${B[on]()}`;
  },
  wiecej: c => {
    const m = M.add(today() > c.start ? today() : c.start, 1), sp = S.supplements.filter(x => !x.off), T = { zapytaj: 'np. ile poszło na kawę od października', firma: S.contracts.length ? `<span class="nw">${zl(c.firm.get(m).net)}</span> na rękę w ${ml(m).split(' ')[0]}` : 'umowy, ZUS, podatek i VAT', suplementy: sp.length ? `<span class="nw">${zl(sum(sp, Engine.dayCost) * 30)}</span> na miesiąc` : 'co bierzesz i kiedy się skończy', ustawienia: 'wygląd, zasady, kopie' };
    return `<h1>Więcej</h1><section class="panel more">${NAV.wiecej[1].filter(shown('')).map(k => `<a href="#${k}">${ico(k)}<span>${VIEWS[k]}<small>${T[k]}</small></span></a>`).join('')}</section>`;
  }
};

// ---------- wydatki i lista miesiąca ----------
const txs = m => S.tx[m] || [];
const spent = (m, id) => sum(txs(m).filter(x => x.cat === id), x => x.amt);
// plan dowolnego miesiąca, także już zamkniętego
function planRow(m) {
  const c = calc(); if (c.byM[m]) return c.byM[m];
  c.extra ||= {};
  return c.extra[m] ||= Engine.compute({ ...S, settings: { ...S.settings, base: c.base, start: m, end: m } }).rows[0];
}
// miesiące sprzed początku planu: kwoty biorę z pierwszego miesiąca planu, bo wcześniejszych nikt nie wpisał
const odM = m => `od ${GEN[M.mon(m) - 1]} ${M.year(m)}`, planB = () => S.settings.base || calc().start, planOld = m => m < planB();
function planRef(m) {
  const r = planRow(m); if (!planOld(m)) return r; const c = calc(); c.ref ||= {}; if (c.ref[m]) return c.ref[m];
  const B = planRow(planB()), v = { ...r.v }; let out = r.out, ret = r.ret;
  for (const i of c.items) if (i.type !== 'in' && !i.loan && !i.jar && !(v[i.id] > 0) && i.x?.ov?.[m] == null && !i.x?.months?.length && !i.x?.big && B.v[i.id] > 0) { v[i.id] = B.v[i.id]; if (i.type === 'ret') ret += v[i.id]; else out += v[i.id]; }
  return c.ref[m] = { ...r, v, out, ret };
}
// dlaczego pozycja nie ma kwoty w tym miesiącu
const noPlan = (i, m) => { const q = calc().rows.slice(0, 60).find(q => q.m > m && q.v[i.id] > 0); return q ? `w planie ${odM(q.m)}` : 'bez planu'; };
const planSay = m => planOld(m) ? `<p class="mut plo">Plan masz ${odM(planB())}, więc ten miesiąc porównuję z tamtymi kwotami.</p>` : '';
const item = id => calc().items.find(i => i.id === id);
const catName = id => id ? item(id)?.name || 'Poza planem' : 'Poza planem';
// „codzienne” wydatki zapisuje się na bieżąco, reszta to rachunki do odhaczenia
const daily = i => !i.loan && i.type === 'out' && !(i.x.todo ?? !(i.x.link === 'supl' || /^(jedzenie|inne)/i.test(i.x.name)));

function spentNow(m) { const r = planRef(m); return { p: sum(calc().items.filter(i => i.type !== 'in' && !i.jar), i => r.v[i.id]), s: sum(txs(m).filter(x => !jarTx(x)), x => x.amt) }; }
const TONES = ['#a8e08f', '#ff9f91', '#ffd479', '#9fc3ff', '#d9b3ff', '#8fe0d6', '#ffb87a', '#f5a8cf'];
const BRAND = { zabka: 0, kaufland: 1, biedronka: 2, lidl: 3, auchan: 6, carrefour: 5, castorama: 4 };
// własna nazwa sklepu tylko do wyświetlania; w danych zostaje ta z banku, żeby dopasowanie dalej działało
const shKey = n => '@' + R.norm(Bank.shop(n || '')), shn = n => n && S.settings.nz?.[shKey(n)] || (/^(transakcja [\d ]+[.,]\d\d |https?:|(blik - )?p[łl]atno[śs][ćc] (w internecie|blik))/i.test(n || '') ? plc(n)?.n || Bank.shop(n) : plc(n)?.n || n);
// sklep z bazy polskich sieci; przelew do osoby nie jest sklepem
const plc = n => n && !person(n) ? Slownik.place(Bank.shop(n)) : null;
const MICO = { gastro: ['#ffb87a', 'M4 11h16v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM9 7V4M12 7V3M15 7V4'], transport: ['#7dd3fc', 'M5 16l2-6h10l2 6v4h-2v-2H7v2H5zM7.5 15.5h.6M15.9 15.5h.6'], paliwo: ['#fb923c', 'M6 4h8v16H6zM14 9h2l2 2v6a1.5 1.5 0 0 1-3 0v-4h-1M8 7h4v3H8z'], wyjazdy: ['#93c5fd', 'M3 16l18-5-4-3-6 2-4-4-2 1 3 4-5 2zM4 20h16'], 'siłownia': ['#86efac', 'M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12'], fryzjer: ['#f9a8d4', 'M6 6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 13a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 9.5L19 18M8 14.5L19 6'], bill: ['#94a3b8', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'] };
const mono = x => {
  const n = (shn(x.shop) || x.note || catName(x.cat)).trim(), fd = Bank.fold(n);
  if (BRAND[fd] == null) {
    const mk = x.chk?.startsWith('pay:') ? 'bill' : x.shop && isEat(x.shop) ? 'gastro' : x.shop ? mshopK(x.shop) : '';
    const ic = MICO[mk] || (mk && KI[mk]);
    if (ic) return `<i class="mono" style="--c:${ic[0]}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${ic[1]}"/></svg></i>`;
  }
  const h = [...fd].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
  return `<i class="mono" style="--c:${TONES[BRAND[fd] ?? ((h ^ h >>> 9) >>> 0) % TONES.length]}" aria-hidden="true">${esc([...n][0]?.toUpperCase() || '?')}</i>`;
};
// komputer: lista po lewej, szczegóły i stan budżetu stale po prawej
const WIDE = matchMedia('(min-width:1000px)'), TAB = matchMedia('(min-width:1240px)'); for (const q of [WIDE, TAB]) q.addEventListener('change', () => ready && render());
// miesiąc między strzałkami, ten sam pasek we Wpisach i w Podsumowaniu
// ---------- wybrany okres: { a, b, n } albo nic, czyli jeden miesiąc (Wpisy) lub cały czas (Zakupy) ----------
const OKP = () => { const t = today(), y = t.slice(0, 4), back = n => ({ a: M.add(t, 1 - n) + '-01', b: iso(), n: `Ostatnie ${n} ${n < 5 ? 'miesiące' : 'miesięcy'}` }), lo = Object.keys(S.tx).filter(m => txs(m).length).sort()[0] || t, yr = v => ({ a: v + '-01-01', b: String(v) === y ? iso() : v + '-12-31', n: 'Rok ' + v }); return { m3: back(3), m6: back(6), m12: back(12), y: yr(y), ...(lo.slice(0, 4) < y ? { y1: yr(+y - 1) } : {}), all: { a: lo + '-01', b: iso(), n: 'Cały czas' } }; };
const okIn = (d, r) => !r || d >= r.a && d <= r.b, okSpan = r => `${dg(r.a)}${r.a.slice(0, 4) !== r.b.slice(0, 4) ? ' ' + r.a.slice(0, 4) : ''} – ${dg(r.b)} ${r.b.slice(0, 4)}`, okLab = r => r ? r.n || okSpan(r) : 'Cały czas', okBtn = f => act('okres', esc(okLab(ui[f])), { 'data-f': f, 'aria-label': 'Okres: ' + okLab(ui[f]) }, 'okb');
const simBtn = () => S.settings.hide.includes('symulacja') ? '' : act('go', 'Co jeśli', { 'data-v': 'symulacja' }, 'gh');
const okMons = r => { const L = []; for (let m = r.a.slice(0, 7); m <= r.b.slice(0, 7); m = M.add(m, 1)) L.push(m); return L; };
// w wielu miesiącach nie ma jednego planu, więc pokazuję sumy, średnią i miesiące obok siebie
function rangePanel(r) {
  const X = okMons(r).flatMap(m => txs(m)).filter(x => okIn(x.d, r)), all = sum(X, x => x.amt), days = Math.round((pd(r.b) - pd(r.a)) / 864e5) + 1, by = {}, mo = {}; for (const x of X) { const c = txCat(x); by[c] = (by[c] || 0) + x.amt; const m = x.d.slice(0, 7); mo[m] = (mo[m] || 0) + x.amt; }
  const L = Object.entries(by).filter(q => q[1] > .5).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...L.map(q => q[1])), N = okMons(r), mm = Math.max(1, ...Object.values(mo));
  return `<section class="panel wsum"><div><p class="mut">Wydane</p><p class="wbig nw">${zl(all)}</p>${days > 45 ? `<p class="mut">średnio ${zl(all / (days / 30.44))} na miesiąc</p>` : ''}</div>${L.length ? `<div class="bars">${L.map(([c, v]) => bar(`<b>${esc(c ? catName(c) : 'Poza planem')}</b>`, `<b>${n0(v)}</b>`, v / mx * 100, c ? 'var(--c1)' : 'var(--c4)', `data-a="wcat" data-v="${esc(c)}" aria-pressed="${ui.wc === c && !ui.wk}"`) + (c && c === rcDef() ? subBars(X, c) : '')).join('')}</div>` : '<p class="mut">W tym okresie nic nie ma.</p>'}</section>${N.length > 1 && all ? `<section class="panel"><h2>Miesiąc po miesiącu</h2><div class="bars">${N.reverse().slice(0, 36).map(m => bar(cap(mn(m)), n0(mo[m] || 0), (mo[m] || 0) / mm * 100, 'var(--c2)', `data-a="wm" data-v="${m}"`)).join('')}</div></section>` : ''}`;
}
// sklep, do którego chodzisz często i po drobiazgi, zajmuje na liście jeden wiersz
function smallG(L) {
  if (S.settings.small === false) return [[], L]; const G = {}; for (const z of L) if (z[0].shop && !z[0].fx) (G[shn(z[0].shop)] ||= []).push(z);
  const N = Object.entries(G).map(([n, A0]) => [n, A0.filter(z => z[0].amt <= 30), A0.length]).filter(q => q[1].length >= 4 && q[1].length >= q[2] * .75).sort((a, b) => sum(b[1], z => z[0].amt) - sum(a[1], z => z[0].amt)), no = new Set(N.flatMap(q => q[1])); return [N, L.filter(z => !no.has(z))];
}
const smallRows = N => !N.length ? '' : `<h3><span>Drobne zakupy</span><span class="nw">${nf2.format(sum(N, q => sum(q[1], z => z[0].amt)))} zł</span></h3><div class="card list">${N.map(([n, V]) => { const op = ui.sm === n, a = sum(V, z => z[0].amt); return `<button type="button" class="li smg" data-a="smg" data-v="${esc(n)}" aria-expanded="${op}">${mono(V[0][0])}<span>${esc(n)}<small>${V.length} ${plur(V.length, 'wizyta', 'wizyty', 'wizyt')}, średnio ${zl(a / V.length)}</small></span><b class="nw">${nf2.format(a)} zł</b></button>${op ? `<div class="smv">${V.slice(0, 60).map(([x, m]) => txRow(x, m, 1, '', 0)).join('')}${V.length > 60 ? `<p class="mut">i ${V.length - 60} starszych</p>` : ''}</div>` : ''}`; }).join('')}</div>`;
const monthNav = (m, lo, hi, ok) => `<div class="mnav">${act('wm', '‹', { 'data-v': M.add(m, -1), 'aria-label': 'Poprzedni miesiąc', disabled: m <= lo }, 'ic')}<h1>${ok ? act('okres', cap(mn(m)), { 'data-f': 'pr', 'aria-label': `${cap(mn(m))}, wybierz okres` }, 'okb') : cap(mn(m))}</h1>${act('wm', '›', { 'data-v': M.add(m, 1), 'aria-label': 'Następny miesiąc', disabled: m >= hi }, 'ic')}</div>`;
const txCat = x => item(x.cat) ? x.cat : '', txHit = (x, q) => Insights.fold([x.shop, shn(x.shop), x.note, x.who, catName(x.cat), nfi.format(x.amt), nf2.format(x.amt)].filter(Boolean).join(' ')).includes(q) || !!x.it?.some(l => lHit(l, q));
// szukam po nazwie z kasy i po czytelnej; na listach pokazuję czytelną
const lNice = l => l.w || l.rest || ui.rcr ? { n: l.n, b: '', z: '' } : Slownik.nice(l.n), lHit = (l, q) => Insights.fold(l.n).includes(q) || !l.w && Insights.fold(Slownik.nice(l.n).n).includes(q);
const WD = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'], dayName = d => d === iso() ? 'Dziś' : d === addD(iso(), -1) ? 'Wczoraj' : `${cap(WD[pd(d).getDay()])}, ${dg(d)}${d.slice(0, 4) !== iso().slice(0, 4) ? ' ' + d.slice(0, 4) : ''}`;
// paragon rozbity na kategorie pokazuję jako jeden wiersz; po kliknięciu widać części
function joinTx(L) {
  const G = new Map(); for (const z of L) { const k = z[0].rid ? z[1] + z[0].rid : z[0]; G.has(k) ? G.get(k).push(z) : G.set(k, [z]); }
  return [...G.values()].map(P => { if (P.length < 2) return P[0]; const X = P.map(z => z[0]).sort((a, b) => b.amt - a.amt), all = f => R.r2(sum(X, f)); return [{ ...X[0], amt: all(x => x.amt), it: X.flatMap(x => x.it || []), ...(X.some(x => x.full != null) ? { full: all(gross) } : {}), ...(X.some(x => x.zw) ? { zw: all(x => x.zw || 0) } : {}), ...(X.some(x => x.zf) ? { zf: all(x => x.zf || 0) } : {}), ...(X[0].fx ? { fx: fxG(X) } : {}), cats: [...new Set(X.map(x => catName(x.cat)))].join(', ') }, P[0][1]]; });
}
const txGo = (x, m) => x.cats ? `data-a="rcp" data-v="${esc(x.rid)}"` : `data-a="txedit" data-v="${esc(x.id)}" data-m="${m}"`;
const byDay = (L, days, q, tab) => days.map(d => { const D1 = L.filter(z => z[0].d === d); return `<h3><span>${dayName(d)}</span><span class="nw">${nf2.format(sum(D1, z => z[0].amt))} zł</span></h3><div class="card list">${D1.map(([x, m]) => txRow(x, m, 0, q, tab)).join('')}</div>`; }).join('');
// na komputerze wpis jest wierszem tabeli: sklep, kategoria, co było najdroższe, kwota
const what = (L, n = 3) => { const T = [...new Set(L.filter(l => !/^kaucja/i.test(l.n) && !BAG.test(pinfo(l.n).t)).sort((a, b) => b.a - a.a).map(l => pinfo(l.n).t || l.n))]; return T.slice(0, n).join(', ') + (T.length > n ? ` +${T.length - n}` : ''); };
function txRow(x, m, day, q, tab) { const f = q && x.it?.filter(l => lHit(l, q));
  const badges = [x.zw ? `<span class="txb good">zwrot ${esc(nf2.format(x.zw))}</span>` : '', x.zf ? `<span class="txb warn">zamrożone ${esc(nf2.format(x.zf))}</span>` : '', x.full ? `<span class="txb">Twoja część z ${esc(nf2.format(x.full))}</span>` : '', x.pr || x.it?.some(l => l.pr) ? '<span class="txb">prezent</span>' : ''].filter(Boolean).join('');
  if (tab) {
    const det = esc([junkTag(x), f?.length ? f.slice(0, 3).map(l => `${lNice(l).n} ${nf2.format(l.a)}`).join(', ') : x.it ? what(x.it) : '', x.shop ? x.note : '', fxT(x.fx)].filter(Boolean).join(' · '));
    return `<button type="button" class="li tab" ${txGo(x, m)}>${mono(x)}<span>${esc(shn(x.shop) || x.note || catName(x.cat))}</span><span class="mut">${esc(x.cats || (x.shop || x.note ? catName(x.cat) : ''))}</span><span class="mut">${badges}${det}</span><b class="nw">${nf2.format(x.amt)} zł</b></button>`;
  }
  const w = x.it ? what(x.it, 2) || `${x.it.length} ${plur(x.it.length, 'produkt', 'produkty', 'produktów')}` : '';
  const sub = esc([day ? `${+x.d.slice(8)} ${MS[+x.d.slice(5, 7) - 1]}` : '', x.cats || ((x.shop || x.note) && !(w && x.cat === rcDef()) ? catName(x.cat) : ''), junkTag(x), x.shop ? x.note : '', f?.length ? f.slice(0, 2).map(l => `${lNice(l).n} ${nf2.format(l.a)}`).join(', ') : w, fxT(x.fx)].filter(Boolean).join(' · '));
  return `<button type="button" class="li" ${txGo(x, m)}>${mono(x)}<span>${esc(shn(x.shop) || x.note || catName(x.cat))}${badges || sub ? `<small>${badges}${sub}</small>` : ''}</span><b class="nw">${nf2.format(x.amt)} zł</b></button>`; }
function lastPanel() {
  const L = joinTx([today(), M.add(today(), -1)].flatMap(m => txs(m).map(x => [x, m]))).sort((a, b) => a[0].d < b[0].d ? 1 : -1).slice(0, WIDE.matches ? 8 : 5);
  return `<section class="feedl"><div class="head"><h2>Ostatnie wydatki</h2>${act('go', 'Wszystkie', { 'data-v': 'wydatki' }, 'gh')}</div>${L.length ? `<div class="txs"><div class="card list">${L.map(([x, m]) => txRow(x, m, 1, '', 0)).join('')}</div></div>` : '<p class="mut">Jeszcze nic nie zapisane.</p>'}</section>`;
}
// ile zostało na życie: plan minus wydane i minus rachunki, które jeszcze nie przyszły
// ta sama liczba na Starcie, we Wpisach i w Podsumowaniu: plan minus wydane minus rachunki, które czekają
const billSay = q => `razem z ${zl(q.bills)} na rachunki, które czekają`;
// opłata jest zapłacona, gdy odhaczona ręcznie albo gdy z banku przyszła podobna kwota; przejazd za 9 zł to nie bilet za 250 zł
const billOk = (T, id, a) => T.some(x => x.chk === 'pay:' + id && !x.bid) || (L => L.length > 0 && !(a > 0 && sum(L, gross) < a * .4))(T.filter(x => x.cat === id));
function leftNow() {
  const m = today(), r = planRef(m), T = txs(m), q = spentNow(m), bills = sum(calc().items.filter(i => i.type !== 'in' && !i.jar && !daily(i) && r.v[i.id] > 0 && !billOk(T, i.id, r.v[i.id])), i => r.v[i.id]);
  return { ...q, bills, free: q.p - q.s - bills, days: dim(m) - new Date().getDate() + 1 };
}
// wydane od poniedziałku i w całym zeszłym tygodniu
function weekNow() {
  const a = addD(iso(), -((new Date().getDay() + 6) % 7)), b = addD(a, -7), L = [today(), M.add(today(), -1)].flatMap(txs);
  return [sum(L.filter(x => x.d >= a && x.d <= iso()), x => x.amt), sum(L.filter(x => x.d >= b && x.d < a), x => x.amt)];
}
function nextPanel() {
  const m = today(), nx = M.add(m, 1), N = dim(m) - new Date().getDate() < 10 ? todos(nx).filter(q => !q.ok && q.amt > 0) : [];
  return todoPanel(m, 3, N.length ? `<button type="button" class="nxt" data-a="nextm" data-v="${nx}"><span>W ${ml(nx).split(' ')[0]}<small>${N.length} ${plur(N.length, 'opłata', 'opłaty', 'opłat')} z planu</small></span><b class="nw">ok. ${zl(sum(N, q => q.amt))}</b></button>` : '');
}
// zakupy z paragonów w kilku grupach zamiast jednego „Jedzenia”; udział z rachunku dzielonego liczę proporcjonalnie
const BASIC = new Set(['mięso i ryby', 'nabiał i jajka', 'warzywa i owoce', 'pieczywo', 'suche i przyprawy']);
const tShop = /media ?expert|rtv ?euro|euro ?(rtv|net)|x-?kom|morele|komputronik|media ?markt|neonet|\bispot|cortland|samsung/, lKind = l => ownOf(l.n)?.k || (l.w ? (KI[l.k] ? l.k : 'inne') : (Slownik.tech(l.n) ? 'elektronika' : Slownik.kind(l.n)) || (KI[l.k] ? l.k : 'inne')), lGrp = l => { if (l.pr) return 'Prezenty'; const t = l.w ? '' : pinfo(l.n).t; if (BAG.test(t) || /^(kaucja|puszka zwrotna|torba)/i.test(l.n)) return 'Kaucje i torby'; const k = lKind(l); return BASIC.has(k) ? 'Zwykłe zakupy' : t === 'napój energetyczny' ? 'Napoje energetyczne' : k === 'napoje' ? 'Inne napoje' : cap(k); };
const gross = x => x.full ?? R.r2(x.amt + (x.zw || 0) + (x.zf || 0)), gKey = x => x.rid || x.id;
// zakup bez paragonu w piekarni to pieczywo, w barze jedzenie na mieście; w zwykłym sklepie nie wiadomo
const NOIT = 'Bez paragonu', noK = x => plc(x.shop)?.k || (isEat(x.shop) ? 'gastro' : undefined), KSERV = { 'opłaty': 'Opłaty bankowe', 'siłownia': 'Siłownia', raty: 'Raty', fryzjer: 'Fryzjer i kosmetyczka', darowizny: 'Zbiórki i darowizny', 'usługi': 'Usługi', ubezpieczenia: 'Ubezpieczenia', transport: 'Transport', paliwo: 'Paliwo', wyjazdy: 'Wyjazdy' }, noG = x => { const k = noK(x); return { pieczywo: 'Zwykłe zakupy', gastro: 'Jedzenie na mieście', ...KSERV }[k] || (KI[k] ? cap(k) : NOIT); };
// ten sam wydatek liczony po miejscu zakupu
const PLN = ['Supermarkety', 'Żabka', 'Restauracje i bary', 'Piekarnie i cukiernie', 'Zakupy w internecie', 'Inne sklepy'], MARK = /biedronk|\blidl|kaufland|auchan|carrefour|\bdino\b|\bnetto\b|\baldi\b|stokrotk|lewiatan|\b(euro)?spar\b|intermarch|leclerc|polomarket|\btopaz|\bmila\b|spolem|delikatesy centrum|\bmakro\b|selgros/;
const plG = x => { const f = Insights.fold(shn(x.shop) || ''), k = noK(x); return /^zabka/.test(f) ? 'Żabka' : k === 'gastro' ? 'Restauracje i bary' : k === 'pieczywo' || k === 'słodycze i przekąski' ? 'Piekarnie i cukiernie' : MARK.test(f) ? 'Supermarkety' : WEB.test(x.shop || '') || x.gm || /^(fv|gm|al):/.test(x.xid || '') || /\.(pl|com|eu)$/.test(f) || Bank.shop(x.shop || '') === Bank.NONAME ? 'Zakupy w internecie' : 'Inne sklepy'; };
const whereL = X => { const o = {}, n = {}; for (const x of X) { const g = plG(x); o[g] = (o[g] || 0) + x.amt; (n[g] ||= new Set()).add(gKey(x)); } return Object.entries(o).filter(q => q[1] >= .5).sort((a, b) => b[1] - a[1]).map(q => [...q, n[q[0]].size]); };
const part = (x, g) => { if (PLN.includes(g)) return plG(x) === g ? x : null; if (!x.it?.length) return g === noG(x) ? x : null; const L = x.it.filter(l => !l.z), it = L.filter(l => lGrp(l) === g), all = sum(L, l => l.a); return it.length ? { ...x, it, amt: R.r2(sum(it, l => l.a) * (all ? x.amt / all : 1)) } : null; };
function kindSum(m, cat) {
  const o = {}, b = {}; for (const x of Array.isArray(m) ? m : txs(m)) if (txCat(x) === cat) { if (!x.it?.length) { const g = noG(x); o[g] = (o[g] || 0) + x.amt; if (g === 'Zwykłe zakupy') b.pieczywo = (b.pieczywo || 0) + x.amt; continue; } const V = x.it.filter(l => !l.z), all = sum(V, l => l.a), f = all ? x.amt / all : 1; for (const l of V) { const g = lGrp(l), k = lKind(l); o[g] = (o[g] || 0) + l.a * f; if (g === 'Zwykłe zakupy') b[k] = (b[k] || 0) + l.a * f; } }
  return [o, b];
}
function kinds(m, cat) {
  const [o, b] = kindSum(m, cat), L = Object.entries(o).filter(q => q[1] >= .5).sort((x, y) => (x[0] === NOIT) - (y[0] === NOIT) || y[1] - x[1]); return L.filter(q => q[0] !== NOIT).length > 2 ? { L, b: Object.entries(b).sort((x, y) => y[1] - x[1]) } : null;
}
// ---------- zbędne wydatki: śmieciowe jedzenie (0-3), alkohol, dowozy, opłaty bankowe, loterie i zakłady ----------
const JG = ['Słodycze', 'Chipsy i słone', 'Napoje gazowane i energetyki', 'Fast food i pizza', 'Alkohol', 'Dowozy jedzenia', 'Opłaty bankowe', 'Lotto i zakłady'], JT = { baton: 0, czekolada: 0, 'ptasie mleczko': 0, wafelki: 0, 'ciasto i ciastka': 0, cukierki: 0, pralinki: 0, 'żelki': 0, lody: 0, deser: 0, 'krem do smarowania': 0, 'kanapka mleczna': 0, chipsy: 1, chrupki: 1, 'krakersy i paluszki': 1, cola: 2, 'napój gazowany': 2, 'napój energetyczny': 2, pizza: 3, burger: 3, nuggetsy: 3 };
const FASTW = /mcdonald|\bkfc\b|burger|kebab|kebap|\bkeb\b|doner|popeyes|pizz|subway|pasibus|taco bell|north fish|max premium|hot ?dog|telepizza|food ?truck/, FITW = /protein|proteinow|high pro|hipro|\bbialk/;
const DOWOZ = /\bglovo|\bwolt\b|\bpyszne|uber ?\*? ?eats|bolt ?\.?food/, ALK = /\b(wodk[ai]|whisky|whiskey|bourbon|\brum\b|\bgin\b|tequil\w*|likier\w*|aperol|campari|jagermeister|jager|koniak|brandy|szampan\w*|nalewk\w*|soplica|zubrowka|wermut|martini|zoladkowa)\b/, ALK0 = /0[,. ]0 ?%?|bezalk|alkoholfr|\bfree|cydrfree|karmi/, ALKS = /\balkohol|monopolow|\bduzy ben\b/;
const HAZ = /\blotto\b|totalizator|\bfortuna (pl|online)|bukmach|\bsts\b|betclic|superbet|betfan|\blvbet|totolotek|\betoto\b/;
const shopJ = (x, f) => HAZ.test(f) ? 7 : DOWOZ.test(f) || DOWOZ.test(Insights.fold(x.shop || '')) ? 5 : f === 'oplaty bankowe' && !isBelka(x) ? 6 : isEat(x.shop) && FASTW.test(f) ? 3 : !x.it?.length && ALKS.test(f) ? 4 : null;
const junkG = l => { if (!(l.a > 0) || l.z || l.pr || l.w && !FOODK.has(l.k)) return null; const f = Insights.fold(l.n); if ((S.settings.jno || []).includes(f)) return null; const t = pinfo(l.n).t || Slownik.type(l.n), g = JT[t]; if (/^(piwo|wino|cydr)$/.test(t) || !t && ALK.test(f)) return ALK0.test(f) ? null : 4; if (g != null) return g === 0 && FITW.test(f) ? null : g; return lKind(l) === 'słodycze i przekąski' && /lindt|kinder|milka|wedel|haribo|slodycz|krowk|chalw|paczk|drozdzowk/.test(f) ? 0 : null; };
let jkC = {}; function junkX(x) {
  if (jkC.p !== S.prod || jkC.s !== S.settings || jkC.r !== S.rules || jkC.i !== S.inc) jkC = { p: S.prod, s: S.settings, r: S.rules, i: S.inc, m: new WeakMap() }; let v = jkC.m.get(x); if (v) return v; v = [];
  if (!x.pr && x.amt > 0) { const shop = Insights.fold(shn(x.shop) || ''); const sj = shopJ(x, shop); if (sj != null) { if (!(S.settings.jno || []).includes('@' + shop)) v.push({ g: sj, a: x.amt, n: shn(x.shop), k: '@' + shop }); } else if (x.it?.length) { const L = x.it.filter(l => !l.z), all = sum(L, l => l.a), f = all > 0 ? x.amt / all : 1; for (const l of L) { const g = junkG(l); if (g != null) v.push({ g, a: l.a * f, n: lNice(l).n, k: Insights.fold(l.n), z: g === 2 && /zero|light|bez cukru/i.test(l.n) }); } } }
  jkC.m.set(x, v); return v;
}
const junkSum = x => sum(junkX(x).filter(q => q.g < 4), q => q.a), junkTag = x => { const a = junkSum(x), b = x.it?.length ? sum(junkX(x).filter(q => q.g === 4), q => q.a) : 0; return [a >= 5 ? `śmieciowe ${n0(a)} zł` : '', b >= 5 ? `alkohol ${n0(b)} zł` : ''].filter(Boolean).join(', '); }, junkM = m => sum(txs(m), x => sum(junkX(x), q => q.a)), junkAv = m => { const V = Array.from({ length: 5 }, (_, i) => junkM(M.add(m, i - 5))).filter(v => v > 0).slice(-3); return V.length ? sum(V, v => v) / V.length : 0; }, junkNo = m => sum(txs(m).filter(x => !x.it?.length && !x.pr && (Bank.food(Bank.shop(x.shop || '')) || MARK.test(Insights.fold(x.shop || '')))), x => x.amt);
function junkPanel(m) {
  const T = txs(m), L = T.flatMap(junkX), tot = sum(L, q => q.a), miss = junkNo(m); if (tot < 1) return '';
  const G = JG.map((n, i) => { const Q = L.filter(q => q.g === i), P = {}; for (const q of Q) { const o = P[q.k] ||= { n: q.n, k: q.k, a: 0, c: 0 }; o.a += q.a; o.c++; } return { n, i, a: sum(Q, q => q.a), z: sum(Q.filter(q => q.z), q => q.a), P: Object.values(P).sort((a, b) => b.a - a.a) }; }).filter(g => g.a >= .5).sort((a, b) => b.a - a.a), mx = G[0]?.a || 1;
  const ms = Array.from({ length: 6 }, (_, i) => M.add(m, i - 5)).filter(q => txs(q).length), V = ms.map(q => [q, junkM(q)]), av = junkAv(m), jf = sum(L.filter(q => q.g < 4), q => q.a), top = Math.max(1, ...V.map(q => q[1])), food = sum(T.filter(x => x.cat === rcDef() || x.cat && x.cat === eatC()), x => x.amt);
  return `<section class="panel" id="junk"><div class="head"><h2>Zbędne wydatki</h2><b class="nw">${zl(tot)}</b></div>${av ? `<p>Zwykle ${zl(av)} miesięcznie.</p>` : ''}
  ${[['Śmieciowe jedzenie', G.filter(g => g.i < 4)], ['Pozostałe', G.filter(g => g.i > 3)]].map(([h, Q], i) => !Q.length ? '' : `<div class="row sp jkh"><h3>${h}${!i && food > jf ? ` <small class="mut">${Math.round(jf / food * 100)}% wydatków na jedzenie</small>` : ''}</h3><b class="nw">${zl(sum(Q, g => g.a))}</b></div>
  <div class="bars">${Q.map(g => bar(`${g.n}${g.i === 2 && g.z ? `<small>w tym bez cukru ${n0(g.z)}</small>` : ''}`, n0(g.a), g.a / mx * 100, 'var(--c4)', `data-a="jk" data-v="${g.i}" aria-expanded="${ui.jk === g.i}"`) + (ui.jk === g.i ? `<div class="kgr jkl">${g.P.slice(0, ui.jkm ? 60 : 8).map(q => `<div class="row sp"><span>${esc(q.n)}${q.c > 1 ? `<small class="mut"> ${q.c} razy</small>` : ''}</span><span class="row"><b class="nw">${nf2.format(q.a)}</b>${act('jkno', 'Nie licz', { 'data-v': q.k }, 'gh')}</span></div>`).join('')}${g.P.length > 8 ? act('jkm', ui.jkm ? 'Pokaż mniej' : `Pokaż wszystkie (${g.P.length})`, {}, 'gh') : ''}</div>` : '')).join('')}</div>`).join('')}
  ${miss >= 20 ? `<p>Do tego ${zl(miss)} w sklepach bez paragonu. Nie wiem, co tam było.</p>` : ''}
  ${V.length > 1 ? `<h3>Ostatnie miesiące</h3><div class="bars">${V.map(([q, v]) => bar(cap(mn(q)), n0(v), v / top * 100, q === m ? 'var(--acc)' : 'var(--c1)')).join('')}</div>` : ''}
  ${S.settings.jno?.length ? `<div>${act('jkall', `Licz znowu pominięte (${S.settings.jno.length})`, {}, 'gh')}</div>` : ''}</section>`;
}
// rozbicie kategorii pod paskiem: co kupujesz albo gdzie (gdzie tylko dla jedzenia)
function subBars(m, c) {
  const z = kinds(m, c), W = c === rcDef() ? whereL((Array.isArray(m) ? m : txs(m)).filter(x => txCat(x) === c)) : [], two = z && W.length > 1, g = W.length > 1 && (!z || ui.gdz); if (!z && !g) return '';
  const L = g ? W : z.L, mx = L.reduce((a, q) => Math.max(a, q[1]), 1), all = ui.fold.jd || L.length < 7, V = all ? L : L.slice(0, 5);
  return `<div class="kgr">${two ? seg('gdz', [['', 'Co'], ['1', 'Gdzie']], ui.gdz ? '1' : '') : ''}${V.map(([k, a, n]) => bar(`${esc(k)}${g ? `<small>${n} ${plur(n, 'zakup', 'zakupy', 'zakupów')}, średnio ${zl(a / n)}</small>` : k === 'Zwykłe zakupy' ? `<small>${z.b.slice(0, 3).map(([k, v]) => `${esc(k)} ${n0(v)}`).join(', ')}</small>` : ''}`, n0(a), a / mx * 100, 'var(--c2)', `data-a="wkind" data-v="${esc(k)}" data-c="${esc(c)}" aria-pressed="${ui.wk === k && ui.wc === c}"`)).join('')}${L.length < 7 ? '' : act('fold', all ? 'Pokaż mniej' : `Pokaż resztę (${L.length - 5})`, { 'data-v': 'jd', 'aria-expanded': String(all) }, 'gh')}</div>`;
}
// te same grupy przez kilka miesięcy; trwający miesiąc nie wchodzi do średniej, bo zaniżałby ją
function kindMonths(m) {
  const n = +ui.kmn || (WIDE.matches ? 6 : 3), now = today(), ms1 = Array.from({ length: n }, (_, i) => M.add(m, i - n + 1)).filter(q => txs(q).length); if (Object.keys(S.tx).filter(q => S.tx[q].length).length < 2 || !ms1.length) return '';
  const full = ms1.filter(q => q !== now), F1 = full.length ? full : ms1, mean = f => sum(F1, f) / F1.length, T = Object.fromEntries(ms1.map(q => { const o = {}; for (const x of txs(q)) { const k = txCat(x); o[k] = (o[k] || 0) + x.amt; } return [q, o]; }));
  const cell = (v, q, k, g) => `<td${q === now ? ' class="now"' : ''}>${v >= .5 ? act('kmgo', n0(v), { 'data-m': q, 'data-c': k, 'data-g': g }, 'ln') : '<span class="mut">–</span>'}</td>`, row = (name, f, k, g) => `<tr class="${g ? 'sub' : 'cat'}"><th scope="row">${esc(name)}</th>${ms1.map(q => cell(f(q), q, k, g)).join('')}<td class="avg">${n0(mean(f))}</td></tr>`;
  const cats = [...new Set(ms1.flatMap(q => Object.keys(T[q])))].map(k => [k, q => T[q][k] || 0]).sort((a, b) => (a[0] === '') - (b[0] === '') || sum(ms1, b[1]) - sum(ms1, a[1])), body = cats.map(([k, f]) => { const K = Object.fromEntries(ms1.map(q => [q, kindSum(q, k)[0]])), G = ms1.some(q => kinds(q, k)) ? [...new Set(ms1.flatMap(q => Object.keys(K[q])))].map(g => [g, q => K[q][g] || 0]).filter(([, h]) => ms1.some(q => h(q) >= .5)).sort((a, b) => (a[0] === NOIT) - (b[0] === NOIT) || sum(ms1, b[1]) - sum(ms1, a[1])) : [];
    return row(k === '' ? 'Poza planem' : catName(k), f, k, '') + G.map(([g, h]) => row(g, h, k, g)).join(''); }).join(''), tot = q => sum(Object.values(T[q]), v => v);
  return `<section class="panel" id="kmonths"><div class="head"><h2>Miesiąc po miesiącu</h2>${seg('kmn', [[3, '3 mies.'], [6, '6 mies.'], [12, '12 mies.']], n)}</div><div class="scroll"><table class="kmt"><thead><tr><th></th>${ms1.map(q => `<th${q === now ? ' class="now"' : ''}>${MS[M.mon(q) - 1]}${M.mon(q) === 1 || q === ms1[0] && M.year(q) !== M.year(now) ? `<small>${M.year(q)}</small>` : ''}</th>`).join('')}<th>Średnio</th></tr></thead><tbody>${body}<tr class="sumr"><th scope="row">Razem</th>${ms1.map(q => `<td${q === now ? ' class="now"' : ''}>${n0(tot(q))}</td>`).join('')}<td class="avg">${n0(mean(tot))}</td></tr></tbody></table></div><p class="mut">Kliknij kwotę, żeby zobaczyć, co to było.${full.length && full.length < ms1.length ? ` Średnia bez bieżącego miesiąca, bo jeszcze trwa.` : ''}</p></section>`;
}
function spendPanel(m) {
  const r = planRef(m), now = today(), known = new Set(calc().items.map(i => i.id));
  const rows = calc().items.filter(i => i.type !== 'in' && !i.jar).map(i => ({ i, p: r.v[i.id] || 0, s: spent(m, i.id) })).filter(q => (q.p > 0 || q.s) && !jarCat(q.i.id, m)).sort((a, b) => daily(b.i) - daily(a.i) || (b.s > 0) - (a.s > 0) || b.p - a.p);
  const off = sum(txs(m).filter(x => !known.has(x.cat)), x => x.amt), left = m === now ? dim(m) - new Date().getDate() + 1 : 0, tp = sum(rows, q => q.p), JG = txs(m).reduce((o, x) => { const j = jarTx(x); if (j) (o[j] ||= { a: 0, c: x.cat }).a += x.amt; return o; }, {}), jr = sum(Object.values(JG), q => q.a), ts = sum(txs(m), x => x.amt) - jr, ln = m === now ? leftNow() : { free: tp - ts, bills: 0 }, over = ln.free < -.5;
  const say = ({ i, p, s }) => s > p + .5 ? `<span class="bad">${n0(s - p)} ponad plan</span>` : `zostało ${n0(p - s)}${left > 1 && daily(i) && !i.x.link && !i.x.kd && p - s >= left ? `, po ${n0(Math.floor((p - s) / left))} dziennie` : ''}`;
  const use = rows.filter(q => q.s || daily(q.i)), rest = rows.length - use.length, shown = ui.spAll || !use.length ? rows : use, pick = k => `data-a="wcat" data-v="${esc(k)}" aria-pressed="${ui.wc === k && !ui.wk}"`;
  const sub = q => subBars(m, q.i.id);
  const open = WIDE.matches || ui.wo, fz = sum(txs(m), x => x.zf || 0), pct = tp ? Math.round(ts / tp * 100) : 0;
  return `<section class="panel wsum${open ? '' : ' cut'}"><div><p class="mut">Wydane</p><p class="wbig nw">${zl(ts + jr)}</p></div>${zRow1(fz)}
    ${tp ? `<div class="wbar"><i role="img" aria-label="${pct}% planu" style="--w:${Math.min(100, ts / tp * 100).toFixed(1)}%;--c:${over ? 'var(--bad)' : 'var(--acc)'}"></i><div class="row sp"><b class="${over ? 'bad' : ''}">${over ? `${zl(-ln.free)} ponad plan` : `${m < now ? 'Nie wydane' : 'Zostało'} ${zl(ln.free)}`}</b><span class="mut nw">${pct}% z ${zl(tp)}</span></div>${ln.bills ? `<small class="mut">${over ? billSay(ln) : `po odłożeniu ${zl(ln.bills)} na rachunki`}</small>` : ''}${planSay(m)}</div>` : ''}
    ${!open ? '' : shown.length || off || jr ? `<div class="bars">${shown.map(q => bar(`<b>${esc(q.i.name)}</b><small>${q.p ? say(q) : noPlan(q.i, m)}</small>`, `<b>${n0(q.s)}</b>${q.p ? ` <span class="mut">z ${n0(q.p)}</span>` : ''}`, q.p ? q.s / q.p * 100 : 100, !q.p ? 'var(--c3)' : q.s > q.p + .5 ? 'var(--bad)' : daily(q.i) && q.s >= q.p * (+S.settings.warnAt || 90) / 100 ? 'var(--c4)' : q.i.type === 'ret' ? 'var(--c3)' : 'var(--c1)', pick(q.i.id)) + sub(q)).join('')}${off ? bar('<b>Poza planem</b>', `<b>${n0(off)}</b>`, 100, 'var(--c4)', pick('')) : ''}${Object.entries(JG).sort((a, b) => b[1].a - a[1].a).map(([id, q]) => { const j = S.jars.find(z => z.id === id), b = jarBal(j); return bar(`<b>${esc(j.name)}</b><small>ze skarbonki, ${b < 0 ? `<span class="bad">brakuje ${n0(-b)}</span>` : `zostało ${n0(b)}`}</small>`, `<b>${n0(q.a)}</b>`, 100, 'var(--c2)', pick(q.c)); }).join('')}</div>` : '<p class="mut">Brak wydatków w planie na ten miesiąc.</p>'}
    ${open && kindMonths(m) ? `<div>${act('kmopen', 'Porównaj miesiące', {}, 'gh')}</div>` : ''}${WIDE.matches ? '' : `<div class="row sp wft">${act('wopen', ui.wo ? 'Zwiń ▴' : 'Na co poszło ▾', { 'aria-expanded': String(!!ui.wo) }, 'gh')}${chkBtn()}</div>`}${open && rest && use.length ? `<div>${act('spall', ui.spAll ? 'Pokaż mniej' : `Pokaż jeszcze ${rest} bez wydatków`, {}, 'gh')}</div>` : ''}</section>`;
}

// ---------- skarbonki ----------
const JART = ['Ubrania', 'Wakacje', 'Elektronika', 'Prezenty', 'Auto', 'Zdrowie', 'Poduszka'], JARC = ['c1', 'c2', 'c3', 'c4', 'acc'];
// skarbonka, z której schodzi zakup: wprost albo przez kategorię połączoną ze skarbonką
let jcC = {}; const jarCats = () => jcC.s === S.streams && jcC.j === S.jars ? jcC.v : (jcC = { s: S.streams, j: S.jars, v: Object.fromEntries(S.streams.filter(x => x.jar && S.jars.some(j => j.id === x.jar)).map(x => [x.id, x])) }).v;
const jarTx = x => { const c = String(x.cat || ''); if (c.startsWith('jar:')) return S.jars.some(j => 'jar:' + j.id === c) ? c.slice(4) : ''; const q = jarCats()[c]; return q && x.d.slice(0, 7) >= (q.jf || '0') ? q.jar : ''; }, jarCat = (id, m) => { const q = jarCats()[id]; return !!q && m >= (q.jf || '0'); };
// gdy w tym miesiącu wydałeś już więcej, niż jest w skarbonce, liczenie rusza od następnego
const jarLink = (s, cat, jar) => { const x = s.streams.find(q => q.id === cat), j = S.jars.find(q => q.id === jar); if (!x) return; x.jar = jar; x.jf = spent(today(), cat) > (j ? jarBal(j) : 0) + .5 ? M.add(today(), 1) : today(); };
const jarCatFix = () => { if (!S?.settings?.start || ui.dlg) return 0; const Z = new Set(noAmt().map(i => i.id)), P = S.streams.filter(x => x.jar === undefined && Z.has(x.id)).map(x => [x, S.jars.find(j => !S.loans.some(l => l.jar === j.id) && Insights.fold(j.name).trim() === Insights.fold(x.name).trim())]).filter(q => q[1]); if (P.length) edit(s => P.forEach(([x, j]) => jarLink(s, x.id, j.id)), `Zakupy z kategorii ${P.map(q => q[0].name).join(', ')} schodzą teraz ze skarbonki.`); return P.length; };
// kategorie, które nie mają w planie żadnej kwoty
const noAmt = () => calc().items.filter(i => i.edit && i.type === 'out' && !i.loan && !i.jar && !i.x.big && !i.x.link && !i.x.jar && !calc().rows.slice(0, 60).some(q => q.v[i.id] > 0));
const isJar = c => String(c || '').startsWith('jar:'), jc = j => JARC.includes(j.col) ? j.col : 'c1';
const jarBal = j => Engine.jarFlow(S, j, today()).bal, jarSum = () => sum(S.jars, jarBal), jarNow = j => Engine.jarFlow(S, j, today()).c[today()] || 0;
const jarG = j => Engine.jarGoal(S, j), jarBy = j => Engine.jarLoan(S, j)?.buy || j.by;
const jarSp = id => { const L = S.streams.filter(x => x.jar === id && jarCat(x.id, today())); return L.length === 1 ? L[0].id : 'jar:' + id; };
// ---------- rzeczy do kupienia, z osobna albo przypięte do skarbonki ----------
const buyL = () => S.lista.buy || [], buyJars = () => S.jars.filter(j => !Engine.jarLoan(S, j));
// z której skarbonki pewnie pójdzie: po nazwie albo po kategorii, która z niej schodzi
const buyJar = n => { const f = Insights.fold(n).trim(), J = buyJars(), m = f.length > 3 && J.find(j => { const q = Insights.fold(j.name).trim(); return q.length > 3 && (q.includes(f) || f.includes(q)); }); if (m) return m.id; const c = kindCat(Slownik.net(n) || Slownik.kind(n), n), x = c && jarCats()[c]; return x && J.some(j => j.id === x.jar) ? x.jar : ''; };
// pieniądze ze skarbonki starczają na rzeczy po kolei, w takiej kolejności, w jakiej stoją na liście
function buyPlan() {
  const left = {}, o = {}; for (const b of buyL()) { const j = !b.ok && +b.a > 0 && b.jar && buyJars().find(q => q.id === b.jar); if (!j) continue; left[j.id] ??= jarBal(j); left[j.id] = R.r2(left[j.id] - b.a); const miss = -left[j.id], mo = jarMon(j), n = miss > .004 && mo > 0 ? Math.ceil(miss / mo) : 0; o[b.id] = miss <= .004 ? { ok: 1 } : { miss, m: n && n <= 36 ? M.add(today(), n) : '' }; }
  return o;
}
const buyM = m => M.diff(today(), m) < 12 ? ml(m).replace(/ \d{4}$/, '') : ml(m);
function buyPanel() {
  const L = buyL(), A1 = L.filter(b => !b.ok), D1 = L.filter(b => b.ok), P = buyPlan(), J = Object.fromEntries(S.jars.map(j => [j.id, j])), T = sum(A1, b => +b.a || 0), all = ui.buyAll || A1.length <= 6;
  const row = b => { const j = J[b.jar], p = P[b.id], s = [j ? `<i class="dot" style="--c:var(--${jc(j)})"></i>${esc(j.name)}` : '', b.ok ? '' : p?.ok ? '<span class="good">uzbierane</span>' : p ? `brakuje ${zl(p.miss)}${p.m ? `, uzbierasz w ${buyM(p.m)}` : ''}` : ''].filter(Boolean).join(' · '); return `<div class="buy${b.ok ? ' ok' : ''}"><span class="sw1"><input type="checkbox" id="buy-${esc(b.id)}" data-a="buyok" data-v="${esc(b.id)}"${b.ok ? ' checked' : ''} aria-label="${esc(b.n)}: kupione"></span><button type="button" data-a="buy" data-v="${esc(b.id)}"><span>${esc(b.n)}${s ? `<small>${s}</small>` : ''}</span><b class="nw">${+b.a ? zl(+b.a) : ''}</b></button></div>`; };
  return `<section class="panel buys"><div class="head"><h2>Do kupienia</h2>${T ? `<span class="mut">razem ${zl(T)}</span>` : ''}</div>
    <div class="buyn"><input id="k-want" data-keep="want" data-go="buyadd" autocomplete="off" value="${esc(keep('want'))}" placeholder="Co chcesz kupić?" aria-label="Co chcesz kupić?"><input id="k-wantp" class="n" data-keep="wantp" data-go="buyadd" inputmode="decimal" autocomplete="off" value="${esc(keep('wantp'))}" placeholder="cena" aria-label="Cena, niekoniecznie">${act('buyadd', 'Dodaj')}</div>
    ${A1.length ? `<div class="buyl">${(all ? A1 : A1.slice(0, 5)).map(row).join('')}</div>${all ? '' : act('buyall', `Pokaż wszystkie: ${A1.length}`, {}, 'gh')}` : '<p class="mut">Wpisz rzecz, którą planujesz kupić. Cena i skarbonka nie są konieczne.</p>'}
    ${D1.length ? `<div>${act('buydone', `Kupione: ${D1.length}`, { 'aria-expanded': String(!!ui.buyD) }, 'gh')}</div>${ui.buyD ? `<div class="buyl">${D1.map(row).join('')}</div><div>${act('buyclr', 'Usuń kupione', {}, 'gh')}</div>` : ''}` : ''}</section>`;
}
const jarMon = j => +j.steps.at(-1)?.amt || 0;
const okiRate = y => { let v = .85; for (const q of Object.keys(S.oki.rates).sort()) if (+q <= y && S.oki.rates[q] != null) v = +S.oki.rates[q]; return v; };
// ---------- większe wydatki w przyszłości: jednorazowa pozycja planu ----------
const bigAmt = x => x.big.use === 'b' && x.big.b ? x.big.b : x.big.a, bigFix = x => { x.steps = [{ from: x.big.m, amt: 0 }]; x.to = ''; x.ov = { [x.big.m]: bigAmt(x) }; };
const segb = (L, v) => `<div class="chips">${L.map(([k, t]) => act('bigpick', t, { 'data-v': k, 'aria-pressed': String(v === k) })).join('')}</div>`;
const BIGT = ['Prawo jazdy', 'Telefon', 'Laptop', 'Wakacje', 'Remont'];
function bigPanel(c) {
  const L = S.streams.filter(x => x.big).sort((a, b) => a.big.m < b.big.m ? -1 : 1), now = today(), paid = x => sum(Object.values(S.tx).flat().filter(t => t.cat === x.id), t => t.amt);
  return `<section class="panel"><div class="head"><h2>Większe wydatki</h2>${L.length ? act('bignew', 'Dodaj') : ''}</div>${L.length ? `<div class="list">${L.map(x => { const b = x.big, v = bigAmt(x), p = paid(x), r = c.byM[b.m], n = M.diff(now, b.m), late = b.m < now && !p; return `<div class="li bigx"><div class="row sp"><button type="button" class="ln" data-a="bigedit" data-v="${esc(x.id)}"><b>${esc(x.name)}</b></button><b class="nw">${zl(p || v)}</b></div><p class="mut">${p ? 'Zapłacone.' : `${cap(mn(b.m))}. ${late ? 'Termin minął, a wydatku nie ma.' : r ? r.bal < 0 ? `<span class="bad">Zabraknie ${zl(-r.bal)}.</span>` : `Po zakupie saldo z planu: ${zl(r.bal)}.` : 'To poza zakresem planu.'}${n > 1 ? ` Zbierając od teraz, wychodzi ${zl(Math.ceil(v / n))} na miesiąc.` : ''}`}</p>${p ? '' : `${b.b ? `<div class="chips">${[['a', zl(b.a)], ['b', `${zl(b.b)}${b.bn ? ' ' + esc(b.bn) : ''}`]].map(([k, t]) => act('biguse', t, { 'data-v': x.id, 'data-k': k, 'aria-pressed': String(b.use === k) })).join('')}</div>` : ''}<div class="row">${late ? act('bigmove', 'Przesuń na ' + mn(M.add(now, 1)), { 'data-v': x.id }) : n > 1 ? act('bigjar', 'Zbieraj w skarbonce', { 'data-v': x.id }, 'gh') : ''}</div>`}</div>`; }).join('')}</div>` : `<p class="mut">Coś droższego w przyszłym roku albo później? Dopisz, a plan od razu to uwzględni.</p><div class="row">${act('bignew', 'Własna nazwa', {}, 'pri')}${BIGT.map(n => act('bignew', n, { 'data-v': n })).join('')}</div>`}</section>`;
}
function jarPlan(j) {
  const b = jarBal(j), g = jarG(j), by = jarBy(j), m = jarMon(j), left = g - b; if (!g || left <= 0) return {};
  const at = m > 0 ? M.add(today(), Math.ceil(left / m)) : null, n = by ? M.diff(today(), by) : 0, late = by && (!at || at > by);
  return { say: at && at < '2100' ? `Cel w ${ml(at)}` : '', need: late && n > 0 ? Math.ceil(left / n / 10) * 10 : 0 };
}
// Mieszkanie: cena + koszty + remont − skarbonka = kredyt. L z obliczeń ma już wkład i kwotę kredytu policzone ze skarbonki.
const moveBuy = (l, m) => { const d = M.diff(l.buy, m), sh = o => { if (!o) return o; const q = clone(o); for (const t of q.steps || []) if (t.from) t.from = M.add(t.from, d); if (q.to) q.to = M.add(q.to, d); if (q.ov) q.ov = Object.fromEntries(Object.entries(q.ov).map(([k, v]) => [M.add(k, d), v])); return q; }; l.first = M.add(l.first, d); l.over = sh(l.over); l.buy = m; };
const jarPick = (L, p) => F('Skarbonka na wkład', sel(p + '.jar', [['', 'żadna'], ...S.jars.map(q => [q.id, q.name])], 'Skarbonka na wkład', L.jar || ''));
function homePanel(l, p) {
  const L = l.L, o = S.loans.find(q => q.id === L.id), k = +o.costs || 0, rm = +o.rem || 0, b = L.jb, row = (t, v, c = 'mut') => `<div class="kzr"><span class="${c}">${t}</span><b class="nw">${v}</b></div>`;
  return `${vhero('Kredyt', zl(L.amount), `Zakup: ${mn(L.buy)}.`, [pf('Rata', zl(l.pay)), pf('Wkład', zl(L.down), `${L.price ? Math.round(L.down / L.price * 100) : 0}% ceny`), pf('Skarbonka', zl(b), 'pójdzie cała')])}
  <section class="panel"><div class="form">${F('Cena mieszkania', inp(p + '.price', { v: nfi.format(L.price) }))}${F('Koszty zakupu', inp(p + '.costs'))}${F('Remont (niekoniecznie)', inp(p + '.rem', { t: 'opt', ph: '0' }))}${F('Kiedy', mf(`kw:${L.id}`, 'Kiedy', '', L.buy))}</div>
  <div>${row('Cena', zl(L.price))}${row('Koszty zakupu', '+ ' + zl(k))}${rm ? row('Remont', '+ ' + zl(rm)) : ''}${row('Skarbonka', '− ' + zl(b))}${row('Kredyt', zl(L.amount), '')}</div>${b < k + rm ? `<p class="bad">W skarbonce jest mniej niż koszty${rm ? ' i remont' : ''}. Brakujące ${zl(k + rm - b)} plan weźmie z wolnych pieniędzy.</p>` : ''}</section>`;
}
// skarbonka o tej samej nazwie co kredyt to wkład własny; '' znaczy, że odłączona celowo
const jarFix = () => { if (!S?.settings?.start || ui.dlg) return 0; const used = new Set(S.loans.map(l => l.jar)), P = S.loans.filter(l => l.jar === undefined && l.buy >= today()).map(l => [l, S.jars.filter(j => !used.has(j.id) && (Insights.fold(j.name).trim() === Insights.fold(l.name).trim() || /wklad wlasny/.test(Insights.fold(j.name))))]).filter(q => q[1].length === 1); if (P.length) edit(s => { for (const [l, J] of P) s.loans.find(q => q.id === l.id).jar = J[0].id; }, `Skarbonka „${P[0][1][0].name}” to teraz Twój wkład własny.`); return P.length; };
function jarMonSet(s, id, v) { const j = s.jars.find(q => q.id === id), l = j.steps.at(-1); v = Math.max(0, v); if (l && l.from >= today()) l.amt = v; else if (!l || l.amt !== v) j.steps.push({ from: M.add(today(), l ? 1 : 0), amt: v }); }

const daysTo = d => Math.round((pd(d) - pd(iso())) / 864e5);
const supLeft = x => { const n = daysTo(supEnd(x)); return n > 0 ? `za ${n} ${plur(n, 'dzień', 'dni', 'dni')}` : n === 0 ? 'dziś' : `${-n} ${plur(-n, 'dzień', 'dni', 'dni')} temu`; };
function supLine(x, p) {
  const e = supEnd(x), all = e ? (pd(e) - pd(x.bought)) / 864e5 : 0, n = e ? daysTo(e) : 0;
  return `<div class="op"><label>Otwarte ${DATE('so-' + x.id, x.bought, x.name + ': otwarte', { 'data-d': p + '.bought' })}</label>${e ? `<label>Skończy się ${DATE('se-' + x.id, e, x.name + ': skończy się', { 'data-d': p + '.end' })}</label><div class="bars"><div><span class="${n < 8 ? 'bad' : 'mut'}">${n > 0 ? 'zostało ' + n + ' ' + plur(n, 'dzień', 'dni', 'dni') : n === 0 ? 'kończy się dziś' : 'skończone ' + supLeft(x)}</span><i style="--w:${all > 0 ? Math.max(0, Math.min(100, n / all * 100)).toFixed(1) : 0}%;--c:${n < 8 ? 'var(--bad)' : 'var(--c1)'}"></i></div></div>${n < 8 || x.end ? act(x.end ? 'supcalc' : 'supnow', x.end ? 'Policz z dawki' : 'Nowe od dziś', { 'data-v': x.id }, 'gh') : ''}` : act('supnow', 'Otwarte dziś', { 'data-v': x.id }, 'gh')}</div>`;
}
// faktury i podatki z wyciągów firmowych
const firmCover = () => S.banks['Alior Business'] || S.banks.Firma || [], bookNow = () => {
  const b = Firm.book(S.firm, S.contracts, firmCover(), iso());
  // odhaczone ręcznie, zanim przyjdzie wyciąg
  for (const q of b.months) for (const x of q.it) if (/miss|late|open/.test(x.st) && (S.todo.done[x.d.slice(0, 7)] || []).includes('firm:' + x.t)) { x.st = 'paid'; x.man = true; q.left = R.r2(q.left - x.amt); b.left = R.r2(b.left - x.amt); }
  return b;
};
const TAXN = { zus: 'ZUS', pit: 'Podatek', vat: 'VAT' };
function firmBook() {
  if (!S.firm.ops.some(o => o.t === 'inv')) return `<section class="panel"><h2>Faktury i podatki z wyciągu</h2><p class="mut">Wczytaj wyciąg z konta firmowego (plik ZIP albo MT940). Pokażę opłacone faktury i ile odłożyć na VAT, podatek i ZUS.</p><div class="row">${bkBtn()}</div></section>`;
  const b = bookNow(), L = b.months.slice().reverse(), sh = ui.bookAll ? L : L.slice(0, 3), say = x => ({ paid: 'zapłacone', none: 'poza wyciągiem', miss: `nie widzę wpłaty, termin był ${dg(x.d)}`, late: `termin minął ${dg(x.d)}, sprawdź`, open: `do ${dg(x.d)}` })[x.st], est = S.firm.ops.some(o => o.est);
  return `<section class="panel"><div class="head"><h2>${b.left ? `Odłóż ${zl(b.left)}` : 'Podatki zapłacone'}</h2>${bkBtn()}</div><p class="sm mut">Liczę tylko z faktur, które już wpłynęły. VAT bez odliczenia zakupów, więc zapłacisz najwyżej tyle. Dotknij faktury, żeby zmienić jej miesiąc.</p>
    ${sh.map(q => `<h3>${esc(mn(q.m))}</h3>${q.inv.map(o => `<div class="bk"><button type="button" data-a="dlg" data-v="fv" data-i="${esc(o.id)}">${esc(o.nm)}<small>${o.no ? esc(o.no) + ', ' : ''}wpłynęło ${dg(o.d)}</small></button><b class="nw">${nf2.format(o.amt)}</b><small class="mut nw">netto ${nf2.format(R.r2(o.amt - o.vat))}</small></div>`).join('')}
      <div class="tax">${q.it.filter(x => x.st !== 'none').map(x => `<div><span>${TAXN[x.t]}, <span class="${/miss|late/.test(x.st) ? 'bad' : 'mut'}">${say(x)}</span></span><b class="nw">${x.st === 'paid' && !x.man ? '' : 'ok. '}${nf2.format(x.amt)}</b>${x.st !== 'paid' || x.man ? act('taxpaid', x.man ? 'Cofnij' : 'Zapłacone', { 'data-v': x.t, 'data-m': x.d.slice(0, 7), 'aria-label': `${x.man ? 'Cofnij odhaczenie' : 'Zapłacone'}: ${TAXN[x.t]} za ${mn(q.m)}` }, x.man ? 'gh' : '') : ''}</div>`).join('')}</div>`).join('')}
    ${L.length > 3 ? `<div>${act('bookall', ui.bookAll ? 'Pokaż mniej' : `Pokaż wszystkie miesiące (${L.length})`, {}, 'gh')}</div>` : ''}
    ${S.firm.form === 'ryczalt' ? `<h3>Stawka ryczałtu</h3><div class="form">${b.who.map(n => F(esc(n) + (b.src[n] === 'fit' ? ' (z zapłaconych podatków)' : ''), `<select data-prate="${esc(n)}" id="pr-${esc(Bank.fold(n).replace(/ /g, '-'))}" data-v="${b.rate[n]}" aria-label="Stawka ryczałtu: ${esc(n)}">${Firm.RY.map(v => opt(v, nfi.format(v) + '%', b.rate[n])).join('')}</select>`)).join('')}</div>` : ''}
    ${est ? '<p class="sm mut">Przy przelewach bez podzielonej płatności przyjmuję VAT 23%.</p>' : ''}</section>`;
}
function ownPanel() {
  const L = S.settings.own || [], n = webTodo();
  return `<section class="panel" id="ownp"><div class="head"><h2>Moje zasady</h2>${act('add', 'Dodaj', { 'data-v': 'own' })}</div><p class="mut">Gdy nazwa produktu albo sklepu zawiera podane słowo, dostanie wybrany rodzaj i kategorię. Zasada z kwotą działa tylko przy płatnościach z banku, np. apteka od 300 zł. Pozostałe zna też Gemini.</p>${L.length ? `<div class="list">${L.map(r => { const p = `settings.own.#${r.id}`; return `<div class="li ownr">${`<input id="i-${esc(p)}.t" data-b="${esc(p)}.t" data-t="text" autocomplete="off" value="${esc(r.t)}" placeholder="np. multikino" aria-label="Słowo w nazwie">`}${X(p, 'zasadę')}${inp(p + '.min', { l: 'Od kwoty', ph: 'od zł' })}${sel(p + '.k', [['', 'Rodzaj: sam rozpoznaj'], ...R.KINDS.map(k => [k, cap(k)])], 'Rodzaj')}${sel(p + '.c', [['', 'Kategoria: według rodzaju'], ...rcCats().map(c => [c.id, c.name]), ['poza', 'Poza planem']], 'Kategoria')}</div>`; }).join('')}</div>` : ''}${n ? `<div class="row sp"><span class="mut">Do przestawienia w zapisanych zakupach: ${n}</span>${act('webfix', 'Uporządkuj', {}, 'pri')}</div>` : ''}</section>`;
}
function aiPanel() {
  const n = ai ? Object.values(tidyG()).flat().flatMap(x => x.it.filter(tidyL)).length : 0;
  return `<section class="panel"><h2>Gemini${ai ? ': włączone' : ''}</h2>${ai ? `<p class="mut">Rozwija skróty z paragonów, dobiera kategorie i czyta zdjęcia. Wysyłam nazwy produktów i sklepów, a przy zdjęciu lub umowie całą treść. Kwoty idą tylko w „Zapytaj”, jeśli się na to zgodzisz.</p>${S.settings.aiMoney ? `<label class="sw">${sw('settings.aiMoney', 'Zapytaj')}Pozwalaj wysyłać kwoty w „Zapytaj”</label>` : ''}
      ${n ? `<p>Zapisane produkty bez rozpoznania: <b>${n}</b>${Date.now() - (LS('fin-ai-lim') || 0) < AIGAP ? '. Limit się skończył, dokończę sam przy następnym otwarciu' : ''}</p>` : ''}<div class="row">${n ? act('tidy', ui.tidy ? 'Rozpoznaję…' : 'Rozpoznaj zapisane', { disabled: !!ui.tidy }, 'pri') : ''}${act('aioff', 'Usuń klucz', {}, 'gh')}</div>`
    : `<p class="mut">Darmowy klucz Google rozwinie skróty z paragonów, dobierze kategorie i przeczyta zdjęcia.</p><ol class="mut"><li>Wejdź na <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>.</li><li>Kliknij „Create API key” i skopiuj klucz. Karty nie podawaj.</li><li>Wklej go tutaj.</li></ol>${F('Klucz Gemini', '<input id="ai-key" type="password" autocomplete="off" spellcheck="false" aria-label="Klucz Gemini">')}${ui.aiMsg ? `<p class="bad" role="status">${esc(ui.aiMsg)}</p>` : ''}<div class="row">${act('aion', ui.aiBusy ? 'Sprawdzam…' : 'Włącz', { disabled: !!ui.aiBusy }, 'pri')}</div>`}</section>`;
}
// pen z lekiem raz w tygodniu: w środku są cztery dawki z etykiety (0,5 mg to razem 2 mg, 1 mg to 4 mg), a Ty dzielisz to po swojemu
const penInfo = x => {
  const it = x.int > 0 ? x.int : 7, tot = x.pen * 4, log = [...(x.log || [])].sort((a, b) => a.d < b.d ? -1 : 1), left = Math.max(0, Math.round((tot - sum(log, l => +l.mg || 0)) * 1000) / 1000), cnt = v => x.mg > 0 ? Math.floor(v / x.mg + 1e-6) : 0, n = cnt(left), last = log.at(-1)?.d;
  const next = last ? addD(last, it) : x.bought || '', from = last && next < iso() ? iso() : next; return { it, tot, log, left, n, all: cnt(tot), rest: x.mg > 0 ? Math.round((left - n * x.mg) * 1000) / 1000 : 0, next: n ? next : '', end: from && x.mg > 0 ? addD(from, n * it) : null };
};
const nf3 = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 3 }), mgs = v => `${nf3.format(v)} mg`, dosN = n => `${n} ${plur(n, 'dawka', 'dawki', 'dawek')}`, PENS = [.5, 1], PDOS = [.25, .5, 1];
const penLong = i => i.all * i.it > 42 ? `<p class="mut">To dłużej niż 6 tygodni. Sprawdź w ulotce, jak długo można używać pena po pierwszym zastrzyku.</p>` : '';
const penSay = x => { const i = penInfo(x), r0 = Math.round((i.tot - i.all * x.mg) * 1000) / 1000, w = i.all * i.it / 7; return !(x.mg > 0) ? '<p class="mut">Wybierz swoją dawkę, a policzę, na ile starczy.</p>' : `<p>W penie jest ${mgs(i.tot)}, czyli <b>${dosN(i.all)} po ${mgs(x.mg)}</b>. Starczy na ${Number.isInteger(w) ? `${w} ${plur(w, 'tydzień', 'tygodnie', 'tygodni')}` : `${i.all * i.it} dni`}${x.price > 0 && i.all ? `, jedna dawka to ${nf2.format(x.price / i.all)} zł` : ''}.${r0 > 0 ? ` Zostanie ${mgs(r0)}, za mało na całą dawkę.` : ''}</p>${penLong(i)}`; };
function penBox(x, p) {
  const i = penInfo(x), chip = (k, v, on, t) => act('penset', t, { 'data-v': x.id, 'data-k': k, 'data-n': v, 'aria-pressed': String(on) });
  return `<div class="form">${F('Nazwa', txt(p + '.name'))}${F('Cena pena', inp(p + '.price', { l: 'Cena pena' }))}</div>
  <section class="f"><h3>Pen</h3><div class="chips">${PENS.map(v => chip('pen', v, x.pen === v, mgs(v))).join('')}</div></section>
  <section class="f"><h3>Twoja dawka</h3><div class="chips">${PDOS.map(v => chip('mg', v, x.mg === v, mgs(v))).join('')}</div><div class="form">${F('Inna dawka, mg', inp(p + '.mg', { l: 'Dawka w mg' }))}${F('Co ile dni', inp(p + '.int', { l: 'Co ile dni' }))}</div></section>
  ${penSay(x)}
  ${x.off ? '' : `<div class="op"><label>Otwarty ${DATE('so-' + x.id, x.bought, x.name + ': otwarty', { 'data-d': p + '.bought' })}</label></div>
  ${x.bought || i.log.length ? `<p><b>${i.n ? `Zostało: ${dosN(i.n)}` : 'Pen jest pusty'}</b>${i.next ? `, następna ${i.next < iso() ? 'miała być ' : ''}${i.next === iso() ? 'dziś' : dg(i.next)}` : ''}</p>` : ''}
  ${i.log.length ? `<div class="list">${i.log.map(l => { const q = `${p}.log.#${l.id}`; return `<div class="li penl">${DATE('pl-' + l.id, l.d, 'Data dawki', { 'data-d': q + '.d' })}${inp(q + '.mg', { l: 'Ile mg' })}${act('del', '×', { 'data-p': q, 'aria-label': 'Usuń dawkę' }, 'gh')}</div>`; }).join('')}</div>` : ''}
  <div class="row">${i.n ? act('pendose', 'Dawka wzięta dziś', { 'data-v': x.id }, 'pri') : ''}${act('supnow', x.bought ? 'Nowy pen od dziś' : 'Otwarty dziś', { 'data-v': x.id }, 'gh')}</div>`}`;
}
const supStr = () => S.streams.find(x => x.link === 'supl'), penSup = () => S.supplements.find(x => x.pen), ozStr = () => S.streams.find(x => x.link !== 'supl' && OZRE.test(x.name));
const supEnd = x => { if (x.pen) return penInfo(x).end; if (x.bought && x.end > x.bought) return x.end; if (!x.bought || !(x.dose > 0) || !(x.pack > 0)) return null; const d = pd(x.bought); d.setDate(d.getDate() + Math.floor(x.pack / x.dose)); return iso(d); };
function todos(m) {
  const r = planRow(m), now = today(), L = [], T = txs(m), done = S.todo.done[m] || [], y = M.year(m);
  for (const i of calc().items) {
    const a = r.v[i.id];
    if (i.type === 'in' || daily(i) || !(a > 0) && !T.some(x => x.chk === 'pay:' + i.id)) continue;
    if (!i.loan && i.x.todo === false) continue;
    L.push({ k: 'pay:' + i.id, n: i.name, amt: a, ok: billOk(T, i.id, a), day: 0 });
  }
  for (const x of S.supplements) {
    const e = supEnd(x), was = T.some(t => t.chk === 'sup:' + x.id);
    if (was || (!x.off && e && (e.slice(0, 7) === m || (m === now && e < iso())))) L.push({ k: 'sup:' + x.id, n: 'Kup: ' + x.name, s: was ? (e ? `starczy do ${dg(e)}` : '') : e < iso() ? `skończyło się ${dg(e)}` : `kończy się ${dg(e)}`, amt: x.price, ok: was, day: T.find(t => t.chk === 'sup:' + x.id)?.day ?? (e ? +e.slice(8) : 0) });
  }
  for (const g of S.gwar) for (const [k, n, e] of [['zw:', 'Ostatni dzień na zwrot: ', gwRet(g)], ['gw:', 'Kończy się gwarancja: ', gwEnd(g)]]) if (e?.slice(0, 7) === m) L.push({ k: k + g.id, n: n + g.n, s: dg(e), ok: done.includes(k + g.id), day: +e.slice(8) });
  if (m === now) for (const g of frozL()) if (g.left <= 5) L.push({ k: 'zf:' + g.k, n: 'Oddać czy zostaje? ' + g.shop, s: `${zl(g.z.w)} zamrożone, do ${dg(g.z.t)}`, ok: done.includes('zf:' + g.k), day: g.z.t.slice(0, 7) === m ? +g.z.t.slice(8) : g.z.t < iso() ? 1 : 31 });
  if (m === now) for (const g of zTerm()) if (g.left <= 5) L.push({ k: 'zt:' + g.k, n: 'Oddać czy zostaje? ' + g.t, s: `${g.shop}, ${zl(g.a)}, zwrot do ${dg(g.end)}`, ok: g.ok, day: g.end.slice(0, 7) === m ? +g.end.slice(8) : 31 });
  for (const a of S.accounts) if (a.until?.slice(0, 7) === m) L.push({ k: 'lok:' + a.id, n: 'Koniec lokaty: ' + a.name, s: dg(a.until) + (depNet(a)?.all ? `, zysk ok. ${zl(depNet(a).all)}` : ''), ok: done.includes('lok:' + a.id), day: +a.until.slice(8) });
  for (const t of S.todo.tasks) {
    const d = M.diff(t.m, m), once = !+t.every, own = (S.todo.done[t.m] || []).includes('task:' + t.id);
    const late = once && d > 0 && m === now && !own;
    if (late || (once ? d === 0 : d >= 0 && d % +t.every === 0)) L.push({ k: 'task:' + t.id, n: t.name, s: late ? 'zaległe: ' + mn(t.m) : +t.day ? dg(`${m}-${D2(Math.min(+t.day, dim(m)))}`) : '', ok: once ? own : done.includes('task:' + t.id), day: +t.day || 0, task: t.id });
  }
  const f = calc().firm, K = S.contracts, pr = M.add(m, -1);
  if (K.length && f.st) {
    // termin w weekend przechodzi na następny dzień roboczy
    const due = d => +Firm.due(m, d).slice(8);
    const put1 = (k, n, day, amt, s) => L.push({ k: 'firm:' + k, n, s: s || `do ${day} ${GEN[M.mon(m) - 1]}`, amt, ok: done.includes('firm:' + k), day }), p = f.get(pr);
    if (S.settings.remInv) for (const k of K) { const v = Firm.revenue(k, m); if (v) put1('fv-' + k.id, 'Wystaw fakturę: ' + k.name, dim(m), v * (1 + (+k.vat || 0) / 100), 'na koniec miesiąca, brutto'); }
    if (S.settings.remZus && pr >= f.st.m0) { put1('zus', 'Zapłać ZUS', due(20), p.zus); if (p.tax) put1('pit', 'Zapłać podatek', due(20), p.tax); if (p.vat) put1('vat', 'Zapłać VAT i wyślij JPK', due(25), p.vat); }
    if (M.mon(m) === 2) put1('forma', 'Ostatni dzień na zmianę formy opodatkowania', due(20));
    for (const k of K) if (k.to === m) put1('end-' + k.id, 'Kończy się umowa: ' + k.name, dim(m), 0, 'ostatni miesiąc');
    if (f.st.hasU && m === M.add(f.st.ulgaEnd, 1)) put1('s1', 'Koniec ulgi na start: zgłoś się do składek w ZUS', 7, 0, 'masz 7 dni od końca ulgi');
    if (f.st.hasP && m === M.add(f.st.prefEnd, 1)) put1('s2', 'Koniec preferencyjnego ZUS: zmień zgłoszenie', 7, 0, 'masz 7 dni od końca ulgi');
  }
  // znamy prawdziwe faktury za poprzedni miesiąc, więc zastępują szacunek z umów
  const bk = S.settings.remZus && S.firm.ops.length && bookNow().months.find(q => q.m === pr);
  if (bk) for (const x of bk.it) if (x.st !== 'none') { const k = 'firm:' + x.t, i = L.findIndex(q => q.k === k); if (i >= 0) L.splice(i, 1); L.push({ k, n: { zus: 'Zapłać ZUS', pit: 'Zapłać podatek', vat: 'Zapłać VAT i wyślij JPK' }[x.t], s: x.st === 'paid' ? 'zapłacone' : 'do ' + dg(x.d), amt: x.amt, ok: x.st === 'paid' || done.includes(k), day: +x.d.slice(8) }); }
  if (M.mon(m) === 12) for (const k of ['ikze', 'ike']) { const l = Engine.limit(S, y, k), w = calc().limSum[y + k] || 0; if (w > 0 && l > w && S.streams.some(x => x.lim === k)) L.push({ k: 'lim:' + k, n: `${k.toUpperCase()}: limit na ${y} przepada po 31 grudnia`, s: 'zostało ' + zl(l - w), ok: done.includes('lim:' + k), day: 31 }); }
  return L.sort((a, b) => a.day - b.day);
}
function todoPanel(m, max, foot = '') {
  const A0 = todos(m), left = A0.filter(q => !q.ok).length, L = max && !ui.tdAll ? A0.filter(q => !q.ok).sort((a, b) => !a.day - !b.day || a.day - b.day).slice(0, max) : A0, more = A0.length - L.length;
  return `<section class="panel todo"><div class="head"><h2>${m === today() ? 'Do zrobienia' : `Do zrobienia w ${ml(m)}`}</h2>${act('add', 'Dodaj', { 'data-v': 'task', 'data-g': m }, 'gh')}</div>${A0.length ? `<p class="sm mut">${left ? `Zostało ${left} z ${A0.length}. Odhaczenie rachunku zapisuje go w wydatkach.` : 'Wszystko zrobione.'}</p><div class="list">${L.map(q => `<div class="li${q.ok ? ' ok' : ''}"><input type="checkbox" id="td-${m}-${esc(q.k)}" data-a="todo" data-v="${esc(q.k)}" data-m="${m}"${q.ok ? ' checked' : ''} aria-label="${esc(q.n)}">${act('todoopen', `${esc(q.n)}${q.s ? `<small>${esc(q.s)}</small>` : ''}`, { 'data-v': q.k, 'data-m': m }, 'ln')}<span class="nw">${q.amt ? n0(q.amt) : ''}</span></div>`).join('') || '<p class="mut">Wszystko zrobione.</p>'}</div>${max && (more || ui.tdAll) ? `<div>${act('tdall', ui.tdAll ? 'Pokaż mniej' : 'Pokaż wszystkie', {}, 'gh')}</div>` : ''}` : '<p class="mut">Pusto. Rachunki z planu pojawią się tu same, a przypomnienia dodasz ręcznie.</p>'}${foot}</section>`;
}

// Średnia z pełnych miesięcy, w których wydatki były zapisywane.
let sfC = {}; function shopFrom(id, last) {
  const key = id + last.join(); if (sfC.tx !== S.tx) sfC = { tx: S.tx }; return sfC[key] ??= shopFrom1(id, last);
}
function shopFrom1(id, last) {
  if (last.length < 2) return ''; const F = {}, C = {}; for (const m of Object.keys(S.tx)) for (const x of txs(m)) { const n = Insights.fold(x.shop || ''); if (!n || x.cat !== id) continue; if (!F[n] || x.d < F[n]) F[n] = x.d; if (last.includes(m)) ((C[n] ||= {})[m] ||= new Set()).add(x.rid || x.id); }
  return Object.keys(C).filter(n => last.every(m => C[n][m]?.size >= 4)).map(n => +F[n].slice(8) > 5 ? M.add(F[n].slice(0, 7), 1) : F[n].slice(0, 7)).sort().pop() || '';
}
function tips() {
  const now = today(), ms1 = Object.keys(S.tx).filter(m => m < now && txs(m).some(x => !x.chk)).sort();
  if (ms1.length && Math.min(...txs(ms1[0]).filter(x => !x.chk).map(x => +x.d.slice(8))) > 5) ms1.shift();
  const nx = M.add(now, 1), r = planRow(nx);
  return calc().items.filter(i => daily(i) && !i.x.link && !i.x.jar && !i.x.months?.length).map(i => {
    // miesiące bez stałego sklepu zaniżają średnią, więc liczę od pierwszego pełnego miesiąca z kompletem
    const own = ms1.filter(m => spent(m, i.id) > 0), sf = own.length ? shopFrom(i.id, ms1.slice(-2)) : '', use = ms1.filter(m => m >= own[0] && m >= sf).slice(-6), cur = spent(now, i.id);
    const avg = use.length ? Math.round(sum(use, m => spent(m, i.id)) / use.length / 10) * 10 : 0, plan = r.v[i.id];
    return { i, n: use.length, avg, plan, go: use.length >= 2 && !(avg < plan && cur > avg) && Math.abs(avg - plan) > Math.max(20, plan * .07) };
  }).filter(q => q.go);
}
// ---------- podsumowanie, stałe opłaty, ceny ----------
const allTx = () => Object.keys(S.tx).flatMap(txs);
const jarIn = r => sum(calc().items.filter(i => i.jar), i => r.v[i.id]);
const income = m => { const p = planRow(m).in, b = sum(S.inc[m] || [], x => x.amt) + Firm.earned(S.firm, m); return S.incm[m] != null ? [+S.incm[m], 'wpisane'] : b && b >= p / 2 ? [b, 'z wyciągów'] : [p, b ? `w planie, w wyciągach tylko ${n0(b)}` : 'w planie']; };
function fixedAll() {
  const c = calc(), it = new Map(c.items.map(i => [i.id, i])), hid = new Set(S.subs.filter(q => q.off).map(q => q.key));
  // rachunek z fakturą (prąd, internet) też jest opłatą; sklepy, jedzenie, przejazdy i zakłady, choćby powtarzalne, opłatami nie są
  const bill = x => x.it.every(l => l.k === 'rachunki' || l.a < 0), G = {}, R1 = []; for (const x of allTx()) if (!x.it) R1.push(x); else if (bill(x)) { const g = G[gKey(x)]; if (g) g.amt = R.r2(g.amt + x.amt); else R1.push(G[gKey(x)] = { ...x }); }
  const NOFIX = /allegro|amazon|aliexpress|temu|vinted|olx|zalando|decathlon|ikea|rossmann|empik|lotto|fortuna|zaklad|betclic|superbet|oplaty bankowe|podatek od|przesylk|inpost|furgonetka/;
  const L = R1.map(x => { const i = it.get(x.cat), n = x.shop || (i && !daily(i) ? i.name : x.note), key = n && '@' + R.norm(n); return { key, name: x.shop ? shn(x.shop) : n, d: x.d, amt: x.amt, cat: x.cat }; }).filter(x => x.key && x.key !== '@' && !hid.has(x.key) && !Bank.food(x.name) && !isEat(x.name) && !NOFIX.test(Bank.fold(x.name)) && mshopK(x.name) !== 'transport' && !x.key.startsWith('@przelew'));
  return { auto: Insights.fixed(L, iso()), own: S.subs.filter(q => !q.off), hid: hid.size };
}
const PERN = { 1: 'co miesiąc', 2: 'co 2 miesiące', 3: 'co kwartał', 6: 'co pół roku', 12: 'co rok' };
const missing = m => Insights.gaps(S.banks, m, iso()).map(g => `${g.b}: brak wyciągu ${g.all ? 'za ' + mn(m) : g.solid && g.from !== g.to ? `od ${dg(g.from)} do ${dg(g.to)}` : g.from === g.to ? 'za ' + dg(g.from) : 'za część miesiąca'}`);
// ---------- pieniądze za przepracowany miesiąc: co już przyszło, a co się spóźnia ----------
// S.firm.got: umowa:miesiąc -> rozliczone wpłaty ('man', gdy odhaczone ręcznie)
const payGot = (k, m) => S.firm.got?.[k.id + ':' + m], payRev = (k, m) => calc().firm.get(m).by[S.contracts.indexOf(k)] || 0, payOps = (k, m) => Firm.regular(S.firm, S.contracts, k, m);
// część kwoty netto, która zostaje Ci po ZUS, podatku i kosztach za ten miesiąc
const payNet = (k, m, v = payRev(k, m)) => { const q = calc().firm.get(m); return q.rev > 0 ? Math.max(0, q.net * v / q.rev) : 0; };
const payAccs = () => S.accounts.filter(a => Engine.payAcc(a) && +a.amt > .5).map(a => [a, Engine.payMonth(a, S.settings.start)]);
// wpłaty, które przyszły po końcu miesiąca, a konto „Wypłata…” dalej na nie czeka
function payIn() {
  const done = new Set(Object.values(S.firm.got || {}).flat());
  return payAccs().flatMap(([a, m]) => S.contracts.map(k => ({ a, k, m, L: (payGot(k, m) || []).includes('man') ? [] : payOps(k, m).filter(o => o.d > lastOf(m) && !done.has(o.id)) })).filter(q => q.L.length));
}
// termin minął, a faktury za ten miesiąc nie ma w wyciągach; po 45 dniach przestaję przypominać
const payLate = () => [1, 2, 3, 4, 5].flatMap(i => { const m = M.add(today(), -i); return S.contracts.filter(k => Firm.payDay(k, m) && payRev(k, m) > 0 && !payGot(k, m) && !payOps(k, m).length).map(k => { const p = Firm.payDay(k, m); return { k, m, d: Firm.due(p.slice(0, 7), +p.slice(8)) }; }); }).filter(q => q.d < iso() && dd(q.d, iso()) <= 45);
// co się stanie po rozliczeniu: ile dopisać do konta i ile zostanie na „Wypłata…”
function paidPlan(id, m) {
  const k = S.contracts.find(q => q.id === id), a = payAccs().find(q => q[1] === m)?.[0]; if (!k || !a) return null;
  const L = payIn().find(q => q.k === k && q.m === m)?.L || [], all = L.length ? payNet(k, m, sum(L, o => o.amt - o.vat)) : payNet(k, m), last = !S.contracts.some(q => q !== k && payRev(q, m) > 0 && !payGot(q, m) && !payOps(q, m).some(o => o.d <= lastOf(m)));
  const def = last && Math.abs(a.amt - all) <= 15 ? +a.amt : Math.floor(all), t = String(ui.paid ?? ''), v = t.trim() ? Math.max(0, num(t) || 0) : def;
  return { k, a, L, last, def, v, rest: last ? 0 : Math.max(0, R.r2(a.amt - v)) };
}
// wszystko rozliczone, a na „Wypłata…” coś zostało: dwa urządzenia rozliczyły różne wpłaty bez internetu
const payRest = () => payAccs().filter(([a, m]) => { const L = S.contracts.filter(k => payRev(k, m) > 0); return L.length && L.every(k => payGot(k, m)); });
const monN = m => mn(m).split(' ')[0].toLowerCase();
function payNotes() {
  const cov = firmCover().map(p => p[1]).sort().at(-1) || '';
  return payRest().map(([a, m]) => `<div class="note"><span><b>Zapłaty za ${monN(m)} są już rozliczone, a „${esc(a.name)}” ma jeszcze ${zl(a.amt)}.</b> Wyzeruj je i sprawdź saldo konta, na które przyszły pieniądze.</span>${act('payzero', 'Wyzeruj', { 'data-i': a.id, 'data-m': m })}</div>`).join('') + payIn().map(q => `<div class="note"><span><b>${esc(q.k.name)}: wpłynęła zapłata za ${monN(q.m)}.</b> Zdejmij ją z „${esc(q.a.name)}”.</span>${act('dlg', 'Rozlicz', { 'data-v': 'paid', 'data-i': q.k.id, 'data-m': q.m })}</div>`).join('')
    + payLate().map(q => `<div class="note warn"><span><b>${esc(q.k.name)}: termin zapłaty za ${monN(q.m)} minął ${dg(q.d)}.</b> Nie widzę przelewu${cov && cov < q.d ? `, ale wyciąg firmowy mam tylko do ${dg(cov)}` : ''}.</span><span class="row">${bkBtn()}${act('payman', 'Już zapłacone', { 'data-v': q.k.id, 'data-m': q.m }, 'sec')}</span></div>`).join('');
}
// ---------- miesiąc w kilku zdaniach ----------
// bez wpływów z firmy porównanie z przychodem nic by nie mówiło
const noFirm = m => S.incm[m] == null && income(m)[1] === 'z wyciągów' && !Firm.earned(S.firm, m) && calc().firm?.cash?.(m) > 0 && (S.firm.start || S.contracts.map(k => k.from).filter(Boolean).sort()[0] || '').slice(0, 7) < m;
function monShort(m) {
  const pm = M.add(m, -1), t = txs(m), p = txs(pm), out = sum(t, x => x.amt), po = sum(p, x => x.amt), [inn, src] = income(m), r = planRow(m), real = inn > 0 && !/^w planie/.test(src) && !noFirm(m);
  const jar = planOld(m) ? 0 : jarIn(r), ret = sum(calc().items.filter(i => i.type === 'ret'), i => spent(m, i.id) || (planOld(m) ? 0 : r.v[i.id] || 0)), G = {}, k = x => item(x.cat) ? x.cat : ''; for (const x of t) G[k(x)] = (G[k(x)] || 0) + x.amt; for (const x of p) G[k(x)] = (G[k(x)] || 0) - x.amt;
  const ch = p.length ? Object.entries(G).filter(q => Math.abs(q[1]) >= 20).sort((a, b) => b[1] - a[1]) : [], up = ch[0]?.[1] > 0 ? ch[0] : null, dn = ch.at(-1)?.[1] < 0 ? ch.at(-1) : null, one = (q, s) => `${esc(catName(q[0]))} (${s}${n0(Math.abs(q[1]))} zł)`;
  return [real ? `Wpłynęło <b class="nw">${zl(inn)}</b>.` : noFirm(m) ? 'Nie wiem, ile wpłynęło: brakuje przelewów z firmy.' : '',
    `Wydatki: <b class="nw">${zl(out)}</b>${p.length && Math.abs(out - po) >= 1 ? `, o ${zl(Math.abs(out - po))} ${out > po ? 'więcej' : 'mniej'} niż w ${ml(pm).split(' ')[0]}` : ''}.`,
    jar + ret > .5 ? `Odłożone: <b class="nw">${zl(jar + ret)}</b>${[jar > .5 && `skarbonki ${zl(jar)}`, ret > .5 && `emerytura ${zl(ret)}`].filter(Boolean).length > 1 ? ` (skarbonki ${n0(jar)}, emerytura ${n0(ret)})` : jar > .5 ? ' w skarbonkach' : ' na emeryturę'}.` : '',
    up || dn ? [up && `Najbardziej wzrosło: ${one(up, '+')}`, dn && `najbardziej spadło: ${one(dn, '−')}`].filter(Boolean).join(', ').replace(/^n/, 'N') + '.' : ''].filter(Boolean);
}
function alerts() {
  const L = [bqWarn(), payNotes()].filter(Boolean), pm = M.add(today(), -1), up = fixedAll().auto.filter(q => q.up > .01 && !q.gone && dd(q.last, iso()) <= 35);
  if (new Date().getDate() <= 7 && txs(pm).length) L.push(`<div class="note"><span><b>${cap(MN[M.mon(pm) - 1])} za Tobą.</b> ${monShort(pm).slice(0, 3).join(' ')}</span>${act('sumgo', 'Zobacz podsumowanie', { 'data-v': pm })}</div>`);
  for (const q of up.slice(0, 2)) L.push(`<div class="note"><span><b>Droższa opłata: ${esc(q.name)}.</b> Było ${nf2.format(q.was)}, jest ${nf2.format(q.amt)} zł.</span>${act('sumgo', 'Stałe opłaty', { 'data-v': '' })}</div>`);
  return L.join('');
}
const SUM = {
  miesiac(c, tabs) {
    const now = today(), keys = Object.keys(S.tx).filter(m => S.tx[m].length).sort(), lo = [keys[0] || now, now].sort()[0], m = ui.wm && ui.wm >= lo && ui.wm <= now ? ui.wm : now, pm = M.add(m, -1), cur = m === now, lim = cur ? new Date().getDate() : 31;
    const t = txs(m), p = txs(pm).filter(x => +x.d.slice(8) <= lim), out = sum(t, x => x.amt), po = sum(p, x => x.amt), [inn, src] = income(m), r = planRef(m), plan = r.out + r.ret - jarIn(r), bud = out - sum(t.filter(jarTx), x => x.amt);
    const by = L => { const o = {}; for (const x of L) { const k = item(x.cat) ? x.cat : ''; o[k] = (o[k] || 0) + x.amt; } return o; }, A = by(t), B = by(p), ch = p.length ? [...new Set([...Object.keys(A), ...Object.keys(B)])].map(k => [k, (A[k] || 0) - (B[k] || 0)]).filter(q => Math.abs(q[1]) >= 5).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 7) : [], mx = Math.max(1, ...ch.map(q => Math.abs(q[1])));
    const noF = noFirm(m), lf = cur ? leftNow().free : plan - bud;
    const over = Object.keys(A).filter(k => k && !isJar(k) && !jarCat(k, m) && A[k] > (r.v[k] || 0) + .5).map(k => [k, A[k], r.v[k] || 0]).sort((a, b) => b[1] - b[2] - a[1] + a[2]), big = Object.values(t.reduce((o, x) => { const k = x.rid || x.id; (o[k] ||= { n: txName(x), d: x.d, a: 0 }).a += x.amt; return o; }, {})).sort((a, b) => b.a - a.a).slice(0, 5);
    const ms6 = Array.from({ length: 6 }, (_, i) => M.add(m, i - 5)).filter(q => txs(q).length), top = Math.max(1, ...ms6.map(q => sum(txs(q), x => x.amt))), miss = [...missing(m), ...(p.length ? missing(pm) : [])], cmp = cur ? `do ${lim} ${GEN[M.mon(pm) - 1]}` : `w ${ml(pm)}`;
    return `${monthNav(m, lo, now)}${tabs}
    ${!t.length ? `<section class="panel"><p class="mut">Nie ma jeszcze wydatków z tego miesiąca.</p><div class="row">${rcBtns()}${bkBtn()}</div></section>` : ''}
    ${!cur && t.length ? `<section class="panel msum"><h2>${cap(mn(m).split(' ')[0])} w skrócie</h2><ul class="pl">${monShort(m).map(q => `<li>${q}</li>`).join('')}</ul></section>` : ''}<section class="figs">${inn ? fig('Weszło', zl(inn), noF ? 'brakuje wpływów z firmy' : src) : ''}${fig('Wydane', zl(out), p.length ? `${sg(out - po)} zł, bo ${cmp} było ${n0(po)}` : 'brak miesiąca do porównania')}${!inn || noF ? '' : fig(cur ? 'Zostaje na teraz' : 'Zostało', zl(inn - out), inn > out ? Math.round((inn - out) / inn * 100) + '% przychodu' : '', inn - out < 0)}${fig(lf < 0 ? 'Ponad plan' : cur ? 'Możesz jeszcze wydać' : 'Do planu brakuje', zl(Math.abs(lf)), 'plan ' + n0(plan) + (bud < out ? ', bez skarbonek' : '') + (cur && leftNow().bills ? `, ${lf < 0 ? 'razem z' : 'po odłożeniu'} ${n0(leftNow().bills)} na rachunki` : ''), lf < 0)}</section>
    ${junkPanel(m)}${kindMonths(m)}
    ${miss.length ? `<div class="note"><span><b>Dane mogą być niepełne.</b> ${miss.map(esc).join('. ')}.</span></div>` : ''}
    <div class="two"><div class="rows">${over.length ? `<section class="panel"><h2>Ponad plan</h2><div class="bars">${over.map(([k, a, b]) => bar(`${esc(catName(k))}: <span class="nw">${n0(a)} z ${n0(b)}</span>`, `<span class="bad">+${n0(a - b)}</span>`, 100, 'var(--bad)')).join('')}</div></section>` : ''}
      ${ch.length ? `<section class="panel"><h2>Co się zmieniło</h2><p class="sm mut">Porównanie: ${esc(cmp)}.</p><div class="bars">${ch.map(([k, v]) => bar(esc(catName(k)), sg(v), Math.abs(v) / mx * 100, v > 0 ? 'var(--c4)' : 'var(--acc)')).join('')}</div></section>` : ''}
      <section class="panel"><h2>Przychód w ${ml(m)}</h2>${F('Ile naprawdę weszło', inp('incm.' + m, { t: 'opt', ph: n0(income(m)[0]), l: 'Przychód w ' + ml(m) }))}<p class="sm mut">Puste pole: biorę wpływy z wyciągów, a gdy ich nie ma albo to mniej niż połowa planu, kwotę z planu.</p></section></div>
    <div class="rows">${big.length ? `<section class="panel"><h2>Największe wydatki</h2><div class="list">${big.map(x => `<div class="li" style="grid-template-columns:minmax(0,1fr) auto"><span>${esc(x.n)}<small class="mut" style="display:block">${dg(x.d)}</small></span><b class="nw">${nf2.format(x.a)}</b></div>`).join('')}</div></section>` : ''}
      ${ms6.length > 1 ? `<section class="panel"><h2>Ostatnie miesiące</h2><div class="bars">${ms6.map(q => { const v = sum(txs(q), x => x.amt); return bar(cap(mn(q)), n0(v), v / top * 100, q === m ? 'var(--acc)' : 'var(--c1)'); }).join('')}</div></section>` : ''}</div></div>`;
  },
  oplaty(c, tabs) {
    const { auto, own, hid } = fixedAll(), live = auto.filter(q => !q.gone), old = auto.filter(q => q.gone), yr = sum(live, q => q.year) + sum(own, q => q.amt * 12 / (q.per || 1));
    const row = q => { const i = item(q.cat); return `<div class="pr"><span>${esc(q.name)}<small>${PERN[q.per]}, ostatnio ${dg(q.last)}${q.gone ? '' : `, następna około ${dg(q.next)}`}</small>${q.up > .01 ? `<small class="bad">zdrożało o ${nf2.format(q.up)} zł, było ${nf2.format(q.was)}</small>` : q.up < -.01 ? `<small class="good">potaniało o ${nf2.format(-q.up)} zł</small>` : ''}</span><span class="r nw"><b>${nf2.format(q.amt)}</b><small>${n0(q.year)} na rok</small></span><div class="row acts">${i ? `<span class="mut sm">W planie: ${esc(i.name)}</span>` : q.gone ? '' : act('subplan', 'Dodaj do planu', { 'data-v': q.key })}${act('suboff', 'To nie stała opłata', { 'data-v': q.key }, 'gh')}</div></div>`; };
    return `<div class="head"><h1>Stałe opłaty: ${zl(yr)} na rok</h1>${act('add', 'Dodaj ręcznie', { 'data-v': 'sub' })}</div>${tabs}
    ${live.length ? `<section class="panel"><div class="head"><h2>Znalezione w wydatkach</h2><span class="mut nw">${n0(sum(live, q => q.year) / 12)} zł na miesiąc</span></div><div>${live.map(row).join('')}</div></section>` : `<section class="panel"><h2>Nic jeszcze nie znalazłem</h2><p class="mut">Opłatę rozpoznaję, gdy ta sama firma pobierze podobną kwotę przynajmniej dwa razy, w równym odstępie. Wczytaj wyciągi z co najmniej dwóch miesięcy, najlepiej z całego roku.</p><div class="row">${bkBtn()}</div></section>`}
    ${own.length ? `<section class="panel"><h2>Dodane ręcznie</h2><div class="list">${own.map(q => { const p = `subs.#${q.id}`; return `<div class="li" style="grid-template-columns:minmax(0,1fr) 44px"><div class="form">${F('Nazwa', txt(p + '.n'))}${F('Kwota', inp(p + '.amt'))}${F('Jak często', sel(p + '.per', Object.entries(PERN), 'Jak często'))}</div>${X(p, q.n)}</div>`; }).join('')}</div></section>` : ''}
    ${old.length ? `<section class="panel"><h2>Przestały przychodzić</h2><div>${old.map(row).join('')}</div></section>` : ''}
    ${clubPanel()}${feePanel()}${hid ? `<div>${act('subshow', `Przywróć ukryte (${hid})`, {}, 'gh')}</div>` : ''}`;
  }
};

// kibic: ile kosztuje sezon (lipiec–czerwiec) i jeden mecz
const CLUBS = [['Legia', /\blegia\b/], ['Lech Poznań', /lech poznan/], ['Widzew', /\bwidzew\b/], ['Wisła Kraków', /wisla krakow/], ['Górnik Zabrze', /gornik zabrze/], ['Jagiellonia', /jagiellonia/], ['Pogoń Szczecin', /pogon szczecin/], ['Raków', /rakow czest/], ['Cracovia', /cracovia/]], KARN = 300;
const seasOf = d => { const y = +d.slice(0, 4); return +d.slice(5, 7) >= 7 ? y : y - 1; }, seasN = y => `${y}/${String(y + 1).slice(2)}`, clubSt = n => S.streams.find(x => /karnet/i.test(x.name) && Insights.fold(x.name).includes(Insights.fold(n)));
function clubAll() {
  const o = []; for (const [n, re] of CLUBS) { const L = allTx().filter(x => x.shop && re.test(Insights.fold(x.shop)) && x.amt > 0); if (!L.length) continue; const Y = {}; for (const x of L) (Y[seasOf(x.d)] ||= []).push(x); o.push({ n, Y, k: L.filter(x => x.amt >= KARN).sort((a, b) => a.d < b.d ? 1 : -1)[0] }); } return o;
}
// karnet to wszystkie mecze ligowe u siebie (18 drużyn, więc 17), a osobne bilety to puchary i dodatkowe
const LIGA = 17, clubK = x => x.amt >= KARN ? 'k' : /fanstore|sklep|store/i.test(x.shop) ? 's' : 'b';
function clubPanel() {
  return clubAll().map(c => {
    const ys = Object.keys(c.Y).map(Number).sort((a, b) => b - a), now = seasOf(iso()), y = ys.includes(now) ? now : ys[0], st = clubSt(c.n), sm = q => { const o = { k: 0, b: 0, s: 0, n: 0 }; for (const x of c.Y[q]) { const t = clubK(x); o[t] += x.amt; if (t === 'b') o.n++; } o.t = o.k + o.b + o.s; o.m = (o.k ? LIGA : 0) + o.n; return o; }, z = sm(y), old = ys.filter(q => q !== y);
    const row = (t, d, a) => a ? `<div class="row sp"><span>${t}<small class="mut" style="display:block">${d}</small></span><b class="nw">${nf2.format(a)}</b></div>` : '', dt = t => c.Y[y].filter(x => clubK(x) === t).map(x => dg(x.d)).sort().join(', ');
    return `<section class="panel"><div class="head"><h2>${esc(c.n)}, sezon ${seasN(y)}</h2><b class="nw">${zl(z.t)}</b></div><div class="list">${row('Karnet', `${LIGA} meczów ligi u siebie, ${zl(z.k / LIGA)} za mecz`, z.k)}${row('Puchary i dodatkowe bilety', `${z.n} ${plur(z.n, 'zakup', 'zakupy', 'zakupów')}: ${dt('b')}`, z.b)}${row('Sklep kibica', dt('s'), z.s)}</div>
    ${z.m ? `<p>Razem z biletami jeden mecz wychodzi <b class="nw">${zl((z.k + z.b) / z.m)}</b>.</p>` : ''}
    ${old.length ? `<p>Wcześniej: ${old.map(q => `${seasN(q)} ${zl(sm(q).t)}`).join(', ')}.</p>` : ''}${st ? `<p>Karnet jest w planie: ${esc(st.name)}.</p>` : c.k ? `<div class="note"><span><b>Karnet kupujesz co roku?</b> Ostatnio ${zl(c.k.amt)}, ${dg(c.k.d)}.</span>${act('karn', 'Dodaj do planu', { 'data-v': c.n })}</div>` : ''}</section>`;
  }).join('');
}
let blC = {}; const isBelka = x => { if (/^Podatek od odsetek/.test(x.shop || '')) return true; if (!/^Op[łl]aty bankowe$/.test(x.shop || '')) return false; if (blC.i !== S.inc) { const D = {}; for (const i of Object.values(S.inc).flat()) if (/odset/i.test(i.nm)) (D[i.d] ||= []).push(i.amt); blC = { i: S.inc, D }; } return x.amt > .02 && (blC.D[x.d] || []).some(a => Math.abs(x.amt - a * .19) <= .011); };
// ---------- zysk z lokat i kont ----------
// wpływ podpisany nazwą banku i równe 19% pobrane tego samego dnia: to odsetki i podatek od nich
const bankInt = s => { const O = []; for (const m in s.inc) for (const i of s.inc[m]) if (/bank/.test(Insights.fold(i.nm)) && !/odset|premia|nagrod/.test(Insights.fold(i.nm))) { const x = (s.tx[m] || []).find(x => x.d === i.d && x.shop === i.nm && !x.rid && Math.abs(x.amt - i.amt * .19) <= .011); if (x) O.push([i, x]); } return O; };
const bankIntFix = () => { if (!S?.settings?.start || ui.dlg || !bankInt(S).length) return 0; let n = 0; quiet(s => { n = 0; for (const [i, x] of bankInt(s)) { const b = i.nm.replace(/ ?(S\.? ?A\.?|Sp[oó][łl]ka Akcyjna)$/i, ''); i.nm = 'Odsetki, ' + b; x.shop = 'Podatek od odsetek'; x.note ||= b; n++; } }); return n; };
const BONUS = /premia z banku|wyplata nagrod|moneyback|cashback/i, depIn = () => { const O = {}; for (const m in S.inc) for (const i of S.inc[m]) { const k = /odset/i.test(i.nm) ? 'i' : BONUS.test(Insights.fold(i.nm)) ? 'b' : ''; if (k) (O[m] ||= { i: 0, b: 0 })[k] += i.amt; } for (const m in S.tx) for (const x of S.tx[m]) if (isBelka(x) && x.amt > 0) (O[m] ||= { i: 0, b: 0 }).i -= x.amt; return O; };
const dep12 = () => { const O = depIn(), M12 = Array.from({ length: 12 }, (_, i) => M.add(today(), i - 11)); return { i: sum(M12, m => O[m]?.i || 0), b: sum(M12, m => O[m]?.b || 0), O }; };
// na rękę, po 19% podatku; lokata: cały okres, konto: miesiąc
const depNet = a => { const r = +a.rate || 0, v = Engine.accAmt(S, a); if (!(r > 0) || !(v > 0)) return null; const mon = v * r / 1200 * .81, days = a.until && a.from ? Math.round((new Date(a.until) - new Date(a.from)) / 864e5) : 0; return { mon, all: days > 0 ? v * r / 100 * days / 365 * .81 : null, days }; }, depOn = a => !a.until || a.until >= iso();
const depSay = a => { const q = depNet(a), t = a.until ? `${depOn(a) ? 'do' : 'skończyła się'} ${dg(a.until)} ${a.until.slice(0, 4)}` : ''; return [+a.rate ? `${nf2.format(+a.rate).replace(/,?0+$/, '')}%` : 'wpisz oprocentowanie', t, a.until && +a.rate && !a.from ? 'wpisz początek lokaty' : ''].filter(Boolean).join(', '); };
function depPanel() {
  const q = dep12(), L = S.accounts.filter(a => !a.link && (a.until || +a.rate)), on = L.filter(a => depOn(a) && depNet(a)), mon = sum(on, a => depNet(a).mon), V = Array.from({ length: 6 }, (_, i) => M.add(today(), i - 5)).map(m => [m, Math.max(0, q.O[m]?.i || 0)]), top = Math.max(1, ...V.map(v => v[1]));
  return `<section class="panel" id="dep"><div class="head"><h2>Zysk z lokat i kont</h2><b class="nw">${zl(q.i)}</b></div><p>${q.i > .5 ? 'Tyle odsetek wpłynęło przez ostatnie 12 miesięcy, już po podatku.' : 'Odsetki pojawią się tu z wyciągów.'}</p>
  ${q.b > .5 ? `<div class="row sp" style="flex-wrap:nowrap"><span>Do tego premie, nagrody i cashback</span><b class="nw">${zl(q.b)}</b></div>` : ''}
  ${q.i > .5 ? `<div class="bars">${V.map(([m, v]) => bar(cap(mn(m)), n0(v), v / top * 100, m === today() ? 'var(--acc)' : 'var(--c1)')).join('')}</div>` : ''}
  <h3>Twoje lokaty i konta</h3>${L.length ? `<div class="list">${L.map(a => { const n = depNet(a); return `<button type="button" class="li dpl" data-a="dep" data-v="${a.id}"><span>${esc(a.name)}<small class="mut">${depSay(a)}</small></span><span class="r">${n ? `<b class="nw">+${zl(n.all ?? n.mon)}</b><small class="mut">${n.all != null ? 'za cały okres' : 'miesięcznie'}</small>` : '<b>Uzupełnij</b>'}</span></button>`; }).join('')}</div>` : ''}
  <select id="lokadd" data-lok="1" data-v="" aria-label="Dodaj lokatę lub konto z odsetkami">${opt('', 'Dodaj konto z odsetkami…', '')}${S.accounts.filter(a => !L.includes(a) && !a.link).map(a => opt(a.id, a.name, '')).join('')}</select>
  ${mon >= 1 ? `<p>Przy tym oprocentowaniu zarabiasz ok. <b class="nw">${zl(mon)}</b> miesięcznie na rękę.</p>` : ''}</section>`;
}
// opłaty banków osobno od podatku od odsetek; starsze wpisy mają jedną nazwę, więc podatek poznaję po 19% odsetek z tego dnia
function feePanel() {
  const y = iso().slice(0, 4), T = allTx().filter(x => x.d.startsWith(y) && /^(Op[łl]aty bankowe|Podatek od odsetek)$/.test(Bank.shop(x.shop || ''))), tax = isBelka; if (!T.length) return '';
  const P = T.filter(tax), O = T.filter(x => !tax(x)), G = {}; for (const x of O) (G[x.note || 'Bank nieznany'] ||= []).push(x); const L = Object.entries(G).map(([b, a]) => [b, sum(a, x => x.amt), a.length]).sort((a, b) => b[1] - a[1]);
  return `<section class="panel"><div class="head"><h2>Opłaty bankowe</h2><span class="mut nw">w ${y}: <b>${zl(sum(O, x => x.amt))}</b></span></div>${L.map(([b, a, n]) => `<div class="row sp"><span>${esc(b)}, ${n} ${plur(n, 'opłata', 'opłaty', 'opłat')}</span><b class="nw">${nf2.format(a)}</b></div>`).join('')}${G['Bank nieznany'] ? '<p>Nazwę banku zapisuję od teraz, starsze opłaty jej nie mają.</p>' : ''}${P.length ? `<div class="row sp"><span>Podatek od odsetek, pobiera go każdy bank</span><b class="nw">${nf2.format(sum(P, x => x.amt))}</b></div>` : ''}</section>`;
}
// ten sam sklep pod kilkoma nazwami: ucięta końcówka, forma prawna, dopisany adres albo rodzaj lokalu
const SMG = /^(piekarnia|sklep\w*|firmowy|grill|cafe|kawiarnia|restauracja|bar|market|punkt|warszawa|warsaw|warsz|krakow|poznan|gdansk|wroclaw|polska|poland|bank|online|kebap|kebab|cukiernia|delikatesy|apteka|przychodnia|klinika|kiosk|kwiaciarnia|fundacja|galeria|studio|salon|ul|filia|sp|spolka|z|o|oo|s|a|c|sa|sc|nr|i|w|\d+)$/;
const smC = {}; function samePairs() {
  if (smC.t === S.tx && smC.s === S.settings) return smC.v; const N = {}, no = new Set(S.settings.nzno || []);
  for (const x of allTx()) { if (!x.shop || person(x.shop) || Bank.shop(x.shop) === Bank.NONAME || isAtm(x.shop)) continue; const n = shn(x.shop); (N[n] ||= { n, c: 0, k: new Set(), w: Insights.fold(n).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(Boolean) }).c++; N[n].k.add(shKey(x.shop)); }
  const L = Object.values(N), D = g => g.w.filter(z => !SMG.test(z)), out = [], used = new Set();
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], A = D(a), B = D(b), x = A.join(' '), y = B.join(' '); if (x.length < 4 || y.length < 4) continue; const [p, q] = x.length < y.length ? [x, y] : [y, x], [P, Q] = x.length < y.length ? [A, B] : [B, A];
    if (!(x === y || p.length >= 8 && q.startsWith(p) && q[p.length] !== ' ' || P[0].length >= 6 && P.length > 1 && P.every((z, i) => Q[i] === z))) continue; const cut = x !== y && q.startsWith(p) && q[p.length] !== ' ', lg = x.length > y.length, [m, o] = x !== y ? cut === lg ? [a, b] : [b, a] : a.c > b.c || a.c === b.c && a.n.length >= b.n.length ? [a, b] : [b, a], id = [m.n, o.n].sort().join('|'); if (no.has(id) || used.has(o.n)) continue; used.add(o.n); out.push({ id, a: m, b: o }); }
  Object.assign(smC, { t: S.tx, s: S.settings, v: out }); return out;
}
// płatności bez nazwy sklepu: bank jej nie podał, więc wskazujesz zamówienie albo wpisujesz sam
const nnL = () => allTx().filter(x => x.shop && !x.rid && !x.nn && !x.it?.length && Bank.shop(x.shop) === Bank.NONAME).sort((a, b) => a.d < b.d ? 1 : -1);
const nnHit = x => { const G = {}; for (const m of [-1, 0, 1].map(i => M.add(x.d.slice(0, 7), i))) for (const t of txs(m)) if (!t.bid && t.id !== x.id && !Bank.food(t.shop || '') && t.d >= addD(x.d, -5) && t.d <= addD(x.d, 10)) (G[gKey(t)] ||= []).push(t); return Object.entries(G).map(([k, P]) => ({ k, P, a: R.r2(sum(P, gross)) })).filter(g => Math.abs(g.a - gross(x)) <= gross(x) * .03).sort((a, b) => Math.abs(a.a - gross(x)) - Math.abs(b.a - gross(x))).slice(0, 2); };
const ordLine = () => { const a = samePairs().length, b = nnL().length; return (a ? `<div class="ib"><span><b>${a === 1 ? 'Jeden sklep ma dwie nazwy?' : `${a} ${plur(a, 'sklep', 'sklepy', 'sklepów')} pod dwiema nazwami?`}</b></span>${act('smo', 'Pokaż')}</div>` : '') + (b ? `<div class="ib"><span><b>${b} ${plur(b, 'płatność', 'płatności', 'płatności')} w internecie bez nazwy sklepu</b></span>${act('nno', 'Uzupełnij')}</div>` : ''); };
// ---------- zakupy ----------
const rcLines = () => allTx().flatMap(x => (x.it || []).filter(l => !l.z).map(l => ({ ...l, shop: x.shop || 'Sklep', d: x.d, cat: x.cat })));
// jeden paragon może mieć kilka wpisów, po jednym na kategorię
function receipts() {
  const G = {};
  for (const m in S.tx) for (const x of S.tx[m]) if (x.it?.length || x.rid) { const k = x.rid || x.id, g = G[k] ||= { k, shop: x.shop || 'Sklep', d: x.d, sum: 0, my: 0, parts: [], it: [] }; g.sum += gross(x); g.my += x.amt; g.zw = R.r2((g.zw || 0) + (x.zw || 0)); if (x.zs) g.z = x.zs; if (x.bid) g.bid = 1; if (x.fx) g.fx = { ...x.fx, a: R.r2((g.fx?.a || 0) + x.fx.a) }; g.parts.push({ x, m }); g.it.push(...(x.it || [])); }
  return Object.values(G).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
}
// co przyszło ostatnio z rozszerzenia i co się z tym stało
function recLog() {
  const g = FIN && LS('fin-rc-log'); if (!g?.by) return ''; const y = d => d ? `${dg(d)} ${d.slice(0, 4)}` : '?';
  return `<section class="panel"><h2>Ostatnie pobranie ze sklepów, ${dg(g.at)}</h2>${Object.entries(g.by).map(([s, [n, a, o, b, f, t]]) => `<p><b>${esc(s)}: ${n}</b>, od ${y(f)} do ${y(t)}<br><span class="mut">nowe ${a}, już zapisane ${o}, nieodczytane ${b}</span></p>`).join('')}<p class="sm mut">Jeśli którejś daty tu nie ma, sklep jej nie oddał albo „Pobieraj od” w rozszerzeniu było późniejsze.</p></section>`;
}
// od 2027 pokazuję przy paragonie, czy ma płatność z wyciągu; „brak” dopiero, gdy wyciągi ze wszystkich prywatnych kont obejmują ten dzień z zapasem na księgowanie
const PAY0 = '2027-01-01', PAYT = { ok: 'jest w banku', no: 'brak w wyciągu', wait: 'czeka na wyciąg' };
function payOf(g) {
  if (g.d < PAY0) return ''; if (g.bid) return 'ok';
  // liczą się konta, z których dane przychodziły w ostatnim miesiącu przed zakupem; ZEN księguje płatność nawet 5 dni po niej
  const B = Object.values(S.banks).filter(L => L.some(p => p[1] >= addD(g.d, -31))), e = addD(g.d, 5);
  return B.length && B.every(L => L.some(([a, b]) => a <= g.d && e <= b)) ? 'no' : 'wait';
}
// płatności z wyciągów w sklepach, które oddają paragony, a do których paragonu nie ma
function noRc(since = '') {
  const G = {}; let from = '9', n = 0;
  for (const x of allTx()) if (x.d >= since && x.bid && !x.rid && !x.it?.length) { const s = [['biedronka', 'Biedronka'], ['zabka', 'Żabka'], ['kaufland', 'Kaufland']].find(([k]) => Insights.fold(x.shop || '').includes(k)); if (!s) continue; const g = G[s[1]] ||= [s[1], 0, 0, x.d]; g[1]++; g[2] += gross(x); if (x.d < g[3]) g[3] = x.d; if (x.d < from) from = x.d; n++; }
  return n ? { n, from, by: Object.values(G).sort((a, b) => b[1] - a[1]) } : null;
}
// paragon w trzech kolumnach: nazwa, waga, cena; kaucje w jednej linii na końcu, bo butelki wracają do sklepu
const isDep = l => !l.w && Slownik.deposit(l.n), rcCnt = L => L.filter(l => !isDep(l)).length, rcPos = L => { const n = rcCnt(L); return `${n} ${plur(n, 'pozycja', 'pozycje', 'pozycji')}`; };
function rcL(L0) {
  const L = [], K = {}; for (const l of L0) { if (isDep(l)) continue; const q = l.q > 0 ? l.q : 1, k = l.z || l.pr || l.w ? '' : l.n + '|' + R.r2(l.a / q); if (k && K[k]) { K[k].q = R.r2(K[k].q * 1000 + q * 1000) / 1000; K[k].a = R.r2(K[k].a + l.a); } else { const c = { ...l, q }; L.push(c); if (k) K[k] = c; } }
  const row = (n, z, a, t = '', c = '') => `<div class="rl${c}"${t ? ` title="${esc(t)}"` : ''}><span>${n}</span><span class="nw">${z}</span><span class="nw">${a}</span></div>`, D1 = L0.filter(isDep), da = sum(D1, l => l.a), dn = sum(D1, l => l.q > 0 ? l.q : 1);
  return `<div class="rls">${L.map(l => { const o = lNice(l), f = l.q % 1 ? nfi.format(l.q) + ' kg' : l.q > 1 ? o.z ? `${l.q} × ${o.z}` : l.q + ' szt.' : o.z; return row(l.z ? `<s>${esc(o.n)}</s> <b>oddane</b>` : esc(o.n) + (o.b ? ` <small>${esc(o.b)}</small>` : '') + (l.pr ? ` <span class="mut">(${esc(prTxt(l.pr))})</span>` : ''), f, nf2.format(l.a), o.n === l.n ? '' : l.n, l.z ? ' zwr' : ''); }).join('')}${D1.length ? row(da < 0 ? 'Zwrot kaucji' : 'Kaucja za butelki i puszki', dn > 1 && dn % 1 === 0 ? dn + ' szt.' : '', nf2.format(da), '', ' dep') : ''}</div>`;
}
const rcRaw = L => L.some(l => !l.w && !l.rest && !isDep(l) && Slownik.nice(l.n).n !== l.n) ? `<div class="rcn"><span>Nazwy</span>${seg('rcraw', [['', 'Czytelne'], ['1', 'Z paragonu']], ui.rcr ? '1' : '')}</div>` : '';
const rcB = g => `${rcRaw(g.it)}<div class="row">${g.parts.map(({ x, m }) => act('txedit', `Popraw: ${esc(catName(x.cat))} ${nf2.format(x.amt)}`, { 'data-v': x.id, 'data-m': m })).join('')}${act('zwopen', g.zw || g.z?.w ? 'Zwrot: zmień' : 'Zwrot', { 'data-k': g.k })}${act('propen', 'Prezent', { 'data-k': g.k })}${act('gwadd', 'Dodaj gwarancję', { 'data-k': g.k })}</div>`;
// produkty z paragonów na dwóch poziomach: konkretny produkt i rodzaj; liczone raz na zmianę danych
const pinfo = n => Insights.info(n, S.prod), ptypes = () => [...new Set([...Slownik.types, ...Object.values(S.prod).filter(p => p.h).map(p => p.t)])].sort((a, b) => a.localeCompare(b, 'pl'));
const PC = {}, BAG = /^(opakowan|reklam|torb|torebk|kaucj)/;
function prodAll() {
  if (PC.a === S.tx && PC.b === S.prod && PC.c === S.same && PC.d === iso()) return PC.v;
  Object.assign(PC, { a: S.tx, b: S.prod, c: S.same, d: iso() }); return PC.v = prodMake();
}
let prR = {}; const prodIn = r => !r ? prodAll() : prR.tx === S.tx && prR.p === S.prod && prR.s === S.same && prR.a === r.a && prR.b === r.b ? prR.v : (prR = { tx: S.tx, p: S.prod, s: S.same, a: r.a, b: r.b, v: prodMake(r) }).v;
function prodMake(r) {
  const L0 = rcLines(), L = r ? L0.filter(l => okIn(l.d, r)) : L0, M1 = Insights.maps(L0, S.prod, S.same), now = iso(), ks = p => [...new Set(p.obs.map(o => Insights.pkey(o.n)))];
  const TY = Insights.products(L, M1.ty, now), IT = Insights.products(L, M1.it, now), vars = {};
  for (const p of IT) { p.names = ks(p); p.i = pinfo(p.n); p.name = p.i.name; p.tk = M1.ty[p.names[0]]; p.type = p.tk; vars[p.tk] = (vars[p.tk] || 0) + 1; }
  for (const p of TY) { p.names = ks(p); p.name = p.k.startsWith('t:') ? cap(pinfo(p.n).t) : p.n; p.tk = p.k; p.vars = vars[p.k] || 1; }
  const ty = ptypes();
  return { L, IT, TY, ty };
}
const prodTodo = () => { const N = {}; for (const l of rcLines()) if (l.a > 0 && !/^(kaucja|zakupy$|nieodczytana)/i.test(l.n)) { const k = Insights.pkey(l.n); if (k && !S.prod[k] && !Slownik.type(l.n) && !Slownik.nameless(l.n) && !l.w && !WEB.test(l.shop)) N[k] = l.n; } return Object.values(N); };
const until = d => { const n = daysTo(d); return n < 0 ? 'minęło ' + dg(d) : n === 0 ? 'dziś ostatni dzień' : `jeszcze ${n} ${plur(n, 'dzień', 'dni', 'dni')}`; };
const addD = (d, n) => { const x = pd(d); x.setDate(x.getDate() + n); return iso(x); };
const gwEnd = g => { if (!g.d || !+g.mies) return null; const y = M.add(g.d.slice(0, 7), +g.mies); return `${y}-${D2(Math.min(+g.d.slice(8), dim(y)))}`; }, gwRet = g => g.d && +g.dni ? addD(g.d, +g.dni) : null;
// ---------- sprzęt i prezenty ----------
function techList() {
  const L = []; for (const m in S.tx) for (const x of S.tx[m]) {
    const it = (x.it || []).map((l, i) => ({ l, i })), base = { k: gKey(x), id: x.id, shop: x.shop || '', d: x.d };
    if (it.length) for (const { l, i } of it) { if (l.z || !(l.a > 0)) continue; if (lKind(l) === 'elektronika' || /^zakupy$/i.test(l.n) && tShop.test(Insights.fold(x.shop || ''))) L.push({ ...base, i, n: /^zakupy$/i.test(l.n) ? 'Zakup: ' + x.shop : l.n, a: l.a, pr: l.pr }); }
    else if (x.amt > 0 && (tShop.test(Insights.fold(x.shop || '')) || Slownik.tech(x.note || ''))) L.push({ ...base, i: -1, n: x.note || x.shop, shop: x.note ? x.shop || '' : '', a: x.amt, pr: x.pr });
  }
  return L.sort((a, b) => a.d < b.d ? 1 : -1);
}
const zIdx = q => { const g = zGroup(q.k); return q.i < 0 || !g ? -1 : g.it.indexOf(zParts(S, q.k).find(x => x.id === q.id)?.it?.[q.i]); };
const prTxt = p => p === 1 || p === '1' ? 'prezent' : 'prezent dla: ' + p;
function techPanel() {
  const L = techList(), y = iso().slice(0, 4), n = ui.tn || 8, Y = L.filter(q => q.d.startsWith(y)); if (!L.length) return '<section class="panel"><h2>Elektronika</h2><p class="mut">Sam wyłapię tu sprzęt z paragonów, faktur, Allegro, Amazona i sklepów z elektroniką.</p></section>';
  // drobiazgi (kable, etui, paski) zwinięte, a przyciski dopiero po kliknięciu
  const big = L.filter(q => q.a >= 100), sm = L.filter(q => q.a < 100), row = q => { const w = S.gwar.find(g => g.k === q.k && (g.n === q.n || L.filter(z => z.k === q.k).length === 1)), i = zIdx(q), id = q.id + '.' + q.i, op = ui.to === id; return `<div class="li tech${op ? ' on' : ''}"><button type="button" class="ln" data-a="techo" data-k="${esc(id)}" aria-expanded="${op}"><span class="nt">${esc(q.n)}</span><small>${esc([q.shop, `${dg(q.d)} ${q.d.slice(0, 4)}`, w ? gwEnd(w) ? 'gwarancja do ' + dg(gwEnd(w)) + ' ' + gwEnd(w).slice(0, 4) : 'gwarancja' : '', q.pr ? prTxt(q.pr) : ''].filter(Boolean).join(', '))}</small></button><b class="nw">${nf2.format(q.a)}</b>${op ? `<span class="row">${w ? '' : act('gwadd', 'Dodaj gwarancję', { 'data-k': q.k, 'data-i': i })}${act('propen', q.pr ? 'Zmień prezent' : 'Prezent', { 'data-k': q.k, 'data-i': i }, 'gh')}</span>` : ''}</div>`; };
  return `<section class="panel"><div class="head"><h2>Elektronika</h2>${Y.length ? `<span class="mut nw">w ${y}: <b>${zl(sum(Y, q => q.a))}</b></span>` : ''}</div>${big.length ? `<div class="list">${big.slice(0, n).map(row).join('')}</div>` : ''}${big.length > n ? `<div>${act('techmore', `Pokaż więcej (${big.length - n})`)}</div>` : ''}${sm.length ? `<div>${act('techs', `${ui.ts ? '▴' : '▾'} Drobiazgi do 100 zł (${sm.length}), razem ${zl(sum(sm, q => q.a))}`, { 'aria-expanded': String(!!ui.ts) }, 'gh')}</div>${ui.ts ? `<div class="list">${sm.map(row).join('')}</div>` : ''}` : ''}</section>`;
}
// ---------- ubrania ----------
const WEARK = [['Dodatki', /okular|bizut|szalik|\brekawy|\bwkladki\b|zapietk|sznurow/], ['Spodnie', /spodenk|kolarsk/], ['Skarpety i bielizna', /skarpet|bokser|majtk|\bslip|bielizn|biustonosz/], ['Buty', /\bbut(y|ow)\b|sneaker|obuwi|klapk|kapcie|sandal|trampk|trzewik|polbut/], ['Bluzy i kurtki', /bluz|kurtk|plaszcz|swet(er|ry)|\bpolar(ow\w*)?\b|kamizel|marynark/], ['Koszulki i koszule', /shirt|koszul|\btank\b|\btop\b|\bpolo\b/], ['Spodnie', /spodni|spodenk|jeans|szort|leggins|\bchino|\bdres/]];
const wearK = n => { const t = Insights.fold(n); return WEARK.find(q => q[1].test(t))?.[0] || 'Dodatki'; };
const WSHOP = /\b(medicine|zalando|reserved|zara|h ?&? ?m|cropp|sinsay|mohito|house|4f|adidas|nike|ccc|eobuwie|modivo|answear|deichmann|vinted)\b/, WR = 'ubrania i dodatki';
function wearList() {
  const L = [], G = {}; for (const m in S.tx) for (const x of S.tx[m]) {
    const base = { k: gKey(x), id: x.id, shop: x.shop || '', d: x.d };
    if (x.it?.length) x.it.forEach((l, i) => {
      if ((l.w ? l.k : isMail(x) ? mailK(l.n, x.shop) || l.k : isWeb(x) ? Slownik.net(l.n) : l.k) !== WR || l.rest || EXTRA.test(l.n) || MTAIL.test(Insights.fold(l.n)) || !(l.a > 0)) return;
      // dwie takie same sztuki z jednego zamówienia w jednym wierszu
      const key = [base.k, l.n, l.z ? 1 : 0, l.pr || ''].join('|'), q = +l.q > 1 && Number.isInteger(+l.q) ? +l.q : 1, o = G[key]; if (o) { o.a = R.r2(o.a + l.a); o.q += q; } else L.push(G[key] = { ...base, i, n: l.n, a: l.a, q, z: !!l.z, pr: l.pr, t: wearK(l.n) });
    }); else if (WSHOP.test(Insights.fold(x.shop || '')) && gross(x) > 0) L.push({ ...base, i: -1, n: 'Zakup: ' + x.shop, shop: '', a: gross(x), q: 1, z: !(x.amt > 0), t: 'Bez paragonu' });
  }
  return L.sort((a, b) => a.d < b.d ? 1 : -1);
}
function wearPanel() {
  const A1 = wearList(), L = A1.filter(q => !q.z), y = iso().slice(0, 4), Y = L.filter(q => q.d.startsWith(y)), Z = A1.filter(q => q.z && q.d.startsWith(y)); if (!A1.length) return '<section class="panel"><h2>Ubrania</h2><p class="mut">Zbiorę tu ubrania, buty i dodatki z faktur, Allegro, Amazona i sklepów odzieżowych.</p></section>';
  const N = {}; for (const q of L) N[q.t] = (N[q.t] || 0) + q.q; const T = Object.keys(N).sort((a, b) => N[b] - N[a]), on = N[ui.ub] ? ui.ub : '', V = on ? L.filter(q => q.t === on) : L, n = ui.un || 10, ps = q => sum(q, z => z.q);
  const row = q => { const id = 'u' + q.id + '.' + q.i, op = ui.to === id, w = zGroup(q.k)?.z?.w, i = zIdx(q); return `<div class="li tech${op ? ' on' : ''}"><button type="button" class="ln" data-a="techo" data-k="${esc(id)}" aria-expanded="${op}"><span class="nt">${q.q > 1 ? q.q + ' × ' : ''}${esc(q.n)}</span><small>${esc([q.shop, `${dg(q.d)} ${q.d.slice(0, 4)}`, w ? 'zamówienie czeka na zwrot' : '', q.pr ? prTxt(q.pr) : ''].filter(Boolean).join(', '))}</small></button><b class="nw">${nf2.format(q.a)}</b>${op ? `<span class="row">${act('zwopen', w ? 'Zwrot: zmień' : 'Zwrot', { 'data-k': q.k })}${act('propen', q.pr ? 'Zmień prezent' : 'Prezent', { 'data-k': q.k, 'data-i': i }, 'gh')}</span>` : ''}</div>`; };
  return `<section class="panel"><div class="head"><h2>Ubrania</h2>${Y.length ? `<span class="mut nw">w ${y}: <b>${zl(sum(Y, q => q.a))}</b>, ${ps(Y)} szt.</span>` : ''}</div>${T.length > 1 ? `<div class="chips">${[['', 'Wszystko'], ...T.map(t => [t, `${t} ${N[t]}`])].map(([k, t]) => act('ubt', t, { 'data-v': k, 'aria-pressed': String(on === k) })).join('')}</div>` : ''}${V.length ? `<div class="list">${V.slice(0, n).map(row).join('')}</div>` : '<p class="mut">Wszystko oddane.</p>'}${V.length > n ? `<div>${act('ubmore', `Pokaż więcej (${V.length - n})`)}</div>` : ''}${Z.length ? `<p class="mut">Oddane w ${y}: ${ps(Z)} szt. na ${zl(sum(Z, q => q.a))}, nie liczę ich w sumie.</p>` : ''}</section>`;
}
function giftPanel() {
  const y = iso().slice(0, 4), L = []; for (const m in S.tx) for (const x of S.tx[m]) if (x.pr) L.push({ k: gKey(x), n: txName(x), a: x.amt, w: x.pr, d: x.d }); else for (const l of x.it || []) if (l.pr && !l.z) L.push({ k: gKey(x), n: l.n, a: l.a, w: l.pr, d: x.d });
  if (!L.length) return ''; L.sort((a, b) => a.d < b.d ? 1 : -1); const by = {}; for (const q of L) (by[q.w] ||= []).push(q);
  return `<section class="panel"><div class="head"><h2>Prezenty</h2><span class="mut nw">w ${y}: <b>${zl(sum(L.filter(q => q.d.startsWith(y)), q => q.a))}</b></span></div>${Object.entries(by).map(([w, G]) => `<div><div class="row sp gh1"><b>${esc(w === '1' ? 'Bez imienia' : w)}</b><b class="nw">${zl(sum(G, q => q.a))}</b></div>${G.map(q => `<div class="row sp"><button type="button" class="ln" data-a="propen" data-k="${esc(q.k)}">${esc(q.n)}</button><span class="nw">${nf2.format(q.a)}</span></div>`).join('')}</div>`).join('')}</section>`;
}
const zkTabs = on => `<div class="chips zkt">${Object.keys(ZK).map(k => act('zk', ZK[k], { 'data-v': k, 'aria-pressed': String(k === (ZKO[on] || on)) })).join('')}</div>${/^(produkty|koszyk)$/.test(on) ? seg('zk', [['produkty', 'Co kupujesz'], ['koszyk', 'Gdzie taniej']], on) : ''}`;
const ZK = { paragony: 'Paragony', produkty: 'Produkty', lista: 'Lista', rzeczy: 'Moje rzeczy' }, ZKO = { koszyk: 'produkty', ubrania: 'rzeczy', gwarancje: 'rzeczy' };
const bName = g => { if (!Slownik.type(g.n)) return cap([g.t, g.m].filter(Boolean).join(' ')); const m = Slownik.read(g.n).m, [h, ...x] = Slownik.label(g.n).split(', '); return [g.m || !m ? h : h.replace(' ' + m, ''), ...x.filter(z => !/^\d[\d,]* (g|kg|ml|l|szt\.)$/.test(z))].join(' ').replace(/ (klinek|kostka|plastry|śwież\S+|UHT|wysokobiałkow\S+|ściółkow\S+|rosołow\S+|saszetka|krojon\S+)(?= |$)/g, ''); }
// koszyk w dwóch sklepach: wybranych w „Gdzie taniej”, a bez wyboru w tych, w których zostaje najwięcej
const BC = {};
function bask() {
  const key = [ui.ka, ui.kb, iso()].join('|'); if (BC.tx === S.tx && BC.prod === S.prod && BC.no === JSON.stringify(S.lista.nocmp) && BC.key === key) return BC.v;
  const L = rcLines(), sh = {}; for (const l of L) if (l.a > 0 && l.shop && l.d >= addD(iso(), -240)) sh[l.shop] = (sh[l.shop] || 0) + l.a;
  const N = Object.entries(sh).filter(q => !WEB.test(q[0])).sort((a, b) => b[1] - a[1]).map(q => q[0]).slice(0, 8), a = N.includes(ui.ka) ? ui.ka : N[0], b = N.includes(ui.kb) && ui.kb !== a ? ui.kb : N.find(x => x !== a);
  Object.assign(BC, { tx: S.tx, prod: S.prod, no: JSON.stringify(S.lista.nocmp), key }); return BC.v = { N, a, b, K: N.length < 2 ? { list: [] } : Insights.basket(L, S.prod, [a, b], iso(), S.lista.nocmp) };
}
const cheapAt = (n, p) => Insights.cheaper(bask().K, n, p && [...new Set(p.obs.slice().reverse().map(o => Insights.pkey(o.n)))], S.prod);
const cheapTxt = (c, n) => { if (!c) return ''; if (c.split) return `<small class="lsh"><b>Taniej:</b> ${c.split.map(g => `${esc(bName(g).toLowerCase())} <b class="nw">${esc(g.win)}</b>`).join(', ')}</small>`; const g = c.g; return `<small class="lsh"><b>Taniej: ${esc(c.shop)}</b>${g ? ` ${c.first || bName(g).toLowerCase() === n.toLowerCase() ? '' : esc(bName(g).toLowerCase()) + ' '}<span class="nw">${nf2.format(Math.min(g.va, g.vb))} zamiast ${nf2.format(Math.max(g.va, g.vb))} za ${g.unit}</span>` : ''}</small>`; };
// propozycje na listę: to, co kupujesz regularnie i pewnie się kończy
function listSug() {
  const now = iso(), q = S.lista;
  return prodAll().TY.filter(p => p.due && p.days > 3 && !BAG.test(Insights.fold(p.name)) && !Slownik.nameless(p.n) && !(q.skip[p.k] > now) && !q.own.some(o => Insights.fold(o.n) === Insights.fold(p.name))).map(p => ({ ...p, n: p.name, ok: !!q.ok[p.k] && q.ok[p.k] > p.last })).filter(p => !p.ok || q.ok[p.k] === now).sort((a, b) => b.late - a.late).slice(0, 25);
}
// ---------- wygląd produktów ----------
const KI = { 'mięso i ryby': ['#ff9f91', 'M3 12c4-6 11-6 15 0-4 6-11 6-15 0zM18 12l3-4v8zM7.500 11h.01'], 'nabiał i jajka': ['#9fc3ff', 'M8 3h8v3l2 4v11H6V10l2-4zM6 13h12'], 'warzywa i owoce': ['#a8e08f', 'M12 8c-3-2.500-7-.5-7 4 0 4 3 8 5 8 1 0 1-.6 2-.6s1 .6 2 .6c2 0 5-4 5-8 0-4.500-4-6.500-7-4zM12 8c0-2 1-4 3-4'], pieczywo: ['#ffd479', 'M5 9a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4c0 1-.5 2-1 2.500V19H6v-7.500C5.500 11 5 10 5 9z'], 'gotowe jedzenie': ['#ffb87a', 'M4 11h16v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM9 7V4M12 7V3M15 7V4'], 'słodycze i przekąski': ['#f5a8cf', 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M8.500 10 4 7v10l4.500-3M15.500 10 20 7v10l-4.500-3'], napoje: ['#8fe0d6', 'M6 8h12l-1.500 13h-9zM12 8l2-5h3'], alkohol: ['#d9b3ff', 'M7 3h10l-1 6a4 4 0 0 1-8 0zM12 13v8M8 21h8'], 'suche i przyprawy': ['#e3cf9f', 'M7 3h10v4H7zM6 7h12v14H6zM6 12h12'], 'chemia i kosmetyki': ['#b9cbe0', 'M9 9h6v12H9zM10 9V5h5l2 2M10 5H7'], elektronika: ['#b9c7ff', 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2'], 'zwierzęta': ['#d2bfaa', 'M12 12c-3 0-5 3-5 5s2 3 5 2c3 1 5 0 5-2s-2-5-5-5zM7 9h.01M10.500 6h.01M13.500 6h.01M17 9h.01'], 'zdrowie i suplementy': ['#8fe0b0', 'M12 5v14M5 12h14M4 4h16v16H4z'], 'dom i ogród': ['#ffc9a3', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6'], 'ubrania i dodatki': ['#d8c4ff', 'M8 4 3 8l3 3 1-1v10h10V10l1 1 3-3-5-4c-1 2-7 2-8 0z'], 'sport i auto': ['#a9d8ff', 'M5 17a3 3 0 1 0 .01 0M19 17a3 3 0 1 0 .01 0M5 17l4-8h6l4 8M9 9l4 8'], 'gry i hobby': ['#ffe08a', 'M4 8h16v9H4zM8 11v3M6.500 12.500h3M15 12h.01M17 13.500h.01'], książki: ['#c9b8ff', 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6'], 'gry planszowe': ['#ffe08a', 'M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01'], rozrywka: ['#ffb3d1', 'M4 7h16v4a1.500 1.500 0 0 0 0 3v3H4v-3a1.500 1.500 0 0 0 0-3zM14 7v10'], 'hobby i zabawki': ['#a5e3d0', 'M12 4l2.300 5 5.200.600-3.900 3.600 1.100 5.300-4.700-2.700-4.700 2.700 1.100-5.300L4.500 9.600 9.700 9z'], przesyłki: ['#e3c49a', 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'], rachunki: ['#b9c9dc', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'], inne: ['#cbd3de', 'M4 9h16l-2 11H6zM8 9l3-5M16 9l-3-5'] };
const kIco = k => `<i class="mono" style="--c:${(KI[k] || KI.inne)[0]}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${(KI[k] || KI.inne)[1]}"/></svg></i>`;
const pKind = p => Slownik.kind(p.n) || (KI[p.kind] ? p.kind : 'inne');
// [nazwa, odmiana i wielkość]; w obrębie jednego rodzaju samo słowo rodzaju jest zbędne
function pName(p, inType) {
  const [h, ...x] = p.name.split(', ').map(v => v.replace(/^(\d\S*) (?=\S+$)/, '$1\u00a0')), t = cap(p.i?.t || ''), drink = !inType && /^(napoje|alkohol)$/.test(Slownik.kind(p.n)); if (!inType && !drink || !t || !h.startsWith(t)) return [h, x.join(' · ')];
  const b = h.slice(t.length).trim(), size = /^\d/.test(x.at(-1) || '') && !/%/.test(x.at(-1)) ? x.pop() : '';
  // napoje zna się z marki: „Coca-Cola zero”, a pod spodem „cola · 1,5 l”
  if (drink) return [cap([b || t, ...x].filter(Boolean).join(' ')), [b ? p.i.t : '', size].filter(Boolean).join(' · ')];
  return [cap([b, ...x].filter(Boolean).join(' ')) || t, size];
}
const pUnit = o => { if (o.kg) return 'za kg'; const z = Insights.per(o, S.prod); return z ? `${nf2.format(z[0])}/${z[1]}` : ''; };
// ceny w jednej, najczęstszej jednostce: za kg, litr albo sztukę; bez wielkości w nazwie liczy się cena opakowania
const PS = new WeakMap();
function pStat(p) {
  if (PS.has(p)) return PS.get(p); const B = {}; for (const o of p.obs) { const z = Insights.per(o, S.prod) || [o.u, 'opak.']; (B[z[1]] ||= []).push([z[0], o]); }
  const [unit, X] = Object.entries(B).sort((a, b) => b[1].length - a[1].length)[0], lim = addD(iso(), -240), N = X.filter(q => q[1].d >= lim), Y = N.length ? N : X, md = a => { const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }, G = {}, M1 = {};
  for (const [v, o] of Y) (G[o.shop] ||= []).push(v); for (const [v, o] of X) (M1[o.d.slice(0, 7)] ||= []).push(v);
  const pts = Object.entries(M1).sort().map(([m, a]) => [m, md(a)]), low = [...Y].sort((a, b) => a[0] - b[0])[0], mix = /^Na wagę/.test(p.name), r = { unit, mix, low, recent: N.length > 0 && N.length < X.length, last: X.at(-1)[0], typ: md(Y.map(q => q[0])), shops: Object.entries(G).map(([s, a]) => [s, sum(a, v => v) / a.length, a.length]).sort((a, b) => a[1] - b[1]), pts };
  PS.set(p, r); return r;
}
// mały wykres ceny, miesiąc po miesiącu
function pLine({ pts, unit }) {
  if (pts.length < 3) return ''; const v = pts.map(q => q[1]), lo = Math.min(...v), hi = Math.max(...v); if (hi - lo < .02) return ''; const t0 = +pts[0][0].slice(0, 4) * 12 + +pts[0][0].slice(5), x = m => +m.slice(0, 4) * 12 + +m.slice(5) - t0, w = x(pts.at(-1)[0]) || 1;
  const P = pts.map(([m, a]) => [x(m) / w * 100, 92 - (a - lo) / (hi - lo) * 84]), path = curve(P), my = m => `${MS[M.mon(m) - 1]} ${m.slice(0, 4)}`;
  return `<h3>Cena za ${unit} w czasie</h3><div class="pln" role="img" aria-label="Cena za ${unit}: od ${nf2.format(lo)} do ${nf2.format(hi)} zł"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="plg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--acc)" stop-opacity=".26"/><stop offset="100%" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs><path class="ar" style="fill:url(#plg);opacity:1" d="${path}L100 100L${P[0][0].toFixed(1)} 100Z"/><path d="${path}"/></svg><span class="hi">${nf2.format(hi)}</span><span class="lo">${nf2.format(lo)}</span></div><div class="row sp sm mut"><span>${my(pts[0][0])}</span><span>${my(pts.at(-1)[0])}: ${nf2.format(v.at(-1))} zł</span></div>`;
}
const ZV = {
  paragony() {
    const rng = ui.zp, L = receipts().filter(g => okIn(g.d, rng)), q = Insights.fold(ui.zq || ''), hit = l => q && lHit(l, q), P27 = L.filter(g => g.d >= PAY0), pc = { ok: 0, no: 0, wait: 0 }, pay = P27.length && ui.zpay || '', all = L.filter(g => (!pay || payOf(g) === pay) && (!q || Insights.fold(g.shop).includes(q) || g.it.some(hit))), n = ui.zn || 60, sh = {};
    if (!L.length && rng) return `<div class="row">${okBtn('zp')}</div><p class="mut">W tym okresie nie ma paragonów.</p>`;
    if (!L.length) return `${rcWait()}<section class="panel"><p>Tu zbiorą się wszystkie paragony razem z produktami.</p><div class="row">${rcBtns()}</div></section>`;
    P27.forEach(g => pc[payOf(g)]++);
    L.forEach(g => { const s = sh[g.shop] ||= [0, 0]; s[0] += g.sum - (g.zw || 0); s[1]++; }); const top5 = Object.entries(sh).sort((a, b) => b[1][0] - a[1][0]).slice(0, 5), found = q ? all.flatMap(g => g.it.filter(hit)) : [];
    const W = WIDE.matches, cur = W && (all.find(g => g.k === ui.zo) || all[0]); let mon = ''; const head = g => { const m = g.d.slice(0, 7); if (m === mon) return ''; mon = m; const t = all.filter(q => q.d.startsWith(m)); return `<div class="row sp zm"><b>${cap(mn(m))}</b><span class="mut nw">${t.length} ${plur(t.length, 'paragon', 'paragony', 'paragonów')}, ${zl(sum(t, q => q.sum - (q.zw || 0)))}</span></div>`; };
    return `<div class="row zbar">${okBtn('zp')}${rcBtns()}${chkBtn(W ? undefined : 'Sprawdź')}</div>${rcWait()}${(h => h ? `<section class="inbx">${h}</section>` : '')(q || rng ? '' : zFigs(L))}${W ? '<div class="spl">' : ''}<section class="panel"><input id="zq" type="search" data-live="1" data-ui="zq" value="${esc(ui.zq || '')}" placeholder="Szukaj sklepu lub produktu" aria-label="Szukaj sklepu lub produktu">${rng && !q ? `<p class="mut">${okSpan(rng)}: ${L.length} ${plur(L.length, 'paragon', 'paragony', 'paragonów')}, <b class="nw">${zl(sum(L, g => g.sum))}</b>${(z => z > .5 ? `, wróciło ${zl(z)}` : '')(sum(L, g => g.zw || 0))}.</p>` : ''}
    ${P27.length ? `<div class="chips pay">${[['', 'Wszystkie'], ...Object.entries(PAYT).filter(([k]) => pc[k] || pay === k).map(([k, t]) => [k, `${cap(t)}: ${pc[k]}`])].map(([k, t]) => act('zpay', t, { 'data-v': k, 'aria-pressed': String(pay === k) })).join('')}</div>` : ''}
    ${q ? `<p class="mut">${all.length} ${plur(all.length, 'paragon', 'paragony', 'paragonów')}${found.length ? `, znalezione produkty razem ${nf2.format(sum(found, l => l.a))} zł` : ''}.</p>` : ''}
    <div>${all.slice(0, n).map(g => { const op = W ? cur === g : ui.zo === g.k, show = op && !W ? g.it : g.it.filter(hit); return `${head(g)}<div class="pr${op && W ? ' on' : ''}"><button type="button" data-a="zo" data-v="${esc(g.k)}" aria-expanded="${op}">${esc(shn(g.shop))}<small>${dg(g.d)}, ${rcPos(g.it)}${payOf(g) ? `, <span class="py ${payOf(g)}">${PAYT[payOf(g)]}</span>` : ''}${g.fx ? `, ${esc(fxT(g.fx))}` : ''}</small></button><span class="r nw"><b>${nf2.format(g.sum)}</b>${g.zw ? `<small>zwrot ${nf2.format(g.zw)}</small>` : g.z?.w ? `<small>czeka zwrot ${nf2.format(g.z.w)}</small>` : g.sum - g.my > .005 ? `<small>moje ${nf2.format(g.my)}</small>` : ''}</span>${show.length || op && !W ? `<div class="sub">${rcL(show)}${op && !W ? rcB(g) : ''}</div>` : ''}</div>`; }).join('') || '<p class="mut">Nic nie pasuje.</p>'}</div>
    ${all.length > n ? `<div>${act('zmore', `Pokaż więcej (${all.length - n})`)}</div>` : ''}</section>${W ? `<aside class="det">${cur ? `<section class="panel"><div class="row sp"><div><h2>${esc(shn(cur.shop))}</h2><p class="mut">${dayName(cur.d)}, ${rcPos(cur.it)}${payOf(cur) ? `, <span class="py ${payOf(cur)}">${PAYT[payOf(cur)]}</span>` : ''}</p>${cur.fx ? `<p class="mut">${esc(fxSay(cur.fx))}</p>` : ''}</div><b class="wbig nw">${nf2.format(cur.sum)} zł</b></div><div class="pr"><div class="sub">${rcL(cur.it)}${rcB(cur)}</div></div></section>` : ''}</aside></div>` : ''}
    ${!q && !rng ? recLog() : ''}${top5.length > 1 && !q ? `<section class="panel"><h2>Gdzie kupujesz</h2><p class="mut">Po odjęciu zwrotów.</p><div class="bars">${top5.map(([s, [v, k]]) => bar(`${esc(s)}, ${k} ${plur(k, 'paragon', 'paragony', 'paragonów')}`, zl(v), v / top5[0][1][0] * 100)).join('')}</div></section>` : ''}`;
  },
  produkty() {
    const { L, IT, TY, ty } = prodIn(ui.zp), q = Insights.fold(ui.pq || ''), by = ui.ps || 'kwota', solo = by === 'ceny' || ui.pv === 'osobno', todo = prodTodo().length;
    if (!IT.length && ui.zp) return `<div class="row">${okBtn('zp')}</div><p class="mut">W tym okresie nie ma produktów.</p>`;
    if (!IT.length) return `<section class="panel"><p>Produkty biorę z paragonów.</p><div class="row">${rcBtns()}</div></section>`;
    const hit = p => (!q || Insights.fold(p.name || '').includes(q) || p.obs.some(o => Insights.fold(o.n).includes(q) || Insights.fold(pinfo(o.n).m || '').includes(q))) && (!ui.pt || !solo || p.type === ui.pt) && (!ui.pd || ui.pt && solo || pKind(p) === ui.pd);
    const P = solo ? IT : TY, f = P.filter(p => hit(p) && (by !== 'ceny' || p.p?.diff || p.p?.best));
    const O = { kwota: (a, b) => b.total - a.total, razy: (a, b) => b.days - a.days || b.total - a.total, ceny: (a, b) => Math.abs((b.p.diff || 0) / b.p.last.u) - Math.abs((a.p.diff || 0) / a.p.last.u), nazwa: (a, b) => a.name.localeCompare(b.name, 'pl') };
    const all = f.sort(O[by] || O.kwota), W = WIDE.matches, cur = W && (all.find(p => p.k === ui.prow) || all[0]), n = ui.pn || 30, up = IT.filter(p => p.p?.diff > .005).length, dn = IT.filter(p => p.p?.diff < -.005).length;
    const D1 = {}; for (const p of P) { const k = pKind(p); D1[k] = (D1[k] || 0) + p.total; }
    const btns = p => `<div class="row">${act('lsown', 'Dodaj do listy', { 'data-n': p.name })}${S.lista.skip[p.tk] === '9999' ? act('lsback', 'Znów proponuj na listę', { 'data-v': p.tk }, 'gh') : p.every && !solo ? act('lsnever', 'Nie proponuj na listę', { 'data-v': p.tk }, 'gh') : ''}${solo ? act('pfix', ui.pfix ? 'Zwiń poprawki' : 'Popraw dopasowanie', { 'aria-expanded': String(!!ui.pfix) }, 'gh') : p.vars < 2 ? act('pone', 'Popraw dopasowanie', { 'data-v': IT.find(x => x.tk === p.k)?.k, 'data-t': p.k, 'data-fix': 1 }, 'gh') : ''}</div>`;
    const edits = p => ui.pfix ? `<div class="pfix"><div class="form">${F('Rodzaj', `<input id="pt-${esc(p.k)}" list="ptypes" data-prt="${esc(p.k)}" autocomplete="off" value="${esc(p.i.t)}" placeholder="np. mleko">`)}${F('To samo co', `<select id="pj-${esc(p.k)}" data-prj="${esc(p.k)}" data-v="" aria-label="Połącz z innym produktem">${opt('', 'wybierz, żeby połączyć', '')}${IT.filter(x => x.k !== p.k && x.tk === p.tk).slice(0, 80).map(x => opt(x.k, `${x.name}, ${x.shop}`, '')).join('')}</select>`)}</div><p class="sm mut">Na paragonach: ${[...new Set(p.obs.map(o => o.n))].map(esc).join('; ')}</p>${p.names.length > 1 ? `<div class="row">${act('psplit', `Rozdziel ${p.names.length} ${plur(p.names.length, 'nazwę', 'nazwy', 'nazw')}`, { 'data-v': p.k }, 'gh')}</div>` : ''}</div>` : '';
    const hist = p => { const H = [...p.obs].reverse(), N = ui.phis ? 60 : 6; return `<h3>Zakupy</h3><div class="pt">${H.slice(0, N).map(o => `<div><span>${dg(o.d)}${o.d.slice(0, 4) !== iso().slice(0, 4) ? ' ' + o.d.slice(0, 4) : ''}</span><span class="mut">${esc(o.shop)}</span><span class="nw"><b>${nf2.format(o.u)}</b></span><small class="nw">${pUnit(o)}</small></div>`).join('')}</div>${H.length > 6 ? `<div>${act('phis', ui.phis ? 'Pokaż mniej' : `Pokaż starsze (${H.length - 6})`, {}, 'gh')}</div>` : ''}`; };
    const pdet = p => {
      const st = pStat(p), V1 = solo ? [] : IT.filter(x => x.tk === p.k).sort((a, b) => b.total - a.total), one = solo || V1.length < 2, bot = !st.mix && st.shops.length > 1 ? st.shops.at(-1)[1] : 0;
      return `<div class="sub pdet"><div class="pfig"><div><span>Wydane</span><b class="nw">${zl(p.total)}</b><small>${p.days} ${plur(p.days, 'zakup', 'zakupy', 'zakupów')}</small></div>${st.typ && !st.mix ? `<div><span>Zwykła cena</span><b class="nw">${nf2.format(st.typ)} zł</b><small>za ${st.unit}</small></div>` : ''}<div><span>${p.every ? 'Kupujesz co' : 'Ostatnio'}</span><b class="nw">${p.every ? `${p.every} ${plur(p.every, 'dzień', 'dni', 'dni')}` : dg(p.last)}</b><small>${p.every ? 'ostatnio ' + dg(p.last) : esc(p.shop)}</small></div></div>
      ${st.mix ? '<p class="mut">Kaufland nie podał nazw tych produktów, więc są tu różne rzeczy razem.</p>' : pLine(st)}
      ${bot ? `<h3>Gdzie najtaniej, średnio za ${st.unit}</h3><div class="bars">${st.shops.map(([n, v, k], i) => bar(`${esc(n)} <span class="mut">${k} ${plur(k, 'zakup', 'zakupy', 'zakupów')}</span>`, `<b class="${i ? '' : 'good'}">${nf2.format(v)} zł</b>`, v / bot * 100, i ? 'var(--c3)' : 'var(--acc)')).join('')}</div>` : ''}${!st.mix && p.obs.length > 2 ? `<p>Najtaniej${st.recent ? ' w ostatnich 8 miesiącach' : ''}: <b>${nf2.format(st.low[0])} zł za ${st.unit}</b>, ${esc(st.low[1].shop)}, ${dg(st.low[1].d)}</p>` : ''}
      ${one ? hist(p) : `<h3>Co dokładnie kupujesz</h3><div class="pv">${V1.slice(0, 10).map(x => { const [t, z] = pName(x, 1), o = x.obs.at(-1); return `<button type="button" data-a="pone" data-v="${esc(x.k)}" data-t="${esc(p.k)}"><span>${esc(t)}<small>${[z, `${x.days} ${plur(x.days, 'zakup', 'zakupy', 'zakupów')}`, x.shop].filter(Boolean).map(esc).join(' · ')}</small></span><span class="r nw"><b>${nf2.format(o.u)} zł</b><small>${pUnit(o)}</small></span></button>`; }).join('')}</div>${V1.length > 10 ? `<div>${act('ptype', `Zobacz wszystkie (${V1.length})`, { 'data-v': p.k })}</div>` : ''}`}
      ${btns(p)}${solo ? edits(p) : ''}</div>`;
    };
    const line = p => {
      const op = W ? cur === p : ui.prow === p.k, K = pKind(p), [t, z] = solo ? pName(p, ui.pt) : [p.name, ''], o = p.obs.at(-1), st = pStat(p), prev = by === 'ceny', d = !solo ? 0 : prev ? p.p?.diff : p.obs.length > 2 && !st.mix ? st.last - st.typ : 0, up1 = d && Math.round(Math.abs(d) / (prev ? p.p.prev.u : st.typ) * 100);
      return `<div class="pr pp${op ? ' on' : ''}"><button type="button" data-a="prow" data-v="${esc(p.k)}" aria-expanded="${op}">${kIco(K)}<span class="nm"><span class="nt">${esc(t)}</span><small>${[z ? esc(z) : '', solo ? '' : `${p.days} ${plur(p.days, 'zakup', 'zakupy', 'zakupów')}`, solo ? '' : p.every ? `co ${p.every} ${plur(p.every, 'dzień', 'dni', 'dni')}` : 'ostatnio ' + dg(p.last)].filter(Boolean).join(' · ')}</small>${solo ? `<small>${p.days} ${plur(p.days, 'zakup', 'zakupy', 'zakupów')} · ${zl(p.total)}</small>` : ''}</span><span class="r nw"><b>${solo ? nf2.format(o.u) + ' zł' : zl(p.total)}</b><small>${solo ? pUnit(o) : st.typ && !st.mix && p.obs.length > 1 ? `ok. ${nf2.format(st.typ)}/${st.unit}` : ''}</small>${up1 > (prev ? 0 : 4) ? `<small class="${d > 0 ? 'bad' : 'good'}"><b>${d > 0 ? '↑' : '↓'} ${up1}% ${prev ? '' : d > 0 ? 'nad zwykłą' : 'pod zwykłą'}</b></small>` : ''}</span></button>${by === 'ceny' && p.p?.best ? `<small class="good">Taniej było: ${esc(p.p.best.shop)}, ${nf2.format(p.p.best.u)} zł (${dg(p.p.best.d)})</small>` : ''}${op && !W ? pdet(p) : ''}</div>`;
    };
    const kindN = Object.entries(D1).sort((a, b) => b[1] - a[1]), tn = ui.pt && solo && TY.find(t => t.k === ui.pt)?.name;
    return `${ui.tidy ? tidyNote() : todo ? `<div class="note"><span><b>${todo} ${plur(todo, 'produkt czeka', 'produkty czekają', 'produktów czeka')} na uporządkowanie.</b><br>${ai ? `${FIN ? 'Gemini' : 'Claude'} dopisze rodzaj, markę i wielkość. Wysyłam tylko nazwy.` : 'Do tego potrzebny jest darmowy klucz Gemini w Ustawieniach.'}</span>${ai ? act('sorts', 'Uporządkuj produkty', {}, 'pri') : ''}</div>` : ''}
    <div class="row">${okBtn('zp')}</div><div class="pbar"><input id="pq" type="search" data-live="1" data-ui="pq" value="${esc(ui.pq || '')}" placeholder="Szukaj produktu albo marki" aria-label="Szukaj produktu">${seg('pv', [['rodzaje', 'Rodzaje'], ['osobno', 'Produkty']], solo ? 'osobno' : 'rodzaje')}<select id="ps" data-ui="ps" data-v="${by}" aria-label="Kolejność">${[['kwota', 'Najwięcej wydane'], ['razy', 'Najczęściej kupowane'], ['ceny', 'Zmiany cen'], ['nazwa', 'Według nazwy']].map(([v, t]) => opt(v, t, by)).join('')}</select></div>
    ${tn ? `<div class="row sp"><span>Tylko: <b>${esc(tn)}</b></span>${act('ptype', 'Pokaż wszystkie', { 'data-v': '' })}</div>` : kindN.length > 1 ? `<div class="kinds" role="group" aria-label="Dział">${[['', sum(P, p => p.total)], ...kindN].map(([k, v]) => `<button type="button" data-a="pdz" data-v="${esc(k)}" aria-pressed="${(ui.pd || '') === k}">${k ? kIco(k) : ''}<span>${k ? cap(esc(k)) : 'Wszystko'}<small class="nw">${zl(v)}</small></span></button>`).join('')}</div>` : ''}${solo && ui.pd && !tn ? `<div class="row kt">${TY.filter(t => pKind(t) === ui.pd).sort((a, b) => b.total - a.total).slice(0, 12).map(t => act('ptype', `${esc(t.name)} <span class="mut">${zl(t.total)}</span>`, { 'data-v': t.k })).join('')}</div>` : ''}<datalist id="ptypes">${ty.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    ${W ? '<div class="spl">' : ''}<section class="panel plist"><p class="mut">${solo ? `${all.length} ${plur(all.length, 'produkt', 'produkty', 'produktów')}, ostatnia cena` : `${all.length} ${plur(all.length, 'rodzaj', 'rodzaje', 'rodzajów')}, razem ${zl(sum(all, p => p.total))}`}${up + dn && !q && !ui.pd && !tn ? `. Zdrożało ${up}, potaniało ${dn}` : ''}</p>
    <div>${all.slice(0, n).map(line).join('') || `<p class="mut">${by === 'ceny' && !q ? 'Zmiany cen pokażą się, gdy ten sam produkt trafi się na dwóch paragonach.' : 'Nie ma takiego produktu.'}</p>`}</div>
    ${all.length > n ? `<div>${act('pmore', `Pokaż więcej (${all.length - n})`)}</div>` : ''}</section>${W ? `<aside class="det">${cur ? `<section class="panel"><div class="phd">${kIco(pKind(cur))}<div><h2>${esc(solo ? pName(cur)[0] : cur.name)}</h2><p class="mut">${esc(solo ? pName(cur)[1] : cap(pKind(cur)))}</p></div></div><div class="pr">${pdet(cur)}</div></section>` : ''}</aside></div>` : ''}`;
  },
  koszyk() {
    const { N, a, b, K } = bask(); if (N.length < 2) return '<section class="panel"><h2>Gdzie taniej</h2><p class="mut">Porównanie pojawi się, gdy będą paragony z dwóch sklepów z ostatnich 8 miesięcy.</p></section>';
    const d = K.cb - K.ca, W = WIDE.matches;
    const pickS = (id, v, no) => `<select id="${id}" data-ui="${id}" data-v="${esc(v)}" aria-label="Sklep">${N.filter(x => x !== no).map(x => opt(x, x, v)).join('')}</select>`, mx = Math.max(1, K.ca, K.cb);;
    const seen = (n, A) => `<div><b>${esc(n)}</b>${[...new Map(A.slice().reverse().map(q => [q.n + q.u, q])).values()].slice(0, 5).map(q => `<div class="row sp"><span>${esc(q.n)}<small class="mut">${dg(q.d)}</small></span><span class="nw">${nf2.format(q.u)}${q.kg ? '/kg' : ''}</span></div>`).join('')}</div>`;
    const row = g => { const op = ui.kr === g.k, lo = Math.min(g.va, g.vb), hi = Math.max(g.va, g.vb); return `<div class="pr pp${op ? ' on' : ''}"><button type="button" data-a="krow" data-v="${esc(g.k)}" aria-expanded="${op}">${kIco(KI[g.kind] ? g.kind : 'inne')}<span class="nm">${esc(bName(g))}<small class="nw">${g.win ? `${nf2.format(lo)} zamiast ${nf2.format(hi)} za ${g.unit}` : `${nf2.format(g.va)} i ${nf2.format(g.vb)} za ${g.unit}`}</small></span><span class="r nw">${g.win ? `<b>−${Math.round((1 - lo / hi) * 100)}%</b>${g.save >= .5 && g.sure && !g.off ? `<small>${n0(g.save)} zł/mies.</small>` : ''}` : ''}</span></button>
      ${op ? `<div class="sub kdet">${seen(a, g.a)}${seen(b, g.b)}<div>${act('knot', g.off ? 'Porównuj znowu' : 'To nie to samo, pomiń', { 'data-v': g.k }, 'gh')}</div></div>` : ''}</div>`; };
    const box = (t, s, A) => A.length ? `<section class="panel plist"><div class="head"><h2>${t}</h2>${s ? `<b class="nw good">${s}</b>` : ''}</div><div>${A.map(row).join('')}</div></section>` : '', ok = K.list.filter(g => g.sure && !g.off), A = ok.filter(g => g.win === a), B = ok.filter(g => g.win === b), eq = ok.filter(g => !g.win), weak = K.list.filter(g => !g.sure || g.off), sv = X1 => { const v = sum(X1, g => g.save); return v >= 1 ? `do ${zl(v)} mniej na miesiąc` : ''; };
    const pair = `<div class="row kpair">${pickS('ka', a, b)}<span class="mut">i</span>${pickS('kb', b, a)}</div>`;
    if (!K.n) return `${pair}<section class="panel"><p class="mut">Nie ma jeszcze tych samych rzeczy kupionych w obu sklepach w ostatnich 8 miesiącach.</p></section>${box('Odłożone', '', weak)}`;
    const same = Math.abs(d) < Math.max(1, mx * .01), cheap = d > 0 ? a : b;
    const hero = `<section class="hero panel"><div class="hmain"><span class="mut">${same ? 'Ten sam koszyk kosztuje tyle samo' : `Ten sam koszyk jest tańszy w sklepie ${esc(cheap)} o`}</span><span class="big nw">${zl(same ? mx : Math.abs(d))}</span><span class="mut">na miesiąc</span></div>
      <div class="bars">${[[a, K.ca], [b, K.cb]].map(([n, v]) => bar('Wszystko: ' + esc(n), zl(v), v / mx * 100, v === Math.min(K.ca, K.cb) ? 'var(--acc)' : 'var(--c3)')).join('')}${bar('<b>Każda rzecz tam, gdzie taniej</b>', `<b>${zl(K.mix)}</b>`, K.mix / mx * 100, 'var(--c1)')}</div>
      <p>${K.now - K.mix >= 1 ? `Dziś płacisz za to ok. <b class="nw">${zl(K.now)}</b>, więc możesz zejść o <b class="nw">${zl(K.now - K.mix)}</b> na miesiąc.` : 'Już kupujesz prawie wszystko tam, gdzie taniej.'}</p>
      <p class="mut">Porównuję ${K.n} ${plur(K.n, 'rzecz, którą kupujesz', 'rzeczy, które kupujesz', 'rzeczy, które kupujesz')} w obu sklepach. To ${Math.round(K.cover * 100)}% wydatków w nich z ostatnich 8 miesięcy, reszta nie ma pary.</p></section>`;
    return `${pair}${hero}<div class="two">${box('Bierz: ' + esc(a), sv(A), A)}${box('Bierz: ' + esc(b), sv(B), B)}</div>${box('Bez różnicy', '', eq)}${weak.length ? `<div>${act('kweak', ui.kw ? 'Ukryj niepewne' : `Pokaż niepewne i pominięte (${weak.length})`, { 'aria-expanded': String(!!ui.kw) })}</div>${ui.kw ? box('Niepewne i pominięte', '', weak) : ''}` : ''}<p class="mut">Ceny za kilogram, litr albo sztukę, po rabatach. Biorę cenę środkową z Twoich paragonów, nie aktualną ofertę sklepu.</p>`;
  },
  lista() {
    const G = listSug(), O = S.lista.own, left = G.filter(p => !p.ok), row = (id, a, v, on, n, s, x, c) => `<div class="li" style="grid-template-columns:52px minmax(0,1fr) 44px"><span class="sw1"><input type="checkbox" id="${esc(id)}" data-a="${a}" data-v="${esc(v)}"${on ? ' checked' : ''} aria-label="${esc(n)}: kupione"></span><span${on ? ' class="mut"' : ''}>${esc(n)}${s ? `<small class="mut" style="display:block">${s}</small>` : ''}${on ? '' : cheapTxt(c, n)}</span>${x}</div>`, B = bask(), any = [...O.filter(o => !o.ok).map(o => cheapAt(o.n)), ...left.map(p => cheapAt(p.n, p))].some(Boolean);
    return `<section class="panel"><div class="head"><h2>Do kupienia</h2>${left.length ? `<span class="mut">stałe rzeczy ok. ${zl(sum(left, p => p.typ))}</span>` : ''}</div>
    <div class="row" style="flex-wrap:nowrap"><input id="k-buy" data-keep="buy" data-go="lsown" autocomplete="off" value="${esc(keep('buy'))}" placeholder="Dopisz, np. papier do pieczenia" aria-label="Dopisz do listy" style="flex:1;min-width:0">${act('lsown', 'Dodaj')}</div>
    <div class="list">${O.map(o => row('lo-' + o.id, 'lsok', o.id, o.ok, o.n, '', act('lsdel', '✕', { 'data-v': o.id, 'aria-label': 'Usuń: ' + o.n }, 'ic gh'), cheapAt(o.n))).join('')}${G.map(p => row('ls-' + p.k, 'lssug', p.k, p.ok, p.n, `zwykle co ${p.every} ${plur(p.every, 'dzień', 'dni', 'dni')}, ostatnio ${dg(p.last)}: ${esc(p.obs.at(-1).n)}, ${nf2.format(p.obs.at(-1).u)}, ${esc(p.shop)}`, act('lsskip', '✕', { 'data-v': p.k, 'aria-label': 'Tym razem nie: ' + p.n }, 'ic gh'), cheapAt(p.n, p))).join('')}</div>
    ${O.length || G.length ? `<div class="row">${act('lsshare', 'Wyślij listę')}${O.some(o => o.ok) ? act('lsclear', 'Usuń kupione', {}, 'gh') : ''}</div>` : ''}
    ${any ? `<p class="mut">Porównuję sklepy ${esc(B.a)} i ${esc(B.b)} po cenach z Twoich paragonów. Bez dopisku: nie ma różnicy albo za mało zakupów.</p>` : ''}
    <p class="sm mut">${G.length ? 'Podpowiadam rzeczy, które kupujesz regularnie i których termin właśnie wypada. ✕ odkłada produkt do następnego razu.' : 'Gdy kupisz coś w trzech różnych dniach, zacznę podpowiadać, kiedy pewnie znów się przyda.'}</p></section>`;
  },
  rzeczy() { const a = ZV.gwarancje(), b = wearPanel(); return WIDE.matches && b ? `<div class="two"><div class="rows">${a}</div><div class="rows">${b}</div></div>` : a + b; },
  gwarancje() {
    const now = iso(), L = [...S.gwar].sort((a, b) => (gwEnd(a) || '9') < (gwEnd(b) || '9') ? -1 : 1), live = g => { const e = [gwEnd(g), gwRet(g)].filter(Boolean); return !e.length || e.some(d => d >= now); }, one = g => { const e = gwEnd(g), z = gwRet(g); return `<button type="button" class="li item" data-a="dlg" data-v="gwar" data-i="${esc(g.id)}" style="grid-template-columns:minmax(0,1fr) auto"><span>${esc(g.n)}<small>${esc([g.shop, g.d ? `${dg(g.d)} ${g.d.slice(0, 4)}` : '', g.foto ? 'zdjęcie' : ''].filter(Boolean).join(', '))}</small></span><span class="r">${z && z >= now ? `<small class="${daysTo(z) < 4 ? 'bad' : ''}">zwrot: ${until(z)}</small>` : ''}<small>${e ? e >= now ? `do ${dg(e)} ${e.slice(0, 4)}` : 'po gwarancji' : 'bez terminu'}</small></span></button>`; }, A1 = L.filter(live), Z = L.filter(g => !live(g));
    return `${techPanel()}<section class="panel"><div class="head"><h2>Gwarancje</h2>${act('gwadd', 'Dodaj')}</div>${A1.length ? `<div class="list">${A1.map(one).join('')}</div>` : '<p class="mut">Dodaj sprzęt, buty czy meble. Przypomnę w „Do zrobienia”, gdy kończy się czas na zwrot albo gwarancja.</p>'}${Z.length ? `<h3>Po terminie</h3><div class="list">${Z.map(one).join('')}</div>` : ''}</section>${giftPanel()}`;
  }
};
// zdjęcie dowodu zakupu: zmniejszone, żeby zmieściło się w jednym dokumencie bazy
async function shrink(f) {
  if ((await f.slice(0, 5).text()).startsWith('%PDF')) { const p = await R.pdf(f, 1); if (!p.images?.length) throw { code: 'image_rejected' }; f = p.images[0]; }
  let b; try { b = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) { throw { code: 'image_rejected' }; }
  for (const [w, q] of [[1600, .72], [1300, .6], [1000, .5]]) { const k = Math.min(1, w / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); const s = c.toDataURL('image/jpeg', q); if (s.length < 7e5) return s; }
  throw { code: 'image_rejected' };
}
async function gwPhoto(f) {
  const id = ui.dlg?.id; if (!f || !id || ui.gwBusy) return; ui.gwBusy = true; render();
  try { const s = await shrink(f); await FIN.photo.set(id, s); (ui.foto ||= {})[id] = s; ui.gwBusy = false; edit(s => { const g = s.gwar.find(q => q.id === id); if (g) g.foto = Date.now(); }, 'Zdjęcie zapisane.'); }
  catch (e) { ui.gwBusy = false; render(); toast(e?.code === 'image_rejected' ? RCERR.image_rejected || 'Nie umiem otworzyć tego pliku.' : 'Zdjęcie się nie zapisało. Spróbuj ponownie.'); }
}
function versusPanel(l) {
  const s = S.settings, ov = Engine.rule(l.L.over || {}, l.L.first, l.L.first), mon = s.cmpMon ?? ov, q = { once: s.cmpOnce, mon, dep: s.cmpDep, fee: s.cmpFee, months: (+s.cmpYrs || 5) * 12 }, any = +q.once > 0 || mon > 0, v = any && l.base.length ? Insights.versus(l.base, q) : null, e = v ? Insights.even(l.base, q) : 0, d = v ? v.over - v.save : 0, has = s.cmpDep != null, yr = v && (v.months < q.months ? `${v.months} mies., bo wtedy kredyt byłby spłacony` : `${s.cmpYrs} ${plur(+s.cmpYrs, 'roku', 'latach', 'latach')}`);
  return `<section class="panel"><h2>Nadpłacać czy odkładać?</h2><div class="form">${F('Jednorazowo', inp('settings.cmpOnce'))}${F('Co miesiąc', inp('settings.cmpMon', { t: 'opt', ph: n0(ov) }))}${F('Lokata lub konto (% rocznie)', inp('settings.cmpDep', { t: 'opt', ph: 'wpisz' }))}${F('Prowizja za nadpłatę (%)', inp('settings.cmpFee'))}${F('Po ilu latach', sel('settings.cmpYrs', [1, 2, 3, 5, 7, 10, 15].map(k => [k, k]), 'Po ilu latach'))}</div>
    ${v ? `<p class="big2">${has ? (Math.abs(d) < 1 ? 'Wychodzi na to samo' : `${d > 0 ? 'Nadpłata' : 'Lokata'} daje więcej o ${zl(Math.abs(d))}`) : `Lokata wygra dopiero powyżej ${nf2.format(e)}% rocznie`}</p><p class="mut">Po ${yr}, przy wpłaconych ${zl(v.put)}.${has ? ` Lokata zrównuje się z nadpłatą przy ${nf2.format(e)}%.` : ''}</p>${has ? `<div class="bars">${bar('Nadpłata: dług mniejszy o', zl(v.over), v.over / Math.max(v.over, v.save) * 100, 'var(--acc)')}${bar('Lokata: odłożone po podatku', zl(v.save), v.save / Math.max(v.over, v.save) * 100, 'var(--c3)')}</div>` : ''}<p class="sm mut">Liczę podatek 19% od odsetek i to samo oprocentowanie lokaty przez cały czas. Nadpłaty już nie wyjmiesz, a z lokaty możesz skorzystać w razie potrzeby.</p>` : '<p class="mut">Wpisz kwotę jednorazową albo miesięczną.</p>'}</section>`;
}

// ---------- znajomi ----------
const owed = x => x.full ? Math.max(0, R.r2(x.full - x.amt - (x.back || 0) - (x.zw || 0) - (x.zf || 0))) : 0;
// ---------- zwroty ----------
// zs trzyma źródła: o zamówienie w sklepie, m maile, b bank, r Ty, w to, na co jeszcze czekasz. Liczy się największa kwota, więc ten sam zwrot z dwóch miejsc nie odejmie się dwa razy.
const zAuto = z => R.r2(Math.max(z.o || 0, sum(z.m || [], q => q), sum(z.b || [], q => q[1]))), zEff = z => !z ? 0 : z.r ?? zAuto(z);
const zParts = (s, k) => { const L = []; for (const m in s.tx) for (const x of s.tx[m]) if (gKey(x) === k) L.push(x); return L; };
// sklep dalej pokazuje „zwrot w toku”, choć bank oddał już całość: czekanie znika
const zwFix = () => { if (!S?.settings?.start || ui.dlg) return 0; const L = zGrps().filter(g => g.z?.w && g.z.w > g.sum - Math.min(zEff(g.z), g.sum) + .005).map(g => g.k); if (L.length) quiet(s => L.forEach(k => zApply(s, k))); return L.length; };
// za które produkty jest zwrot: zaznaczone, wszystkie albo te, których ceny dają dokładnie tę kwotę
function zPick(L, a) {
  const eq = q => Math.abs(sum(q, l => l.a) - a) < .005, was = L.filter(l => l.z); if (was.length && eq(was)) return was; const P = L.filter(l => l.a > 0), one = P.filter(l => eq([l])); if (one.length) return [one[0]]; const cut = L.filter(l => l.a < 0), net = cut.length ? P.filter(l => eq([l, ...cut])) : []; if (net.length === 1) return [net[0], ...cut]; // produkt po rabacie
  if (P.length <= 12) { const H = []; for (let i = 1; i < 1 << P.length && H.length < 2; i++) { const q = P.filter((l, j) => i >> j & 1); if (q.length > 1 && eq(q)) H.push(q); } if (H.length === 1) return H[0]; } return [];
}
function zApply(s, k) {
  const P = zParts(s, k); if (!P.length) return; const h = P.find(x => x.zs) || P[0], tot = R.r2(sum(P, x => (x.za == null ? gross(x) : x.full ?? x.za))), L = P.flatMap(x => x.it || []);
  for (const x of P) { if (x.za != null) x.amt = x.za; delete x.za; delete x.zw; delete x.zf; }
  let a = Math.min(zEff(h.zs), tot); if (h.zs?.w && h.zs.w > tot - a + .005) { const w = R.r2(tot - a); if (w > .01) h.zs.w = w; else { delete h.zs.w; delete h.zs.t; } } const all = a > 0 && a >= tot - .005, pick = all ? L : a > 0 ? (q => P.some(x => { const s = sum((x.it || []).filter(l => q.includes(l)), l => l.a); return s < 0 || s > gross(x) + .005; }) ? [] : q)(zPick(L, a)) : []; for (const l of L) if (pick.includes(l)) l.z = 1; else delete l.z;
  const part = P.map(x => all ? gross(x) : pick.length ? R.r2(sum((x.it || []).filter(l => l.z), l => l.a)) : 0);
  if (!pick.length && !all) P.map((x, i) => [gross(x), i]).sort((p, q) => q[0] - p[0]).forEach(([g, i]) => { const z = Math.min(g, a); part[i] = z; a = R.r2(a - z); });
  P.forEach((x, i) => { const z = part[i]; if (z > 0) { const f = x.full ? x.amt / x.full : 1; x.za = x.amt; x.zw = z; x.amt = Math.max(0, R.r2(x.amt - z * f)); } });
  // zakup do oddania jest zamrożony: to pieniądze w sklepie, a nie wydatek; gdy go zostawisz, wraca do wydatków
  let fz = Math.min(h.zs?.w || 0, R.r2(tot - sum(part, q => q))); P.map((x, i) => [R.r2(gross(x) - part[i]), x]).sort((p, q) => q[0] - p[0]).forEach(([g, x]) => { const z = Math.min(g, fz); if (z > .004) { x.za ??= x.amt; x.zf = R.r2(z); x.amt = Math.max(0, R.r2(x.amt - z * (x.full ? x.za / x.full : 1))); fz = R.r2(fz - z); } });
  if (h.zs && !zEff(h.zs) && !h.zs.w && !h.zs.b?.length && !h.zs.m?.length) delete h.zs;
}
const zwT = g => { const n = S.settings.zd?.length ? zDays(g.shop) : 0, d = addD(g.d, Math.max(30, n)); return d; };
// wpis w „Do odebrania” przechodzi razem z zakupem; gdy zakup znika, własny wpis zostaje, a założony przez aplikację odchodzi
const zMove = (s, a, b) => { if (a !== b) for (const q of s.receivables) if (q.k === a) q.k = b; };
const zDrop = (s, k, shop) => { s.receivables = s.receivables.filter(q => q.k !== k || q.kind !== 'Zwroty' || !(shop && String(q.name || '').startsWith(shop + ': '))); for (const q of s.receivables) if (q.k === k) delete q.k; };
function zPut(s, k, c, v) {
  const P = zParts(s, k); if (!P.length) return false; const h = P.find(x => x.zs) || P[0], z = h.zs ||= {}, was = zAuto(z), was0 = zEff(z);
  // sklep nie podał kwoty: nie kasuję tego, na co już czekasz
  if (c === 'o') { if (v.a || v.w) { z.o = v.a || 0; z.w = v.w || 0; } } else if (c === 'b') { if (!(z.b ||= []).some(q => q[0] === v.id)) z.b.push([v.id, v.a]); } else if (c === 'm') { if (!(z.m ||= []).some(q => Math.abs(q - v.a) < .005)) z.m.push(v.a); } else if (c === 'w') z.w = v; else { z.r = v; if (z.w && v >= z.w - .005) delete z.w; }
  if (z.r != null && c !== 'r' && zAuto(z) > was && zAuto(z) > z.r) delete z.r;
  // czekasz już tylko na resztę; ten sam zwrot z maila i z banku liczy się raz
  if ('bm'.includes(c) && z.w) z.w = R.r2(Math.max(0, z.w - Math.max(0, zEff(z) - was0))); else if (c === 'o' && v.w) z.w = R.r2(Math.max(0, Math.min(v.w, (v.a || 0) + v.w - zEff(z)))); if (!(z.w > .004)) { delete z.w; delete z.t; }
  zApply(s, k); if (c === 'b') { const w = zParts(s, k).find(x => x.zs)?.zs.w || 0; if (w) { for (const q of s.receivables) if (q.k === k && q.kind === 'Zwroty' && q.amt > w) q.amt = w; } else s.receivables = s.receivables.filter(q => q.k !== k || q.kind !== 'Zwroty'); }
  return true;
}
// zakupy, których może dotyczyć zwrot
function zBuys(d, a, back = 120) {
  const G = {}; for (const m in S.tx) for (const x of S.tx[m]) if (x.d <= d && dd(x.d, d) <= back) { const g = G[gKey(x)] ||= { k: gKey(x), x, shop: txName(x), d: x.d, sum: 0, my: 0, zw: 0, z: null, xid: x.xid || '', it: [] }; g.sum = R.r2(g.sum + gross(x)); g.zw = R.r2(g.zw + (x.zw || 0)); g.z ||= x.zs; g.it.push(...(x.it || [])); }
  return Object.values(G).filter(g => g.sum >= a - .005).sort((p, q) => p.d < q.d ? 1 : -1);
}
const zNear = (g, n) => { const a = Bank.fold(g.shop), b = Bank.fold(n || ''), w = b.split(' ')[0]; return !!a && !!b && (a.includes(b) || b.includes(a) || w.length > 3 && a.includes(w)) || g.shop === 'Amazon' && /amzn|amazon/.test(b) || g.shop === 'Allegro' && /allegro|payu/.test(b); };
// najpewniejszy zakup: czekający zwrot, cała kwota albo cena produktu; przy kilku równych decydujesz Ty
function zGuess(d, a, shop, order) {
  const L = zBuys(d, a), eq = v => Math.abs((v || 0) - a) < .005; if (order) { const g = L.find(g => g.xid.includes(order)); if (g) return g; } const N = L.filter(g => zNear(g, shop) && !(g.z?.b?.length && g.sum - g.zw < a - .005));
  for (const f of [g => eq(g.z?.w), g => eq(g.zw) && !g.z?.b?.length, g => eq(g.sum), g => g.it.some(l => eq(l.a))]) { const q = N.filter(f); if (q.length === 1) return q[0]; if (q.length) return null; } return N.length === 1 ? N[0] : null;
}
const zOld = L => L.filter(g => g.z?.w && g.d < addD(iso(), -60));
const zLab = g => `${g.shop}, ${nf2.format(g.sum)} zł, ${dg(g.d)}`;
// Wszystkie zwroty w jednym miejscu: z zakupów i wpisane ręcznie (te drugie liczą się do majątku)
const zMan = () => S.receivables.filter(r => r.kind === 'Zwroty'), zRec = k => zMan().find(r => r.k === k);
// wpis ręczny i zakup, którego dotyczy: nazwa ma pasować, a kwota różnić się najwyżej o 5%
const zNearA = (x, a) => x > 0 && Math.abs(x - a) <= Math.max(5, a * .05), zTok = n => Insights.fold(n).split(' ').filter(w => w.length > 3).map(w => w.slice(0, Math.max(4, w.length - 2)));
let zbC = {}; const zAll = () => zbC.tx === S.tx && zbC.d === iso() ? zbC.v : (zbC = { tx: S.tx, d: iso(), v: zBuys(iso(), 0, 400).map(g => ({ ...g, f: ' ' + Insights.fold(g.shop + ' ' + g.x.note + ' ' + g.it.map(l => l.n).join(' ')) })) }).v;
const zHit = (g, T) => T.length ? T.filter(t => g.f.includes(' ' + t)).length / T.length : 0;
function zPair(r) {
  const a = +r.amt || 0, own = r.k && zAll().find(g => g.k === r.k); if (own) return own.zw > 0 ? { t: 'done', g: own, a: own.zw } : null; if (!(a > 0)) return null;
  const T = zTok(r.name), used = new Set(zMan().map(q => q.k).filter(Boolean)), C = zAll().map(g => {
    const h = zHit(g, T); if (h < .5 || used.has(g.k)) return null; const D = (t, x, n) => ({ t, g, a: x, n, h, d: Math.abs(x - a) }), free = R.r2(g.sum - g.zw), L = [], nr = x => zNearA(x, a) || h === 1 && x > 0 && Math.abs(x - a) <= a * .15;
    if (nr(g.z?.w)) L.push(D('wait', g.z.w)); if (zNearA(g.zw, a)) L.push(D('done', g.zw)); for (const l of g.it) if (zNearA(l.a, a) && zHit({ f: ' ' + Insights.fold(g.shop + ' ' + l.n) }, T) >= .5) L.push(l.z ? D('done', l.a, l.n) : l.a <= free + .005 && !g.z?.w ? D('link', l.a, l.n) : null); if (!g.z?.w && !g.zw && nr(g.sum)) L.push(D('link', g.sum));
    return L.filter(Boolean).sort((p, q) => p.d - q.d)[0];
  }).filter(Boolean).sort((p, q) => q.h - p.h || p.d - q.d);
  // inna nazwa, ale dokładnie taka kwota już czeka przy jednym zakupie
  if (!C.length) { const E = zAll().filter(g => g.z?.w && !used.has(g.k) && Math.abs(g.z.w - a) < 1); if (E.length) return E.length === 1 ? { t: 'wait', g: E[0], a: E[0].z.w } : null; const RUN = /\bbieg|maraton|\brun/, Q = RUN.test(Insights.fold(r.name)) ? zAll().filter(g => !g.z?.w && !g.zw && !used.has(g.k) && Math.abs(g.sum - a) < .005 && RUN.test(Insights.fold(g.shop))) : []; return Q.length === 1 ? { t: 'link', g: Q[0], a } : null; }
  return C.length && (C.length === 1 || C[0].h > C[1].h || C[0].d < C[1].d - .5) ? C[0] : null;
}
const zTop = g => g.it.filter(l => l.a > 0 && !EXTRA.test(l.n)).sort((p, q) => q.a - p.a)[0]?.n || g.x?.note || '';
function zHint(r) {
  const p = zPair(r), id = { 'data-i': r.id }, w = p && `${esc(p.g.shop)}, ${dg(p.g.d)}`;
  return `<div class="zln${p ? '' : ' z0'}">${!p ? act('zfind', 'Znajdź zakup', id, 'gh') : p.t === 'done' ? `<small class="mut">Zwrot ${nf2.format(p.a)} zł przy zakupie (${w}) jest już zapisany. Jeśli pieniądze są na koncie, usuń ten wpis.</small>` : `<small>${p.t === 'wait' ? 'Ten zwrot czeka już przy zakupie' : 'Pasuje zakup'}: ${p.n || zTop(p.g) ? `<b>${esc(p.n || zTop(p.g))}</b>, ` : ''}${w}, ${nf2.format(p.a)} zł</small><span class="row">${act('zlink', 'Połącz', { ...id, 'data-k': p.g.k }, 'pri')}${act('zfind', 'Inny', id, 'gh')}</span>`}</div>`;
}
// wpis dostaje zakup; to, czego zakup nie pokrywa, zostaje osobno
function zBind(s, id, k, v) { const r = s.receivables.find(q => q.id === id); if (!r) return 0; const rest = r.k === k ? 0 : R.r2((+r.amt || 0) - v); r.k = k; r.amt = v; if (rest > Math.max(5, (v + rest) * .15)) { s.receivables.splice(s.receivables.indexOf(r) + 1, 0, { id: uid(), name: r.name, amt: rest, kind: r.kind }); return rest; } return 0; }
// zakupy ze zwrotem, także te znane tylko z banku, bez paragonu
let zgC = {}; const zGrps = () => zgC.tx === S.tx ? zgC.v : (zgC = { tx: S.tx, v: [...new Set(allTx().filter(x => x.zs || x.zw).map(gKey))].map(zGroup).sort((a, b) => a.d < b.d ? 1 : -1) }).v;
// zamówienie z internetu oddane w całości, za które bank nic nie pobrał ani nie oddał: anulowane przed zapłatą
let wbC = {}; const webB = () => wbC.tx === S.tx ? wbC.v : (wbC = { tx: S.tx, v: [...new Set(allTx().filter(x => x.xid && x.bid && (isWeb(x) || isMail(x))).map(x => x.d + x.rid))].map(q => q.slice(0, 10)) }).v;
// pewne tylko wtedy, gdy inne zamówienia z tego czasu mają płatność z banku, czyli wyciągi z tych tygodni są wczytane
const zVoid = g => { if (g.zw < g.sum - .01 || g.z?.b?.length || dd(g.d, iso()) <= 10) return false; const P = zParts(S, g.k); return P.every(x => (isWeb(x) || isMail(x)) && x.xid && !x.bid && !x.bx?.length && !x.fx) && webB().filter(d => dd(d, g.d) <= 45).length > 2; };
function zSumUp() {
  const L = zGrps(), W = L.filter(g => g.z?.w), wk = new Set(W.map(g => g.k)), H = zMan().filter(r => !r.k || !wk.has(r.k)), y = iso().slice(0, 4), R1 = L.filter(g => g.zw > .005 && g.d.startsWith(y) && !zVoid(g)); return { W, H, y, R1, n: W.length + H.length, a: R.r2(sum(W, g => g.z.w) + sum(H, r => +r.amt || 0)) };
}
// zamrożone zakupy z datą, do której musisz zdecydować
function zwrBody() {
    const L = receipts(), { W, H, y, R1, n, a } = zSumUp(L), old = zOld(zGrps()), all = ui.zall;
    return `${n ? `<p>Zamrożone i do odebrania: <b class="nw">${zl(a)}</b>.</p>` : '<p class="mut">Na nic nie czekasz.</p>'}
    <div class="row">${act('zrp', 'Oddaję zakup', {}, W.length + H.length ? '' : 'pri')}</div>
    ${old.length > 1 ? `<div class="note"><span><b>${old.length} ${plur(old.length, 'zwrot ma', 'zwroty mają', 'zwrotów ma')} ponad 2 miesiące</b>, razem ${zl(sum(old, g => g.z.w))}. Sklep nie podał, czy oddał pieniądze.</span>${act('zwold', 'Wszystkie wróciły', {}, 'pri')}</div>` : ''}
    ${W.length ? `<section class="f"><h3>Z zakupów</h3><div class="list">${(all ? W : W.slice(0, 5)).map(g => `<div class="li zli"><button type="button" class="ln" data-a="zwopen" data-k="${esc(g.k)}"><span class="nt">${esc(g.it.filter(l => l.a > 0 && !EXTRA.test(l.n)).sort((p, q) => (Math.abs(q.a - g.z.w) < .005) - (Math.abs(p.a - g.z.w) < .005) || q.a - p.a)[0]?.n || g.shop)}</span><small class="mut">${esc(g.shop)}, ${dg(g.d)}${(q => q ? `, Twój wpis „${esc(q.name)}”` : '')(zRec(g.k))}${g.z.t ? `, do ${dg(g.z.t)}, ${dlSay(daysTo(g.z.t))}` : ', czekasz na pieniądze'}</small></button><b class="nw">${nf2.format(g.z.w)}</b><div class="row zdc">${act('zwkeep', 'Zostaje', { 'data-k': g.k }, 'gh')}${g.z.t ? act('zwsent', 'Odesłane', { 'data-k': g.k }) : act('zwgot', 'Przyszło', { 'data-k': g.k })}</div></div>`).join('')}</div>${W.length > 5 ? `<div>${act('zwmore', all ? 'Pokaż mniej' : `Pokaż wszystkie (${W.length})`, {}, 'gh')}</div>` : ''}</section>` : ''}
    <section class="f"><div class="row sp"><h3>Wpisane ręcznie</h3>${act('add', 'Dodaj', { 'data-v': 'rec', 'data-g': 'Zwroty' }, 'gh')}</div>${H.length ? `<div class="list">${H.map(r => { const p = `receivables.#${r.id}`, t = zHint(r); return `<div class="li zman">${txt(p + '.name')}${inp(p + '.amt', { l: 'Kwota ' + r.name })}${act('dlg', 'Wróciło', { 'data-v': 'back', 'data-i': r.id })}${X(p, r.name)}${t}</div>`; }).join('')}</div><p class="sm mut">Te liczę do majątku. Po połączeniu zakup przestanie być wydatkiem, więc nie policzę go dwa razy.</p>` : '<p class="mut">Tu dopiszesz zwrot, którego nie ma w zakupach.</p>'}</section>
    ${R1.length ? `<p class="mut">Z zakupów w ${y} roku oddali Ci już ${zl(sum(R1, g => g.zw))}, ${R1.length} ${plur(R1.length, 'zwrot', 'zwroty', 'zwrotów')}.</p>` : ''}`;
}
// stałe wejście do zwrotów na górze Wydatków
const zRow1 = fz => { const z = zSumUp(); return !z.n ? '' : `<button type="button" class="frz" data-a="go" data-v="rozliczenia"><span><b>Zwroty</b><small>${`czeka ${z.n} ${plur(z.n, 'zwrot', 'zwroty', 'zwrotów')}${fz ? `, zamrożone na zwroty z tego miesiąca ${zl(fz)}` : ''}`}</small></span><b class="nw">${zl(z.a)} ›</b></button>`; };
// ostatnie większe zakupy, które da się oddać
const retL = () => { const G = {}; for (const m of [0, 1, 2].map(i => M.add(today(), -i))) for (const x of txs(m)) if (!Bank.food(x.shop || '') && (x.shop || x.it?.length) && !/^(op[łl]aty bankowe|podatek)/i.test(x.shop || '') && plG(x) !== 'Restauracje i bary') G[gKey(x)] = 1; return Object.keys(G).map(zGroup).filter(g => g.d >= addD(iso(), -60) && g.d <= iso() && g.sum >= 40 && !g.z?.w && g.zw < g.sum - .01).sort((a, b) => a.d < b.d ? 1 : -1); };
const frozL = () => zGrps().filter(g => g.z?.w && g.z.t).map(g => ({ ...g, left: daysTo(g.z.t) })).sort((a, b) => a.left - b.left);
const dlSay = n => n < 0 ? 'termin minął' : leftSay(n);
const matL = () => zMan().filter(r => !r.k).map(r => ({ r, p: zPair(r) })).filter(q => q.p && q.p.t !== 'done').slice(0, 4);
const frzLine = () => { const F1 = frozL().filter(g => g.left <= 7); return F1.map(g => `<div class="ib"><span><b>${esc(g.shop)}: oddać czy zostaje?</b><small>${nf2.format(g.z.w)} zł zamrożone, do ${dg(g.z.t)}, ${dlSay(g.left)}</small></span>${act('dlg', 'Zdecyduj', { 'data-v': 'zwr' })}</div>`).join('') + matL().map(({ r, p }) => `<div class="ib"><span><b>Zwrot „${esc(r.name)}” to ten zakup?</b><small>${esc(p.g.shop)}, ${dg(p.g.d)}, ${nf2.format(p.a)} zł. Po połączeniu przestanie być wydatkiem.</small></span>${act('zlink', 'Tak, połącz', { 'data-i': r.id, 'data-k': p.g.k })}</div>`).join(''); };
// jedna linijka nad listą paragonów, szczegóły w oknie
const zLine = () => { const t = zTerm().filter(g => !g.ok); return t.length ? `<div class="ib"><span><b>Możesz jeszcze oddać: ${t.length} ${plur(t.length, 'zakup', 'zakupy', 'zakupów')}</b><small>najbliższy termin ${dg(t[0].end)}, ${leftSay(t[0].left)}</small></span>${act('dlg', 'Zobacz', { 'data-v': 'zter' })}</div>` : ''; };
// ile naprawdę kosztują zakupy w sieci: zapłacone, oddane i to, co zostało; rachunki nie są zakupami
function netSum(r) {
  const L = receipts().filter(g => okIn(g.d, r) && g.parts.some(p => isWeb(p.x) || isMail(p.x)) && g.it.some(l => l.a > 0 && l.k !== 'rachunki')), by = {}, kd = {}, add = (o, k, a, z, n) => { const q = o[k] ||= { k, a: 0, z: 0, n: 0, r: 0 }; q.a += a; q.z += z; q.n += n; if (z > .005) q.r += n; };
  for (const g of L) { const z = g.zw || 0; add(by, g.shop, g.sum, z, 1); const T = sum(g.it, l => l.a), F0 = g.it.filter(l => l.z && l.a > 0), fs = sum(F0, l => l.a); if (T > 0) for (const l of g.it) { const a = l.a * g.sum / T; add(kd, l.k || 'inne', a, fs > 0 ? l.z && l.a > 0 ? z * l.a / fs : 0 : z * l.a / T, 1); } }
  const t = R.r2(sum(L, g => g.sum)), z = R.r2(sum(L, g => g.zw || 0)), srt = o => Object.values(o).sort((p, q) => q.a - q.z - (p.a - p.z) || q.a - p.a); return { n: L.length, t, z, left: R.r2(t - z), w: R.r2(sum(L, g => g.z?.w || 0)), by: srt(by), kd: srt(kd).filter(q => q.k !== 'rachunki' && q.a > 1) };
}
const zFigs = L => { const z = zSumUp(L), y = OKP().y, q = netSum(y), one = (v, t, b, k) => `<button type="button" data-a="dlg" data-v="${v}"><span>${t}</span><b class="nw">${b}</b><small>${k}</small></button>`; return (z.n || z.R1.length ? one('zwr', 'Zwroty', zl(z.n ? z.a : sum(z.R1, g => g.zw)), z.n ? `czeka ${z.n} ${plur(z.n, 'zwrot', 'zwroty', 'zwrotów')}` : `oddali Ci w ${z.y}`) : '') + (q.n ? one('siec', 'Zakupy w internecie', zl(q.left), `${y.n.toLowerCase()}, bez zwrotów`) : ''); };
// ---------- zakupy, których kategoria została usunięta z planu ----------
let orC = {}; function orph() {
  if (orC.t === S.tx && orC.s === S.streams && orC.j === S.jars) return orC.v; const G = {}, has = new Set(calc().items.map(i => i.id));
  for (const x of allTx()) if (x.cat && !has.has(x.cat)) { const g = G[x.cat] ||= { id: x.cat, n: 0, a: 0, sh: {}, k: {}, ms: new Set() }; g.n++; g.a += x.amt; const nm = shn(x.shop) || x.note || 'bez nazwy'; g.sh[nm] = (g.sh[nm] || 0) + x.amt; g.ms.add(x.d.slice(0, 7)); const T = sum(x.it || [], l => l.a); if (T > 0) for (const l of x.it) { const k = isWeb(x) || isMail(x) ? l.k : lKind(l); g.k[k] = (g.k[k] || 0) + l.a / T * x.amt; } else { const k = mshopK(x.shop) || ''; g.k[k] = (g.k[k] || 0) + x.amt; } }
  const v = Object.values(G).map(g => { const top = SPL.map(q => [q, sum(q[1], k => g.k[k] || 0)]).sort((a, b) => b[1] - a[1])[0], sure = top[1] >= g.a * .6 && !kCat(top[0][1][0]); return { ...g, kd: sure ? top[0][1] : null, nm: sure ? top[0][0] : webOther() === 'poza' ? 'Inne' : 'Przywrócona', avg: Math.round(g.a / Math.max(1, g.ms.size) / 10) * 10, top: Object.entries(g.sh).sort((a, b) => b[1] - a[1]).slice(0, 5) }; }).sort((a, b) => b.a - a.a);
  orC = { t: S.tx, s: S.streams, j: S.jars, v }; return v;
}
// prawdziwa nazwa i kwoty zgubionej kategorii z codziennych kopii, od najnowszej
let orF = {}, orB = 0; async function orFind() {
  if (orB || !FIN?.copies || FIN.off()) return; const need = () => orph().filter(g => !(g.id in orF)).map(g => g.id); if (!need().length) return; orB = 1;
  try { const ids = Object.keys(await FIN.copies.list()).sort().reverse().slice(0, 14); for (const i of ids) { if (!need().length) break; const j = JSON.parse(await FIN.copies.get(i) || 'null'); if (!Array.isArray(j?.streams) || !idsOk(j)) continue; for (const g of need()) { const x = j.streams.find(q => q.id === g); if (x) orF[g] = clone(x); } } for (const g of need()) orF[g] = null; } catch (e) { }
  orB = 0; if (ui.dlg?.t === 'orph') render();
}
const orBack = (s, g, name) => { const f = orF[g.id], o = s.streams.find(x => x.id === rcDef()), G = s.groups.some(x => x.id === f?.grp) ? f.grp : o?.grp || s.groups.find(x => x.type === 'out')?.id; s.streams.push(f ? { ...clone(f), name: name || f.name, grp: G } : { id: g.id, name: name || g.nm, grp: G, steps: [{ from: today(), amt: g.avg }], to: '', months: [], ov: {}, todo: false, ...(g.kd ? { kd: g.kd } : {}) }); };
// kategoria zniknęła, a zakupy na nią wskazują: przywracam ją sam, a pojedyncze zakupy przenoszę do pasującej
async function orphFix(again) {
  if (!S?.settings?.start || !orph().length) return 0; await orFind(); if (FIN?.copies && orph().some(g => !(g.id in orF))) return 0;
  if (ui.dlg || Object.keys(pend).length) { if (!again) setTimeout(orphFix, 30000, 1); return 0; }
  const L = orph(), big = L.filter(g => g.n >= 5), small = L.filter(g => g.n < 5), nm = big.map(g => orF[g.id]?.name || g.nm); if (!L.length) return 0;
  edit(s => {
    for (const g of big) orBack(s, g, '');
    const W = big.find((g, i) => /^inne/i.test(nm[i]))?.id || webOther();
    for (const g of small) { for (const m in s.tx) for (const x of s.tx[m]) if (x.cat === g.id) { const k = mshopK(x.shop), c = k && kCat(k) || W; x.cat = c === 'poza' ? '' : c; } catMove(s, g.id, W); }
  }, big.length ? `${big.length > 1 ? 'Wróciły kategorie' : 'Wróciła kategoria'}: ${nm.join(', ')}. Zakupy znów mają swoje miejsce.` : '');
  return L.length;
}
const orphLine = () => { const L = orph(), n = sum(L, g => g.n), a = sum(L, g => g.a); return a >= 1 ? `<div class="ib"><span><b>${n} ${plur(n, 'zakup', 'zakupy', 'zakupów')} bez kategorii, razem ${zl(a)}</b><small>ich kategorii nie ma już w planie</small></span>${act('dlg', 'Napraw', { 'data-v': 'orph' })}</div>` : ''; };
// ---------- Do sprawdzenia: wszystko, co czeka na Twoją decyzję, w jednym oknie ----------
const missLine = () => { const no = S.settings.misno, a = addD(iso(), -30), q = noRc(no && addD(no, 1) > a ? addD(no, 1) : a); return q ? `<div class="ib"><span><b>Bez paragonu: ${q.n} ${plur(q.n, 'zakup', 'zakupy', 'zakupów')}</b>${ui.zmiss ? `<br>${q.by.map(([s, k, v, d]) => `${s}: ${k} na ${zl(v)}, od ${dg(d)}`).join('<br>')}<br><span class="mut">W rozszerzeniu ustaw „Pobieraj od” na ${dg(q.from)} ${q.from.slice(0, 4)}. Zapisane już paragony pominę.</span>` : '<small>z wyciągu z banku</small>'}</span><span class="row">${ui.zmiss ? act('misno', 'Pomiń', {}, 'gh') : ''}${act('zmiss', ui.zmiss ? 'Zwiń' : 'Pokaż', { 'aria-expanded': String(!!ui.zmiss) })}</span></div>` : ''; };
const dupLine = () => { const n = dupPairs().length; return n ? `<div class="ib"><span><b>${n === 1 ? 'Jeden zakup zapisany dwa razy?' : `${n} ${plur(n, 'zakup', 'zakupy', 'zakupów')} zapisane dwa razy?`}</b><small>zostaw jeden wpis albo potwierdź, że to dwa zakupy</small></span>${act('dlg', 'Pokaż', { 'data-v': 'dups' })}</div>` : ''; };
// propozycje kwot i kategorie bez kwoty: zwinięte pod budżetem, nie w „Do sprawdzenia”
function ideas() {
  const T = tips(), no = new Set(S.settings.tipno || []), Z = noAmt(), z0 = new Set(Z.map(i => i.id)), by = Object.fromEntries(T.map(t => [t.i.id, t])), A = T.filter(t => !z0.has(t.i.id) && !no.has(t.i.id)), B = Z.filter(i => !no.has(i.id)).sort((a, b) => (by[b.id]?.avg || 0) - (by[a.id]?.avg || 0)), H = Z.length + T.filter(t => !z0.has(t.i.id)).length - A.length - B.length; const more = `${eatC() ? '' : act('eat', `Rozdziel „${esc(catName(rcDef()))}”`, {}, 'gh')}${spOpts().length ? act('spl', `Wydziel z „${esc(catName(webOther()))}”`, {}, 'gh') : ''}`; if (!A.length && !B.length && !H && !more) return '';
  const row = (i, t) => `<div class="ib idea"><span><button type="button" class="ln" data-a="stream" data-v="${esc(i.id)}"><b>${esc(i.name)}</b></button><small>${t?.avg ? `zwykle ${n0(t.avg)} zł na miesiąc${t.plan ? `, w planie ${n0(t.plan)}` : ''}` : 'prawie nic tu nie wydajesz'}</small></span><span class="row idb">${t?.avg ? act('tip', t.plan ? 'Wpisz ' + n0(t.avg) : 'Do budżetu', { 'data-v': i.id, 'data-i': t.avg }) : ''}${t?.plan ? '' : act('jarnew', 'Do skarbonki', { 'data-v': i.id, 'data-i': t?.avg || 0 })}${act('tipno', '✕', { 'data-v': i.id, 'aria-label': 'Ukryj: ' + i.name, title: 'Ukryj' }, 'gh ic')}</span></div>`;
  return fold('idea', 'Propozycje i kategorie bez kwoty', `${A.length + B.length}`, () => `<p class="mut">Kategorie zbierają wydatki, ale nie mają kwoty w planie. Nic nie musisz z nimi robić.</p>${A.map(t => row(t.i, t)).join('')}${B.map(i => row(i, by[i.id])).join('')}${zdNote()}${more || H ? `<div class="row">${more}${H ? act('tipall', `Pokaż ukryte: ${H}`, {}, 'gh') : ''}</div>` : ''}`);
}
const chkAll = () => [['Bank', bqNote()], ['Zakupy', frzLine() + zLine() + webLine() + dupLine() + ordLine() + missLine()], ['Rozliczenia', backLine()], ['Budżet', orphLine()]].map(([t, h]) => [t, h.replace(/class="note( warn)?"/g, 'class="ib"').replace(/(data-a="(?:bqgo|webfix)"[^>]*) class="pri"|class="pri"( data-a="(?:bqgo|webfix)")/g, '$1$2').replace(/\.<\/b>/g, '</b>').replace('>Szybkie sprawdzanie<', '>Sprawdź<')]).filter(q => q[1]);
const chkN = L => sum(L, q => q[1].split('class="ib"').length - 1);
const chkBtn = (t = 'Do sprawdzenia') => { const n = chkN(chkAll()); return n ? act('dlg', `${t}<i class="cnt">${n}</i>`, { 'data-v': 'spr', 'aria-label': `Do sprawdzenia: ${n}` }, 'chk') : ''; };
const chkLine = () => { const L = chkAll(), n = chkN(L); return n ? `<button type="button" class="chkl" data-a="dlg" data-v="spr"><span><b>Do sprawdzenia</b><small>${L.map(q => q[0].toLowerCase()).join(', ')}</small></span><i class="cnt">${n}</i></button>` : ''; };
const wAdd = () => rcBtns('', 'cam') + bkBtn('', 'up') + (FIN?.mail?.can() ? act('mail', ico('mail') + 'Gmail') : '');
const zHome = () => { const b = ui.zb; ui.zb = 0; return b && view() !== 'rozliczenia' ? { t: 'zwr' } : null; };
const backLine = () => { const n = backSug().length + (mineSug().length ? 1 : 0); return n ? `<div class="note"><span><b>Bliscy oddali Ci pieniądze: ${n} do wyjaśnienia.</b></span>${act('go', 'Sprawdź', { 'data-v': 'rozliczenia' })}</div>` : ''; };
const sprHome = () => { const b = ui.sprb; ui.sprb = 0; return b && chkAll().length ? { t: 'spr' } : null; };
const owing = () => Object.keys(S.tx).flatMap(m => txs(m).filter(x => owed(x) > 0).map(x => ({ x, m }))).sort((a, b) => a.x.d < b.x.d ? 1 : -1);
const txName = x => shn(x.shop) || x.note || catName(x.cat);
// zwrot najpierw spłaca umówioną część znajomych, a nadwyżka zmniejsza Twój koszt
function repay(x, p) { x.full ??= x.amt; x.back = R.r2((x.back || 0) + p); if (x.back > x.full - x.amt) x.amt = Math.max(0, R.r2(x.full - x.back)); }
function owePanel() {
  const L = owing(); if (!L.length) return '';
  return `<section class="panel"><div class="head"><h2>Znajomi oddadzą</h2><b class="nw">${nf2.format(sum(L, q => owed(q.x)))} zł</b></div><div class="list">${L.map(({ x, m }) => `<div class="li" style="grid-template-columns:minmax(0,1fr) auto auto"><button type="button" class="ln" style="text-align:left" data-a="txedit" data-v="${esc(x.id)}" data-m="${m}">${esc(x.who || txName(x))}<small class="mut" style="display:block">${esc([x.who ? txName(x) : '', dg(x.d)].filter(Boolean).join(', '))}</small></button><span class="nw">${nf2.format(owed(x))}</span>${act('repaid', 'Oddane', { 'data-v': x.id, 'data-m': m })}</div>`).join('')}</div></section>`;
}
const shares = (a, d) => [[1, 'Cała moja'], [2, 'Po pół'], [3, '1/3'], [4, '1/4']].map(([k, t]) => act(a, t, { ...d, 'data-k': k })).join('');

// ---------- wyciągi z banku ----------
const bkBtn = (i = '', k) => `<label class="${i ? 'q' : 'btn'}">${k ? ico(k) : i}Wyciąg<input type="file" id="bk-file" data-bkf="1" accept=".csv,.zip,.sta,.mt940,application/zip,application/x-zip-compressed,application/octet-stream,text/csv,text/comma-separated-values,application/vnd.ms-excel,text/plain" multiple></label>`;
// dni liczę z samej daty, bez godzin: przy zmianie czasu doba ma 23 albo 25 godzin; wynik zapamiętuję, bo te same daty wracają tysiące razy
const DI = {}, dayI = d => DI[d] ??= Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5, dayN = (a, b) => dayI(b) - dayI(a), dd = (a, b) => Math.abs(dayN(a, b));
// operacje odłożone na później leżą w danych, więc widać je na każdym urządzeniu
// doładowania ZEN z księgi, które nie mają jeszcze swojego przelewu z innego banku; bank podpisuje taki przelew operatorem płatności, np. Autopay
const TOPN = /^(Autopay|PayU|PayPro|Przelewy ?24|Tpay|Blue Media)/i, isTop = o => /^Doładowanie ZEN/.test(o.n || '');
function zenTops(K0 = S.kont) {
  const L = Object.values(K0 || {}).flatMap(K => K.o).filter(o => o.t), fit = (a, b) => Math.abs(a.a + b.a) < .005 && opGap(a, b) <= 3 ? opGap(a, b) : null, out = L.filter(o => o.a < 0), used = new Set(nearPairs(L.filter(o => o.a > 0 && !isTop(o)), out.filter(o => !isTop(o)), fit).values()), P = nearPairs(L.filter(o => o.a > 0 && isTop(o)), out.filter(o => !used.has(o)), fit);
  return L.filter(o => o.a > 0 && isTop(o) && !P.has(o));
}
const topHit = (F, o) => { const i = TOPN.test(o.nm) ? F.findIndex(t => Math.abs(t.a - o.amt) < .005 && opGap(t, o) <= 1) : -1; return i >= 0 && !!F.splice(i, 1); };
// przelew odłożony na później okazał się doładowaniem, bo wyciąg z ZEN przyszedł po nim
const lateTop = () => { if (!S?.settings?.start || !late().some(o => o.kind === 'ask' && TOPN.test(o.nm))) return 0; const F = zenTops(), H = late().filter(o => o.kind === 'ask' && topHit(F, o)).map(o => o.id); if (H.length) quiet(s => { const L = (s.todo.bk || []).filter(o => !H.includes(o.id)); if (L.length) s.todo.bk = L; else delete s.todo.bk; for (const i of H) if (!s.rules.some(q => q.n === '#' + i)) s.rules.push({ n: '#' + i, c: '-', e: 1 }); }); return H.length; };
// przelewy do takich firm to rachunki, więc od razu znam kategorię
const BILLK = new Set(['raty', 'prąd', 'telefon', 'ubezpieczenia', 'siłownia']);
const isLate = o => !o.st && (o.kind === 'ask' && !o.c || o.kind === 'friend' && !o.tgt), late = () => S.todo.bk || [];
// rozliczenia z ludźmi i gotówka: pieniądze zmieniają miejsce, ale to nie wydatek; osoby zapisujesz w ustawieniach konta
const MVN = { p2p: 'Rozliczenie z kimś', cash: 'Wypłata z bankomatu' }, MVO = [['gift', 'Prezent'], ...Object.entries(MVN)], isAtm = n => /^bankomat|bankomatu\b|^wyp[łl]ata got/i.test(n || '');
const ROLE = ['mama', 'tata', 'partnerka', 'partner', 'rodzina', 'brat', 'siostra', 'kolega', 'koleżanka', 'znajomy', 'znajoma'];
const whoP = n => { const w = Bank.fold(n || '').split(' ').filter(q => q.length > 1); return w.length ? (S.settings.ppl || []).find(p => { const a = Bank.fold(p.n).split(' ').filter(q => q.length > 1); return w.length === 1 ? w[0] === Bank.fold(p.r || '') || a.length === 1 && a[0] === w[0] : a.length > 1 && a.filter(q => w.includes(q)).length > 1; }) : null; };
const mvSug = o => isMe(o.nm) ? '' : o.kind === 'ask' && isAtm(o.nm) ? 'cash' : whoP(o.nm) || o.kind === 'ask' && (o.tel || /^Przelew na telefon/.test(o.nm) || person(o.nm)) ? 'p2p' : '';
const mvKey = o => o.mv && /^Przelew na telefon/.test(o.nm) && o.note && !/^(przelew|transakcja)? ?p2p$/i.test(o.note.trim()) ? 'id:' + o.id : o.key;
const learnP = (s, n) => { if (person(n) && !isMe(n) && !whoP(n) && !(s.settings.ppl || []).some(p => p.n === n)) (s.settings.ppl ||= []).push({ n, r: '' }); };
const putMv = (s, o, a, t) => { const L = s.todo.mv ||= []; if (!L.some(q => q.id === o.id)) L.push({ id: o.id, d: o.d, a: R.r2(a), w: o.nm, t, ...(o.note ? { nt: o.note } : {}) }); };
const pplRead = t => String(t).split(/[,;\n]+/).map(q => q.trim()).filter(Boolean).map(q => { const w = q.split(/\s+/), i = w.findIndex((z, i) => i && ROLE.includes(z.toLowerCase())); return { n: w.filter((z, j) => j !== i).join(' ').slice(0, 60), r: i < 0 ? '' : w[i].toLowerCase() }; });
const pplSug = () => { const c = {}; for (const n of [...allTx().filter(x => !x.u).map(x => x.shop), ...Object.values(S.inc).flat().map(x => x.nm), ...(S.todo.mv || []).map(x => x.w), ...late().map(o => o.nm)]) if (n && person(n) && !isMe(n) && !whoP(n)) { const k = Bank.fold(n).split(' ').sort().join(' '); (c[k] ||= { n, c: 0 }).c++; } return Object.values(c).sort((a, b) => b.c - a.c).slice(0, 8); };
// ktoś oddał dokładnie tyle, ile kosztował niedawny zakup
// opis przelewu bez dopisków banku: „Krzesło Dla Jan S Od …” → „Krzesło”
const ntClean = t => String(t || '').replace(/\s*mobile-payment.*$/i, '').replace(/^telephone transfer /i, '').replace(/ to \p{L}+ from .*$/iu, '').replace(/\s*dla \p{L}[\p{L} ]{0,40}?od \p{L}.*$/iu, '').replace(/\s*(przelew )?p2p\S*.*$/i, '').replace(/^[ .,]+|[ .,]+$/g, '').trim();
const ntOk = t => { const c = ntClean(t); return /^(przelew( srodkow| środków)?|transakcja)$/i.test(c) ? '' : c; };
// o czym jest opis i jakie zakupy do tego pasują
const RTOP = [[/ramen|burger|pizz|obiad|kolac|chinczyk|sushi|kebab|jedzeni|piw|restaur|rewolucj/, /ramen|burger|pizz|sushi|kebab|restaur|bistro|\bfoods?\b|rewolucj|mexican|chata|\bbar\b|grill/, x => noK(x) === 'gastro'], [/kino|film|diuna|multikin|seans/, /multikin|cinema|helios|finat|kino/], [/escape|pokoj zagad/, /lockme|escape|zagad/], [/lek\b|leki|aptek|lekarstw/, /aptek|\bdoz\b|gemini|medistore/], [/fryzjer\w* ps|\bpies|\bpsa\b|\bpsow|groom|weteryn|operacj|obroz|karm/, /groom|klinik|weteryn|lapk|zooart|zooplus|maxi ?zoo|kakadu/], [/fryzjer/, /fryzj|barber|booksy|groom/], [/wyjazd|weekend|nocleg|hotel|gory|gorach|rozliczenie/, /booking|airbnb|hotel|nocleg|intercity|pkp|orlen/], [/bilet|pociag|muze/, /bilet|intercity|pkp|koleje|muze|wizz|ryanair|getyourguide|tiqets/], [/przejazd|uber|bolt|taxi|taksow/, /uber|bolt|freenow|taxi/], [/bluz|czapk|koszulk|spodn|buty|gacie|ubran/, /dzik|wksklep|zalando|medicine|adidas|nike|reserved|decathlon|8a pl/], [/bieg|runmag|maraton/, /runmag|maraton|bieg/]];
let bsC = {}; function backSug() {
  const mv = S.todo.mv || []; if (bsC.tx === S.tx && bsC.mv === mv) return bsC.v; const G = {};
  for (const x of allTx()) { const g = G[gKey(x)] ||= { k: gKey(x), x, d: x.d, shop: txName(x), sum: 0, left: 0, z: 0, f: '' }; g.sum = R.r2(g.sum + gross(x)); g.left = R.r2(g.left + x.amt + owed(x)); if (x.zs || x.zf || x.zw) g.z = 1; g.f += ' ' + Insights.fold([x.shop, Bank.shop(x.shop || ''), x.note, ...(x.it || []).map(l => l.n)].join(' ')); }
  const L = Object.values(G).filter(g => !g.z && g.left >= 5), out = [];
  for (const q of mv) {
    if (!(q.a < 0) || q.t !== 'p2p' || q.ok || isMe(q.w)) continue; const a = -q.a, n = Insights.fold(ntOk(q.nt)), T = zTok(n), tops = RTOP.filter(t => t[0].test(n));
    const C = L.filter(g => g.left >= a - .005 && g.d <= addD(q.d, 2) && dd(g.d, q.d) <= 60).map(g => {
      const days = dd(g.d, q.d), eq = Math.abs(g.sum - a) < .005 && a >= 20 && days <= (n ? 30 : 7), word = T.some(t => g.f.includes(' ' + t)), top = !Bank.food(Bank.shop(g.x.shop || '')) && tops.some(t => t[1].test(g.f) || t[2]?.(g.x)), part = [2, 3, 4, 5].some(k => Math.abs(g.sum / k - a) <= Math.max(.5, a * .01));
      const w = (eq ? 3 : 0) + (word ? Bank.food(Bank.shop(g.x.shop || '')) ? 1.5 : 3 : 0) - (tops.length && !top && !word ? 1 : 0) + (top ? 2.5 : 0) + (part ? 1.5 : 0) + (a >= g.sum * .7 && !eq ? 1 : 0) + (n && !tops.length && !word && a >= 300 && a >= g.sum * .4 ? 1 : 0) + (days <= 3 ? 1 : days <= 10 ? .5 : days > 30 ? -1 : 0); return { ...g, w };
    }).filter(g => g.w >= 3).sort((a, b) => b.w - a.w || (a.d < b.d ? 1 : -1)).slice(0, 5); if (C.length) out.push({ q, a, n: ntOk(q.nt), C });
  }
  bsC = { tx: S.tx, mv, v: out.sort((a, b) => b.a - a.a) }; return bsC.v;
}
// duże przelewy na telefon bez opisu to zwykle przelewy na własne konto w innym banku
const mineSug = () => (S.todo.mv || []).filter(q => q.t === 'p2p' && !q.ok && (isMe(q.w) || q.a >= 300 && /^Przelew na telefon/.test(q.w) && !ntOk(q.nt)));
const whoMv = q => whoP(q.w)?.n || whoP(q.w + ' ' + (String(q.nt || '').match(/\bod (\p{L}[\p{L} ]+)/iu)?.[1] || ''))?.n || q.w;
function backPanel() {
  const L = backSug(), M1 = mineSug(), n = ui.bsAll ? 99 : 5; if (!L.length && !M1.length) return '';
  return `${M1.length ? `<section class="panel"><h2>To Twoje konto?</h2><p>${M1.length === 1 ? 'Przelew' : 'Przelewy'} bez opisu, razem <b class="nw">${zl(sum(M1, q => Math.abs(q.a)))}</b>: ${M1.slice(0, 6).map(q => `<span class="nw">${nf2.format(Math.abs(q.a))} zł, ${dg(q.d)}</span>`).join('; ')}${M1.length > 6 ? ` i ${M1.length - 6} więcej` : ''}.</p><div class="row">${act('mvown', 'Tak, moje konto', {}, 'pri')}${act('mvnot', 'Nie, do kogoś', {}, 'gh')}</div></section>` : ''}${L.length ? `<section class="panel"><div class="head"><h2>Za co te pieniądze?</h2><span class="mut">${L.length}</span></div><p>Ktoś oddał Ci pieniądze. Wskaż zakup, a odejmę je od wydatku.</p><div class="list">${L.slice(0, n).map(b => { const v = ui.bs?.[b.q.id] || b.C[0].k; return `<div class="bsg"><div class="row sp"><span><b>${esc(whoMv(b.q))}</b><small class="mut">${esc([b.n, dg(b.q.d)].filter(Boolean).join(', '))}</small></span><b class="nw">+${nf2.format(b.a)}</b></div><select id="bs-${esc(b.q.id)}" data-bs="${esc(b.q.id)}" aria-label="Zakup">${b.C.map(g => opt(g.k, `${g.shop}, ${nf2.format(g.sum)} zł, ${dg(g.d)}`, v)).join('')}</select><div class="row">${act('mvzw', 'Odejmij', { 'data-v': b.q.id, 'data-g': v })}${act('mvok', 'To nie za zakup', { 'data-v': b.q.id }, 'gh')}</div></div>`; }).join('')}</div>${L.length > 5 ? `<div>${act('bsall', ui.bsAll ? 'Pokaż mniej' : `Pokaż wszystkie (${L.length})`, {}, 'gh')}</div>` : ''}</section>` : ''}`;
}
const mvBuy = q => q.a < 0 && q.t === 'p2p' ? allTx().filter(x => !x.full && !x.zs && !(x.rb || []).length && Math.abs(x.amt + q.a) < .005 && x.d <= q.d && dd(x.d, q.d) <= 30).sort((a, b) => a.d < b.d ? 1 : -1)[0] : null;
function mvPanel() {
  const L = S.todo.mv || [], y = iso().slice(0, 4), Y = L.filter(q => q.d.startsWith(y)), P = {}, sgs = pplSug().length; if (!L.length && !(S.settings.ppl || []).length && !sgs) return '';
  for (const q of Y) { const p = q.t === 'cash' ? null : whoP(whoMv(q)), k = q.t === 'cash' ? MVN.cash : p?.n || q.w; (P[k] ||= { k, r: p?.r, cash: q.t === 'cash', L: [], o: 0, i: 0 }).L.push(q); if (q.a > 0) P[k].o += q.a; else P[k].i -= q.a; }
  const G = Object.values(P).sort((a, b) => b.o + b.i - a.o - a.i), T = G.filter(g => !g.cash);
  return `<section class="panel"><div class="head"><h2>Rozliczenia i gotówka</h2>${act('ppl', 'Osoby')}</div>${G.length ? `<p>To nie są wydatki. W ${y}: wysłane <b class="nw">${zl(sum(T, g => g.o))}</b>, otrzymane <b class="nw">${zl(sum(T, g => g.i))}</b>.</p><div class="list">${G.map(g => { const op = ui.mv === g.k; return `<div class="bk mvr"><button type="button" data-a="mvo" data-v="${esc(g.k)}" aria-expanded="${op}">${esc(g.k)}<small>${esc([g.r, g.cash ? `${g.L.length} ${plur(g.L.length, 'wypłata', 'wypłaty', 'wypłat')}` : [g.o && `wysłane ${nf2.format(g.o)}`, g.i && `otrzymane ${nf2.format(g.i)}`].filter(Boolean).join(', ')].filter(Boolean).join(', '))}</small></button><b class="nw">${g.i > g.o ? '+' : ''}${nf2.format(Math.abs(g.o - g.i))}</b>${op ? `<div class="sub">${g.L.sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 40).map(q => `<div class="row sp"><span>${dg(q.d)}${q.nt ? `<small class="mut" style="display:block">${esc(q.nt)}</small>` : ''}</span><span class="row"><b class="nw">${q.a < 0 ? '+' : ''}${nf2.format(Math.abs(q.a))}</b>${q.a > 0 ? act('mvtx', 'To wydatek', { 'data-v': q.id }, 'gh') + (q.t === 'cash' ? '' : act('mvown', 'Moje konto', { 'data-v': q.id }, 'gh')) : ''}</span></div>${(x => x ? `<div class="row sp"><span>Tyle samo kosztuje: ${esc(txName(x))}, ${dg(x.d)}</span>${act('mvzw', 'To zwrot za to', { 'data-v': q.id, 'data-k': x.id })}</div>` : '')(backSug().some(b => b.q.id === q.id) ? null : mvBuy(q))}`).join('')}</div>` : ''}</div>`; }).join('')}</div>` : '<p class="mut">Dodaj bliskich i znajomych, a przelewy z nimi przestaną liczyć się jako wydatki i przychody.</p>'}</section>`;
}
const sureAmt = a => a >= 50 && Math.abs(a % 1) > .004;
// Wpływy od sklepów i osób, które starsza wersja pomijała jako „to nie przychód”. Został po nich tylko numer, więc przy ponownym pobraniu pokazuję je jeszcze raz.
// q.e: pominięte świadomie; ops: zakup skreślony razem ze swoim zwrotem zostaje skreślony
const shopIn = n => !person(n) && BACKW.test(Bank.fold(n)), inName = n => plc(n)?.n || Bank.shop(n);
const sureIds = () => { const L = new Set(); for (const x of allTx()) for (const i of [x.bid, ...(x.rb || []), ...(x.bx || []), ...(x.zs?.b || []).map(q => q[0])]) if (i) L.add(i); for (const x of Object.values(S.inc).flat()) L.add(x.bid); for (const x of [...S.firm.ops, ...(S.todo.mv || [])]) L.add(x.id); return L; };
function lostIn(ops) {
  const R0 = new Set(S.rules.filter(q => q.n[0] === '#' && !q.e).map(q => q.n.slice(1))); if (!R0.size) return new Set(); const sure = sureIds(), out = ops.filter(o => o.kind === 'out' && R0.has(o.id) && !sure.has(o.id)), used = new Set();
  return new Set(ops.filter(o => (o.kind === 'friend' || o.kind === 'in') && R0.has(o.id) && !sure.has(o.id) && !isMe(o.nm) && incSug(o.nm) !== 'own' && (o.ret || o.kind === 'friend' || shopIn(o.nm) || person(o.nm))).filter(o => { const q = !person(o.nm) && out.find(q => !used.has(q.id) && (q.key === o.key || zNear({ shop: inName(q.nm) }, inName(o.nm))) && Math.abs(q.amt - o.amt) < .005 && q.d <= o.d && dd(q.d, o.d) <= 120); if (q) used.add(q.id); return !q; }).map(o => o.id));
}
// ---------- zgodność z bankiem ----------
// Księga konta: { n: nazwa, cur, per: okresy, pe i pf: okresy z banku i z plików, pts: salda na koniec dnia, o: [{ id, x: drugi numer, d, a, n, t: własny przelew }] }.
// To samo konto z pliku i z banku bywa pod dwoma kluczami, a ta sama operacja ma w nich dwa numery; łączę je w jedną księgę.
const ebId = i => /^eb/.test(i || '');
const perM = L => { const O = []; for (const p of [...L].sort((p, q) => p[0] < q[0] ? -1 : 1)) { const l = O.at(-1); if (l && p[0] <= addD(l[1], 1)) { if (p[1] > l[1]) l[1] = p[1]; } else O.push([...p]); } return O; }, perIn = (L, d) => L.some(p => d >= p[0] && d <= p[1]);
// które dni zna bank (e = 1), a które pliki; w starszych księgach poznaję to po samych operacjach
const perOf = (K, e) => { if (K[e ? 'pe' : 'pf']) return K[e ? 'pe' : 'pf']; const L = K.o.filter(o => ebId(o.id) === !!e || o.x && ebId(o.x) === !!e); return L.length ? perM([[L[0].d, L.at(-1).d], ...(L.length === K.o.length ? K.per : [])]) : []; };
const kontOf = (K, e) => K.o.filter(o => ebId(o.id) === !!e && !o.x);
const kontGen = n => /^(Przelew (na telefon|bez odbiorcy|wychodz|przychodz)|Płatność w internecie)/.test(n || '');
const opNear = (a, b) => !!a.n && !!b.n && (zNear({ shop: a.n }, b.n) || zNear({ shop: b.n }, a.n)), opGap = (a, b) => dd(a.d, b.d);
// bank i plik potrafią inaczej nazwać tę samą płatność: wystarczy ogólna nazwa po jednej stronie albo ten sam dzień i kwota z groszami
const opSame = (a, b) => opNear(a, b) || kontGen(a.n) || kontGen(b.n) || opGap(a, b) === 0 && Math.abs(a.a % 1) > .004;
function kontPair(A, B) {
  const free = [...B], P = new Map();
  for (const [n, name] of [[0, 1], [1, 1], [3, 1], [0, 0], [1, 0], [3, 0]]) for (const o of A) if (!P.has(o)) { const i = free.findIndex(q => Math.abs(q.a - o.a) < .005 && opGap(o, q) <= n && (!name || opNear(o, q))); if (i >= 0) P.set(o, free.splice(i, 1)[0]); }
  return P;
}
// pary plik → bank z dni, które mają oba źródła, i ile ich najwyżej mogło być; na skraju okresu data bywa przesunięta o dzień czy dwa, więc samotnej operacji szukam pary też tuż za nim
function kontTw(F0, B) {
  const f = perOf(F0, 0), e = perOf(B, 1), inW = o => perIn(f, o.d) && perIn(e, o.d), A1 = kontOf(F0, 0), B1 = kontOf(B, 1), a = A1.filter(inW), b = B1.filter(inW), P = kontPair(a, b), used = new Set(P.values());
  const more = (L, M1, put) => { const free = M1.filter(o => !inW(o)); for (const o of L) { const i = free.findIndex(q => Math.abs(q.a - o.a) < .005 && opGap(o, q) <= 3 && (opSame(o, q) || Math.abs(o.a % 1) > .004)); if (i >= 0) put(o, free.splice(i, 1)[0]); } };
  const m = Math.max(a.length, b.length); more(a.filter(o => !P.has(o)), B1, (o, q) => P.set(o, q)); more(b.filter(o => !used.has(o)), A1, (o, q) => P.set(q, o)); return { P, m };
}
// gdy znam operację pod jednym numerem, znam ją też pod drugim: ponowne pobranie nie zrobi z niej nowego wpisu
const kontAl = (seen, K0 = S.kont) => { for (const K of Object.values(K0 || {})) for (const o of K.o) if (o.x) { if (seen.has(o.id)) seen.add(o.x); else if (seen.has(o.x)) seen.add(o.id); } return seen; };
// salda konta po dniach; takie, które nie pasuje do sąsiednich, choć one pasują do siebie, stoi pod złą datą
function kontPts(K) {
  const df = (a, b) => { const x = sum(K.o.filter(o => o.d > a && o.d <= b), o => o.a); return K.pts[b].flatMap(p => K.pts[a].map(q => R.r2(p - q - x))).sort((p, q) => Math.abs(p) - Math.abs(q))[0]; }, fit = (a, b) => Math.abs(df(a, b)) < .005;
  const L = Object.keys(K.pts || {}).sort(), bad = L.filter((d, i) => i && i < L.length - 1 && !fit(L[i - 1], d) && !fit(d, L[i + 1]) && fit(L[i - 1], L[i + 1])), P = L.filter(d => !bad.includes(d));
  return { df, P, bad, ok: P.slice(1).flatMap((b, i) => fit(P[i], b) ? [[P[i], b]] : []) };
}
// operacja zostaje na liście raz, z oboma numerami; wygrywa pierwsza, bo ma datę księgowania z nowszego pobrania
const kontUniq = L => {
  const by = new Map(), one = []; for (const o of L) { const q = by.get(o.id) || o.x && by.get(o.x); if (!q) { one.push(o); by.set(o.id, o); if (o.x) by.set(o.x, o); continue; } const y = [o.id, o.x].find(i => i && i !== q.id && i !== q.x); if (y && !q.x) { q.x = y; by.set(y, q); } if (o.t) q.t = 1; } return one.sort((p, q) => p.d < q.d ? -1 : p.d > q.d ? 1 : 0);
};
// w jednej księdze łączę operację z pliku z tą samą z banku; pary przyjmuję tylko wtedy, gdy salda nie zaczną się przez to rozjeżdżać
function kontSelf(K) {
  const one = kontUniq(K.o), n = K.o.length - one.length; K.o = one; const { P } = kontTw(K, K); if (!P.size) return n; const left = K.o.filter(o => !P.has(o)), miss = o => { const q = kontPts({ ...K, o }); return q.P.length - 1 - q.ok.length; }; if (miss(left) > miss(K.o)) return n;
  for (const [f, o] of P) { o.x = f.id; if (f.t) o.t = 1; if (f.n && (!o.n || kontGen(o.n))) o.n = f.n; } K.o = left; return n + P.size;
}
const kontBank = K => K.n.split(',')[0] + '|' + (K.cur || '');
function kontJoin(s, keep = '') {
  const K = s.kont || {}; let n = 0;
  // XXX to u banku „bez waluty”, czyli złotówki; konto bez operacji i sald nic nie wnosi
  for (const i of Object.keys(K)) { if (/^(PLN|XXX)$/.test(K[i].cur || '')) { delete K[i].cur; n++; } if (i !== keep && !K[i].o.length && !Object.keys(K[i].pts || {}).length) { delete K[i]; n++; } }
  for (const i in K) n += kontSelf(K[i]);
  for (const i of Object.keys(K)) for (const j of Object.keys(K)) {
    const a = K[i], b = K[j]; if (i === j || i === keep || !a?.o.length || !b?.o.length || kontBank(a) !== kontBank(b) || j !== keep && a.o.length > b.o.length) continue; // mniejsza trafia do większej
    // to samo konto: wspólny numer albo prawie wszystkie operacje z tych samych dni w parach
    const ids = new Set(b.o.flatMap(o => [o.id, o.x])); if (!a.o.some(o => ids.has(o.id) || o.x && ids.has(o.x))) { const T = [kontTw(a, b), kontTw(b, a)], c = T[0].P.size + T[1].P.size, m = T[0].m + T[1].m; if (!(c >= 5 && c >= .7 * m || c > 1 && c === m && T.every(t => [...t.P].every(([p, q]) => opSame(p, q))))) continue; }
    b.pe = perM([...perOf(a, 1), ...perOf(b, 1)]); b.pf = perM([...perOf(a, 0), ...perOf(b, 0)]); b.per = perM([...a.per, ...b.per]); b.pts ||= {}; for (const d in a.pts || {}) b.pts[d] = [...new Set([...(b.pts[d] || []), ...a.pts[d]])].slice(0, 6); b.o = kontUniq([...b.o, ...a.o]); if (a.n.length > b.n.length) b.n = a.n; kontSelf(b); delete K[i]; n++;
  }
  for (const i in K) for (const d of kontPts(K[i]).bad) { delete K[i].pts[d]; n++; }
  return n;
}
// jedna operacja z dwoma numerami zapisana w dwóch miejscach to pewny dubel: zostaje wpis z paragonem, zwrotem albo podziałem
function kontDup(s) {
  const W = {}, put = (i, t, x) => { if (i) (W[i] ||= []).push([t, x]); }, del = new Set(), out = [], G = {};
  for (const m in s.tx) for (const x of s.tx[m]) { (G[gKey(x)] ||= []).push(x); for (const i of [x.bid, ...(x.bx || [])]) put(i, 'w', x); for (const i of x.rb || []) put(i, 'o', x); for (const q of x.zs?.b || []) put(q[0], 'z', x); }
  for (const m in s.inc) for (const x of s.inc[m]) put(x.bid, 'p', x); for (const o of s.firm.ops) put(o.id, 'f', o); for (const q of s.todo.mv || []) put(q.id, 'r', q);
  const rich = k => G[k].some(x => x.it?.length || x.rid || x.zs || x.full != null || x.note) ? 2 : G[k].some(x => x.u) ? 1 : 0;
  for (const K of Object.values(s.kont || {})) for (const o of K.o) {
    const A1 = W[o.id], B1 = o.x && W[o.x]; if (!A1 || !B1) continue; const [ta, a] = A1[0], [tb, b] = B1[0]; if (a === b) continue;
    if (ta === 'w' && tb === 'w') { const ka = gKey(a), kb = gKey(b); if (ka === kb) continue; const na = a.shop || '', nb = b.shop || ''; if (na && nb && !zNear({ shop: na }, nb) && !zNear({ shop: nb }, na)) continue; const ra = rich(ka), rb = rich(kb), k = ra === rb ? (ebId(o.id) ? ka : kb) : ra > rb ? kb : ka; if (rich(k) === 2 && ra === rb || G[k].length > 1 || [G[k][0].bid, ...(G[k][0].bx || [])].filter(Boolean).length > 1) continue; del.add(G[k][0]); out.push(G[k][0]); }
    else if (ta === 'r' || tb === 'r') { const q = ta === 'r' && tb === 'r' ? (!a.ok === !b.ok ? (ebId(a.id) ? a : b) : a.ok ? b : a) : ta === 'r' ? a : b; del.add(q); out.push(q); }
    else if (ta === 'p' && tb === 'p' || ta === 'f' && tb === 'f') { const q = ebId(o.id) ? a : b; del.add(q); out.push(q); }
  }
  if (del.size) { for (const m in s.tx) s.tx[m] = s.tx[m].filter(x => !del.has(x)); for (const m in s.inc) s.inc[m] = s.inc[m].filter(x => !del.has(x)); s.firm.ops = s.firm.ops.filter(x => !del.has(x)); s.todo.mv = (s.todo.mv || []).filter(x => !del.has(x)); }
  return out;
}
function kontTidy() {
  if (!S?.settings?.start || ui.dlg || !Object.keys(S.kont || {}).length) return 0; const t = clone(S), n = kontJoin(t), D = kontDup(t); if (!n && !D.length) return 0;
  if (n) quiet(s => { kontJoin(s); }); if (!D.length) return 0; const w = D.filter(x => x.amt != null), z = sum(w, x => x.amt);
  edit(s => { kontDup(s); }, `Usunięte duble z dwóch źródeł banku: ${D.length}${z > .5 ? `, razem ${nf2.format(z)} zł` : ''}.`); return D.length;
}
// S.kont[konto] = { n, cur, per: [[od, do]], pts: { dzień: [saldo na koniec dnia] }, o: [{ id, d, a, n, t: własny przelew, x: numer z innego źródła }] }
function kontPut(s, leds) {
  s.kont ||= {}; const lim = M.add(today(), -24) + '-01'; for (const L of leds) {
    if (!L?.k || !Array.isArray(L.o) || !L.per || !s.kont[L.k] && !L.o.length) continue; const K = s.kont[L.k] ||= { n: L.n, per: [], pts: {}, o: [] }, e = L.e || L.o.some(o => ebId(o.id)) ? 1 : 0, pe = perOf(K, 1), pf = perOf(K, 0); K.n = L.n; if (L.cur) K.cur = L.cur;
    const by = new Map(); for (const o of K.o) { if (o.x) by.set(o.x, null); by.set(o.id, o); } for (const o of L.o) if (by.has(o.id)) { const q = by.get(o.id); if (q) q.d = o.d; } else if (o.d >= lim) K.o.push({ id: o.id, d: o.d, a: o.a, n: o.n, ...(o.t ? { t: 1 } : {}) }); K.o = K.o.filter(o => o.d >= lim).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
    for (const d in L.pts) if (d >= addD(lim, -1)) K.pts[d] = L.pts[d]; K.per = perM([...K.per, L.per]); K.pe = e ? perM([...pe, L.per]) : pe; K.pf = e ? pf : perM([...pf, L.per]); kontJoin(s, L.k);
  }
}
const KP1 = { w: 'Wydatki', z: 'Zwroty ze sklepów', o: 'Oddane przez bliskich', p: 'Przychody', f: 'Firma', r: 'Rozliczenia i gotówka', t: 'Między Twoimi kontami', n: 'Zakup i jego pełny zwrot', s: 'Pominięte przez Ciebie', c: 'Czeka na Twoją decyzję' };
let kzC = {}; function kontChk() {
  if (['tx', 'inc', 'todo', 'rules', 'kont', 'firm'].every(k => kzC[k] === S[k])) return kzC.v; const W = {}, put = (i, t, x) => { if (i && !W[i]) W[i] = [t, x]; }, G = {};
  for (const x of allTx()) { const g = G[gKey(x)] ||= { k: gKey(x), d: x.d, n: x.shop || '', a: 0, ids: new Set(), fx: 0 }; g.a = R.r2(g.a + gross(x)); if (x.fx) g.fx = 1; for (const i of [x.bid, ...(x.bx || [])]) if (i) { g.ids.add(i); put(i, 'w', g); } for (const q of x.zs?.b || []) put(q[0], 'z', g); for (const i of x.rb || []) put(i, 'o', g); }
  for (const m in S.inc) for (const x of S.inc[m]) put(x.bid, 'p', x); for (const o of S.firm.ops) put(o.id, 'f', o); for (const q of S.todo.mv || []) put(q.id, 'r', q); for (const o of late()) put(o.id, 'c', o);
  const sk = new Map(S.rules.filter(q => q.n[0] === '#').map(q => [q.n.slice(1), q.e ? 's' : '#'])), A = Object.entries(S.kont || {}), all = A.flatMap(([, K]) => K.o), known = new Set(all.flatMap(o => [o.id, o.x]));
  // wpisy zapisane pod numerem, którego nie ma w żadnej księdze: np. z pliku, gdy księga jest z połączenia z bankiem
  const LO = Object.values(G).filter(g => g.ids.size && ![...g.ids].some(i => known.has(i))).map(g => ({ t: 'w', d: g.d, a: -g.a, n: g.n })), LZ = allTx().flatMap(x => (x.zs?.b || []).filter(q => !known.has(q[0])).map(q => ({ t: 'z', d: x.d, a: q[1], n: x.shop || '', w: 120 })));
  for (const q of S.todo.got || []) LO.push({ t: 'o', d: q[0], a: q[1], n: '' }); for (const q of S.todo.mv || []) if (!known.has(q.id)) LO.push({ t: 'r', d: q.d, a: -q.a, n: '' }); for (const x of Object.values(S.inc).flat()) if (!known.has(x.bid)) LO.push({ t: 'p', d: x.d, a: x.amt, n: '' }); for (const o of S.firm.ops) if (!known.has(o.id)) LO.push({ t: 'f', d: o.d, a: o.t === 'inv' ? o.amt : -o.amt, n: '' }); LO.push(...LZ);
  // rachunek jeszcze bez płatności, zwrot wpisany kwotą i wpłata od bliskich zapisana pod innym numerem
  for (const g of Object.values(G)) if (!g.ids.size) LO.push({ t: 'w', d: g.d, a: -g.a, n: g.n }); for (const x of allTx()) { const z = x.zs, left = z?.r ? R.r2(z.r - sum(z.b || [], q => q[1])) : 0; if (left > .004) LO.push({ t: 'z', d: x.d, a: left, n: x.shop || '', w: 120 }); if (x.rb?.length === 1 && !known.has(x.rb[0]) && x.back) LO.push({ t: 'o', d: x.d, a: x.back, n: '', w: 120 }); }
  const DB = {}; for (const q of LO) (DB[R.r2(q.a)] ||= []).push(q);
  const pl = new Map(), rest = []; for (const o of all) { const w = W[o.id] || W[o.x]; if (w) pl.set(o, w[0]); else if (o.t) pl.set(o, 't'); else if (sk.get(o.id) === 's' || sk.get(o.x) === 's') pl.set(o, 's'); else rest.push(o); }
  for (const o of rest) { const L = (DB[R.r2(o.a)] || []).filter(q => !q.u && (q.w ? q.d <= o.d && dd(q.d, o.d) <= q.w && (!q.n || zNear({ shop: q.n }, o.n)) : Math.abs(Date.parse(q.d) - Date.parse(o.d)) <= 4 * 864e5 && (!q.n || zNear({ shop: q.n }, o.n) || Math.abs(o.a) >= 20 && o.a % 1))).sort((a, b) => Math.abs(Date.parse(a.d) - Date.parse(o.d)) - Math.abs(Date.parse(b.d) - Date.parse(o.d))); if (L[0]) { L[0].u = 1; pl.set(o, L[0].t); } }
  // wpis o tej samej kwocie, dniu i podobnej nazwie: pewnie ta sama operacja z innego pliku
  // zakup skreślony razem ze zwrotem i przelewy, które sam oznaczyłeś jako własne
  const no = rest.filter(o => !pl.has(o)), has = o => sk.has(o.id) || sk.has(o.x), inn = no.filter(o => o.a > 0); for (const o of no.filter(o => o.a < 0 && has(o))) { const q = inn.find(q => !pl.has(q) && has(q) && Math.abs(q.a + o.a) < .005 && q.d >= o.d && dd(o.d, q.d) <= 120 && zNear({ shop: o.n }, q.n)); if (q) { pl.set(o, 'n'); pl.set(q, 'n'); } else pl.set(o, 's'); }
  for (const o of inn) if (!pl.has(o) && has(o) && (o.a <= 5 || !shopIn(o.n || '') && !person(o.n || ''))) pl.set(o, 's');
  // doładowanie ZEN: przelew z banku i te same pieniądze, które chwilę wcześniej przyszły z Twojego innego konta
  const near1 = (a, b) => Math.abs(Date.parse(a.d) - Date.parse(b.d)) <= 864e5, top = all.filter(o => /^Doładowanie ZEN/.test(o.n)), tu = new Set(); for (const o of no) if (!pl.has(o) && /^(Przelew|Autopay|PayU|Przelewy24|Tpay)/i.test(o.n)) { const q = top.find(q => !tu.has(q) && Math.abs(q.a + o.a) < .005 && near1(q, o)); if (q) { tu.add(q); pl.set(o, 't'); } }
  for (const o of no) if (!pl.has(o) && (isMe(o.n) || Math.abs(o.a) <= .05)) pl.set(o, 't');
  // kilka wspólnych dni to za mało, żeby połączyć plik i konto z banku, ale dość, żeby nie pytać o tę samą operację drugi raz
  const own1 = new Map(A.flatMap(([, K]) => K.o.map(o => [o, K]))), tz = new Set(); for (const o of no) if (!pl.has(o)) { const q = all.find(q => !tz.has(q) && pl.has(q) && Math.abs(q.a - o.a) < .005 && ebId(q.id) !== ebId(o.id) && !q.x && own1.get(q) !== own1.get(o) && kontBank(own1.get(q)) === kontBank(own1.get(o)) && opGap(o, q) <= 3 && opSame(o, q)); if (q) { tz.add(q); pl.set(o, pl.get(q)); } }
  const byId = new Map(all.flatMap(o => [[o.id, o], [o.x, o]])), bad = Object.values(G).filter(g => g.ids.size && !g.fx && [...g.ids].every(i => byId.has(i))).map(g => ({ ...g, b: R.r2(-sum([...new Set([...g.ids].map(i => byId.get(i)))], o => o.a)) })).filter(g => Math.abs(g.a - g.b) > .02);
  const v = {}; for (const [k, K] of A) {
    // okres między pasującymi saldami jest pełny, nawet gdy bank oddał więcej, niż prosiłem
    const { df, P, ok } = kontPts(K), PER = perM([...K.per, ...ok.map(([a, b]) => [addD(a, 1), b])]), inP = d => perIn(PER, d);
    for (const p of PER) for (let m = p[0].slice(0, 7); m <= p[1].slice(0, 7); m = M.add(m, 1)) { const z = (v[m] ||= {}); z[k] ||= { k, n: K.n, cur: K.cur, by: {}, no: [], in: 0, out: 0, c: 0, sal: null, diff: 0, part: '' }; const a = m + '-01', e = addD(M.add(m, 1) + '-01', -1); if (!inP(a)) z[k].part = 'od ' + dg(p[0]); if (m < today() && !inP(e)) z[k].part = 'do ' + dg(p[1]); }
    for (const o of K.o) { const q = (v[o.d.slice(0, 7)] ||= {})[k] ||= { k, n: K.n, cur: K.cur, by: {}, no: [], in: 0, out: 0, c: 0, sal: null, diff: 0, part: 'tylko z części miesiąca' }; q.c++; if (o.a > 0) q.in = R.r2(q.in + o.a); else q.out = R.r2(q.out - o.a); const t = pl.get(o); if (t) q.by[t] = R.r2((q.by[t] || 0) + o.a); else q.no.push({ ...o, k }); }
    for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], x = df(a, b); if (Math.abs(x) >= .005 && !K.per.some(p => addD(a, 1) >= p[0] && b <= p[1])) continue; for (let m = addD(a, 1).slice(0, 7); m <= b.slice(0, 7); m = M.add(m, 1)) { const q = v[m]?.[k]; if (!q) continue; if (Math.abs(x) < .005) q.sal ??= 1; else { q.sal = 0; q.diff = R.r2(q.diff + x); } } }
    for (const m in v) { const q = v[m][k]; if (q?.sal === 1 && K.o.some(o => o.d.startsWith(m) && !ok.some(([a, b]) => o.d > a && o.d <= b))) q.sal = null; }
  }
  return (kzC = { tx: S.tx, inc: S.inc, todo: S.todo, rules: S.rules, kont: S.kont, firm: S.firm, v: { m: v, bad, n: all.length } }).v;
}
const kontTwin = o => { const nr = d => Math.abs(Date.parse(d) - Date.parse(o.d)) <= 4 * 864e5, a = Math.abs(o.a), same = v => Math.abs(v - a) < .005; if (o.a < 0) { const G = {}; for (const x of allTx()) { const g = G[gKey(x)] ||= { shop: x.shop || x.note || '', d: x.d, a: 0 }; g.a = R.r2(g.a + gross(x)); } return Object.values(G).find(g => nr(g.d) && same(g.a) && zNear({ shop: g.shop }, o.n || '')) || null; }
  const q = (S.todo.mv || []).find(q => q.a < 0 && nr(q.d) && same(-q.a)); if (q) return { shop: q.w, d: q.d }; for (const x of allTx()) { if ((x.zs?.b || []).some(z => same(z[1])) && x.d <= o.d && dd(x.d, o.d) <= 120 && zNear({ shop: x.shop || '' }, o.n || '')) return { shop: 'zwrot, ' + x.shop, d: x.d }; if (x.rb?.length && nr(x.d) && same(x.back || 0)) return { shop: `${x.shop}, oddane przez: ${x.who || 'znajomych'}`, d: x.d }; } const p = Object.values(S.inc).flat().find(x => nr(x.d) && same(x.amt)); return p ? { shop: p.nm, d: p.d } : null; };
const kontNm = n => n.replace(/, (\P{Ll}+)$/u, (m, t) => ', ' + t.toLowerCase());
const kontSt = z => { const L0 = Object.values(z), L1 = L0.filter(q => q.c || q.sal === 0), L = L1.length ? L1 : L0, no = sum(L, q => q.no.length), df = L.filter(q => q.sal === 0); return df.length ? ['bad', `saldo różni się o ${nf2.format(Math.abs(sum(df, q => q.diff)))} zł`] : no ? ['warn', `${no} ${plur(no, 'operacja', 'operacje', 'operacji')} bez miejsca`] : L.every(q => q.sal === 1 && !q.part) ? ['ok', 'zgadza się co do grosza'] : ['ok', 'każda operacja ma miejsce']; };
const kontNo = () => sum(Object.values(kontChk().m), z => sum(Object.values(z), q => q.no.length + (q.sal === 0 ? 1 : 0)));
const kontLine = () => { if (!Object.keys(S.kont || {}).length) return ''; const n = kontNo() + kontChk().bad.length; return n ? `<div class="ib"><span><b>Zgodność z bankiem: ${n} do sprawdzenia</b><small>operacje bez miejsca albo inna kwota</small></span>${act('dlg', 'Pokaż', { 'data-v': 'kont' })}</div>` : ''; };
function kontPanel() {
  const V = Object.keys(S.kont || {}).length ? kontChk() : null, ms = V ? Object.keys(V.m).sort().reverse() : [], all = ui.kontA ? ms : ms.slice(0, 6);
  return `<section class="panel" id="zgodnosc"><h2>Zgodność z bankiem</h2>${V ? `<p>${kontNo() + V.bad.length ? 'Coś jeszcze trzeba wyjaśnić.' : 'Każda operacja z banku ma swoje miejsce.'} <span class="mut">Sprawdzone operacje: ${n0(V.n)}.</span></p><div class="list">${all.map(m => { const [c, t] = kontSt(V.m[m]); return `<button type="button" class="li kz" data-a="kontm" data-v="${m}"><span>${cap(mn(m))}<small class="${c === 'ok' ? 'mut' : c}">${t}</small></span><span class="mut">${c === 'ok' ? '✓' : '!'}</span></button>`; }).join('')}</div>${ms.length > 6 ? act('konta', ui.kontA ? 'Pokaż mniej' : `Pokaż wszystkie: ${ms.length}`, {}, 'gh') : ''}${V.bad.length ? `<p><b>Inna kwota niż w banku: ${V.bad.length}</b></p>${act('dlg', 'Pokaż', { 'data-v': 'kont' })}` : ''}<div>${act('dlg', 'Konta z banku', { 'data-v': 'konty' }, 'gh')}</div>` : '<p class="mut">Po następnym pobraniu z banku albo wczytaniu wyciągu sprawdzę, czy salda się zgadzają i czy żadna operacja nie zginęła.</p>'}</section>`;
}
// plik zapisany przez tę aplikację: wydatki albo plan
const ownCsv = t => { const h = Insights.fold(t.replace(/^\ufeff/, '').split(/\r?\n/, 1)[0].replace(/[";,\t]+/g, ' ')); return /^data pozycja kwota sklep\b/.test(h) || /^miesiac\b.*\bfaktyczne saldo\b/.test(h); };
async function bkRead(files, api, old) {
  const B = { files: [], ops: [], fx: 0, open: null, busy: true }, seen = new Set(S.rules.filter(q => q.n[0] === '#').map(q => q.n.slice(1)));
  for (const m in S.tx) for (const x of S.tx[m]) { if (x.bid) seen.add(x.bid); (x.rb || []).forEach(i => seen.add(i)); (x.bx || []).forEach(i => seen.add(i)); (x.zs?.b || []).forEach(q => seen.add(q[0])); }
  for (const m in S.inc) for (const x of S.inc[m]) seen.add(x.bid);
  S.firm.ops.forEach(x => seen.add(x.id)); (S.todo.mv || []).forEach(x => seen.add(x.id)); kontAl(seen);
  const all = []; for (const f of files) if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) { try { const z = await Bank.unzip(await f.arrayBuffer()); if (!z.length) throw 0; all.push(...z); } catch (e) { B.files.push({ n: f.name, bad: true }); } } else all.push(f);
  const leds = []; if (api) B.api = 1; if (old) { B.late = 1; B.ops = structuredClone(old); } const wait = new Set(old ? [] : late().map(o => o.id));
  for (const f of [...all, ...(api || [])]) {
    let q = null, own = false; try { if (f.tx) q = Bank.api(f); else { const t = Bank.decode(await f.arrayBuffer()); own = ownCsv(t); q = own ? null : Bank.read(t); } } catch (e) { /* zły plik */ } if (q?.led) leds.push(q.led);
    if (q && f.tx && !q.ops.length) { B.files.push({ n: q.name, c: 0, per: q.per, kn: f.kn }); continue; }
    if (!q || !q.ops.length) { B.files.push({ n: f.name, bad: true, own }); continue; }
    if (f.tx) { const KN = new Set(f.tx.filter(t => t.kn).map(t => t.id)); if (KN.size) q.ops = q.ops.filter(o => !KN.has(o.id)); }
    B.files.push({ n: q.name, c: q.ops.length, per: q.per, kn: f.kn }); B.fx += q.fx;
    for (const o of q.ops) if (!B.ops.some(z => z.id === o.id)) { if (isCur(o.cur) && !seen.has(o.id) && o.kind !== 'own') try { const r = await fxRate(o.cur, o.d); o.fx = { c: o.cur, a: o.amt, r }; o.amt = R.r2(o.amt * r); } catch (e) { B.fx++; continue; } B.ops.push(o); }
  }
  // salda i operacje konta zapisuję dopiero razem z wyciągiem, więc zamknięcie okna niczego nie zmienia
  const nk = { tx: {}, kont: clone(S.kont || {}) }; if (leds.length) kontPut(nk, leds); B.led = JSON.stringify(nk.kont) === JSON.stringify(S.kont || {}) ? [] : leds;
  kontAl(seen, nk.kont);
  for (const i of lostIn(B.ops)) seen.delete(i);
  // wpis z paragonu albo ręczny z tą samą kwotą to ta sama płatność
  const G = {}; for (const m in S.tx) for (const x of S.tx[m]) if (!x.bid) (G[x.rid || x.id] ||= []).push(x);
  const inB = new Set(B.ops.map(o => o.id)), W1 = Object.values(S.tx).flat().filter(x => x.bid && !inB.has(x.bid) && !(x.bx || []).some(i => inB.has(i))).map(x => ({ id: x.id, rid: x.rid, k: gKey(x), d: x.d, a: x.rid ? R.r2(sum(zParts(S, x.rid), gross)) : gross(x), shop: x.shop || '' })).filter((x, i, L) => L.findIndex(z => z.k === x.k) === i);
  for (const o of B.ops) if (o.kind === 'in' && !seen.has(o.id) && Object.values(S.inc).flat().some(x => x.d === o.d && Math.abs(x.amt - o.amt) < .005 && x.bid && !inB.has(x.bid)) || o.kind === 'firm' && !seen.has(o.id) && S.firm.ops.some(x => x.d === o.d && x.t === o.t && Math.abs(x.amt - o.amt) < .005 && !inB.has(x.id))) o.st = 'maybe';
  const ids = new Set(rcCats().map(c => c.id)), rule = k => S.rules.find(q => q.n === k), un = new Set();
  const MW = (S.todo.mv || []).filter(x => !inB.has(x.id)).map(x => ({ ...x }));
  const PG = nearPairs(B.ops.filter(o => (o.kind === 'out' || o.kind === 'ask') && !seen.has(o.id) && !wait.has(o.id)), Object.keys(G).filter(k => G[k][0].shop), (o, k) => { const L = G[k]; return Math.abs(sum(L, gross) - o.amt) < .005 && Bank.fold(L[0].shop) === Bank.fold(o.nm) ? lagFit(L[0], o.d) : null; }), tookG = new Set(PG.values());
  for (const o of B.ops) {
    if (seen.has(o.id)) { o.st = 'dup'; continue; } if (wait.has(o.id)) { o.st = 'wait'; continue; }
    if (o.kind !== 'own' && o.kind !== 'firm') { const w = MW.find(x => !x.used && x.d === o.d && Math.abs(Math.abs(x.a) - o.amt) < .005 && x.a > 0 === (o.kind === 'out' || o.kind === 'ask') && (x.t === 'cash') === isAtm(o.nm)); if (w) { w.used = 1; o.st = 'maybe'; o.c = w.t; continue; } }
    if (o.kind !== 'out' && o.kind !== 'ask') continue; const dv = mvSug(o);
    // ta sama operacja zapisana z innego pliku (CSV i MT940 mają różne numery)
    const tw = W1.find(x => !x.used && (x.d === o.d || x.rid && sureAmt(o.amt) && dd(x.d, o.d) <= 3) && Math.abs(x.a - o.amt) < .005 && zNear(x, o.nm)); if (tw) { tw.used = 1; o.st = 'maybe'; o.ref = [tw.id]; }
    const k = !tw && dv !== 'cash' && (PG.get(o) || Object.keys(G).find(k => { if (tookG.has(k)) return false; const L = G[k], f = L[0].fx?.e && fxG(L); if (f && fxHit(f, sum(L, gross), o) && o.d >= addD(L[0].d, -3) && dd(L[0].d, o.d) <= 21 && (o.fx || zNear({ shop: L[0].shop || L[0].note || '' }, o.nm))) return true; return Math.abs(sum(L, x => gross(x)) - o.amt) < .005 && (lagFit(L[0], o.d) != null && (!L[0].shop || Bank.fold(L[0].shop) === Bank.fold(o.nm)) || !L[0].shop && !L[0].rid && o.amt >= 20 && o.amt % 1 && dd(L[0].d, o.d) <= 21 || L[0].gm && o.d >= addD(L[0].d, -3) && dd(L[0].d, o.d) <= 21 && payFits(L[0].shop, o.nm, o.amt)); }));
    if (k) { o.st = 'have'; o.ref = G[k].map(x => x.id); if (G[k][0].fx?.e) o.fix = k; delete G[k]; continue; }
    if (dv) { o.c = o.mv = dv; continue; }
    if (o.kind === 'ask') { const q = !kontGen(o.nm) && rule(o.key), p = plc(o.nm)?.k; o.c = q && q.c && q.c !== '-' && ids.has(q.c) ? q.c : BILLK.has(p) && (kCat(p) || (c => ids.has(c) && c !== webOther() ? c : '')(bkSug(o.nm, o))) || ''; continue; }
    const w = ownOf(o.nm, '', o.amt)?.c, q = !w && rule(o.key) || !w && S.rules.find(r => r.n[0] === '@' && r.n.length > 6 && o.key.startsWith(r.n)); if (q && (q.c === '-' || q.c === '' && !(plc(o.nm) && softNo(q.c, o.key)) || ids.has(q.c))) o.c = q.c === '-' ? 'skip' : q.c || 'poza'; else if (o.food) o.c = rcDef(); else { o.c = bkSug(o.nm, o) || 'poza'; if (o.c === 'poza' && (o.card || !/^\p{Lu}\p{Ll}+([ -]\p{Lu}\p{Ll}+){1,3}$/u.test(o.nm))) un.add(o.nm); }
  }
  // własne przelewy i pieniądze od znajomych to nie przychód
  for (const o of B.ops) if (!o.st && (o.kind === 'in' || o.kind === 'ask' || o.kind === 'out') && isMe(o.nm)) { o.kind = 'own'; } else if (o.kind === 'in' && !o.st && incSug(o.nm) === 'no') { if (shopIn(o.nm)) { o.kind = 'friend'; o.ret = true; o.nm = inName(o.nm); } else if (person(o.nm)) o.kind = 'friend'; else o.inc = 'no'; }
  // zamówienie z internetu bywa pobrane z karty w kilku częściach
  for (const k in G) { const L = G[k], a = R.r2(sum(L, gross)); if (!L[0].gm) continue; const P = B.ops.filter(o => (o.kind === 'out' || o.kind === 'ask') && !o.st && o.amt < a && o.d >= addD(L[0].d, -3) && dd(L[0].d, o.d) <= 30 && zNear({ shop: L[0].shop || '' }, o.nm)), c = zSum(P, a, o => o.amt); if (c) { c.forEach(o => { o.st = 'have'; o.ref = L.map(x => x.id); }); delete G[k]; } }
  // przelew ze sklepu, na który czekasz, to zwrot, a nie przychód
  for (const o of B.ops) if (o.kind === 'in' && !o.st && !/urzad|skarb|podatk|^zus/.test(Bank.fold(o.nm + ' ' + o.note)) && (/zwrot|refund/.test(Bank.fold(o.note + ' ' + o.nm)) && zBuys(o.d, o.amt).some(g => zNear(g, o.nm)) || zGuess(o.d, o.amt, o.nm)?.z)) { o.kind = 'friend'; o.ret = true; }
  // doładowanie ZEN widać też w drugim banku jako „przelew na telefon”: to Twoje pieniądze, a nie rozliczenie z kimś
  const tops = B.ops.filter(o => o.top && !seen.has(o.id)), tu = new Set(), near = (o, q) => !tu.has(o.id) && dd(o.d, q.d) <= 3; B.own = [];
  if (tops.length) for (const [w, q] of [...(S.todo.mv || []).filter(q => q.a > 0 && q.t === 'p2p').map(q => [0, q]), ...B.ops.filter(o => !o.st && o.kind === 'ask' && o.mv === 'p2p').map(o => [1, { id: o.id, d: o.d, a: o.amt, w: o.nm, nt: o.note, o }])]) {
    if (!/^Przelew na telefon/.test(q.w) || q.nt && !/^(przelew|transakcja)? ?p2p(-wychodz\S*)?$/i.test(q.nt.trim())) continue; const L = tops.filter(o => near(o, q)), one = L.find(o => Math.abs(o.amt - q.a) < .005); let hit = one && [one];
    if (!hit && q.a >= 50) for (let i = 0; i < L.length && !hit; i++) for (let j = i + 1; j < L.length; j++) if (Math.abs(L[i].amt + L[j].amt - q.a) < .005) { hit = [L[i], L[j]]; break; }
    if (!hit) continue; hit.forEach(o => tu.add(o.id)); if (w) { q.o.kind = 'own'; delete q.o.c; delete q.o.mv; } else B.own.push(q.id);
  }
  // to samo przez operatora płatności
  { const F = zenTops(nk.kont); for (const o of B.ops) if (!o.st && o.kind === 'ask' && topHit(F, o)) { o.kind = 'own'; delete o.c; delete o.mv; } }
  for (const o of B.ops) if (o.ret && !o.st && o.amt >= 10 && allTx().some(x => (x.zs?.b || []).some(q => Math.abs(q[1] - o.amt) < .005 && !inB.has(q[0])) && x.d <= o.d && dd(x.d, o.d) <= 120 && zNear({ shop: x.shop || '' }, o.nm))) o.st = 'maybe';
  // wpłata rozliczona z pliku z poprawkami: bank poda ją pod innym numerem
  const got = (S.todo.got || []).map(q => [...q]); if (got.length) for (const o of B.ops) if (o.kind === 'friend' && !o.st) { const i = got.findIndex(q => q[1] === o.amt && Math.abs(Date.parse(q[0]) - Date.parse(o.d)) <= 864e5); if (i >= 0) { got.splice(i, 1); o.st = 'maybe'; } }
  const ow = owing(); for (const o of B.ops) if (o.kind === 'friend' && !o.ret && !o.st && !o.tgt && !ow.some(q => q.x.d <= o.d && (!q.x.who || Bank.fold(o.nm).includes(Bank.fold(q.x.who).split(' ')[0])))) o.tgt = 'p2p';
  for (const o of B.ops) if (o.ret && !o.st) { const g = zGuess(o.d, o.amt, o.nm); if (g && (g.z || g.xid || Math.abs(g.sum - g.zw - o.amt) < .005 && zNear(g, o.nm))) o.tgt = 's:' + g.x.id; }
  // zwrot całego zakupu kasuje oba wpisy, a częściowy pomniejsza ostatni zakup w tym sklepie
  const buys = B.ops.filter(o => o.kind === 'out' && !o.st).sort((a, b) => a.d < b.d ? 1 : -1), left = {}, rets = B.ops.filter(o => o.ret && !o.st && !o.tgt), fits = (o, q) => q.key === o.key && !q.st && q.d <= o.d && dd(q.d, o.d) <= 60;
  for (const o of rets) { const q = buys.find(q => (fits(o, q) || o.bank === 'ZEN' && q.key === o.key && !q.st && q.d <= o.d && dd(q.d, o.d) <= 120) && Math.abs(q.amt - o.amt) < .005); if (q) q.st = o.st = 'cancel'; }
  for (const o of rets) if (!o.st) { const q = buys.find(q => fits(o, q) && dd(q.d, o.d) <= 30 && (left[q.id] ?? q.amt) >= o.amt); if (q) { left[q.id] = (left[q.id] ?? q.amt) - o.amt; o.tgt = 'b:' + q.id; } }
  ui.bk = B; if (api && B.ops.every(o => o.st === 'dup' || o.st === 'wait' || o.kind === 'own')) return A.bksave({}); open({ t: 'bk' });
  // do AI idą tylko nazwy sklepów i firm, bez kwot i numerów; imię i nazwisko z przelewu zostaje na urządzeniu
  if (ai && un.size) { const L = [...un]; try { const a = await ai.json(aiNote() + Bank.ask(rcCats(), L), { modelTier: 'quick' }); if (Array.isArray(a)) for (const o of B.ops) { const i = L.indexOf(o.nm); if (i >= 0 && o.c === 'poza' && !o.hand && ids.has(a[i])) o.c = a[i]; } } catch (e) { /* zostaje poza planem */ } }
  B.busy = false; if (ui.bk === B) render();
}
// kategoria z kodu rodzaju sklepu, jeśli masz pasującą w budżecie
const SHOPCAT = [[o => /suplement|ostrovit|\bsfd\b|\bkfd\b|goodwhey/i.test(o.nm), /suplement/i], [o => /^(e\.on|pstryk|tauron|pge|enea|energa)/i.test(o.nm) || o.mcc === '4900', /prąd|energ/i], [o => /^(4814|4899)$/.test(o.mcc), /telefon/i], [o => /^(54\d\d|581[1-4])$/.test(o.mcc), /jedzen|spoż/i], [o => /^(41[1-3]\d)$/.test(o.mcc), /transport|przejazd|dojazd|taxi/i], [o => /^(5122|5912)$/.test(o.mcc), /lek|aptek|zdrow/i], [o => o.mcc === '7230', /fryzj|barber|uroda/i], [o => /^56\d\d$/.test(o.mcc), /ubran|odzież/i]];
const shopCat = o => { for (const [f, re] of SHOPCAT) if (f(o)) { const c = rcCats().find(c => re.test(c.name)); if (c) return c.id; } return ''; };
// bary, restauracje i dowozy; piekarnia, Żabka i sklep to zakupy do domu
const EATW = /mcdonald|\bkfc\b|kebab|\bkeb\b|kawiarn|\bcafe|coffe|cookie|\bbar\b|restaur|pizz|sushi|ramen|lodolandi|\blody|subway|starbucks|bubble|burger|bistro|foodsi|mexican|\bkurna chata|\bjeffs\b|\bmian\b|casa di|food ?truck|\bkrove\b|of asia|trattori|osteria|karczma|tawerna|gospoda|\bgrill|steak|asian cuis|samurai|street food/, isEat = n => !!n && !Bank.food(Bank.shop(n)) && (plc(n)?.k === 'gastro' || /\blodow\b|good lood|lodoland|bubble|pijalni\w* czek|pasibu|happa to/.test(Insights.fold(n)) || !plc(n) && EATW.test(Insights.fold(shn(n) || n))), eatC = () => rcCats().find(c => /restaur|na miescie|jedzenie poza|gastro/.test(Insights.fold(c.name)))?.id || '';
const eatAvg = () => { const ms = Object.keys(S.tx).filter(m => m < today() && txs(m).length).sort().slice(-6), W = rcDef(), L = ms.flatMap(m => txs(m).filter(x => x.cat === W)), n = ms.length || 1, E = L.filter(x => isEat(x.shop)), up = v => Math.round(v / n / 10) * 10, G = {}; for (const x of E) { const k = shn(x.shop); G[k] = (G[k] || 0) + x.amt; } const e = up(sum(E, x => x.amt)); return { n: ms.length, e, h: up(sum(L, x => x.amt)) - e, top: Object.entries(G).sort((a, b) => b[1] - a[1]).slice(0, 5) }; };
const FOODW = /piekarni|cukierni|mcdonald|\bkfc\b|kebab|stokrotk|eurospar|\bspar\b|lewiatan|spolem|delikates|kawiarn|\bcafe|coffe|cookie|\bbar\b|restaur|pizz|sushi|ramen|wedzarni|lodolandi|lody|subway|starbucks|wypieki|croiss|bubble|burger|bistro|foodsi|lite e commerce|mexican|\bkurna chata|\bjeffs\b|\bmian\b|casa di|food ?truck|\bkrove\b|of asia|trattori|osteria|karczma|tawerna|gospoda|\bgrill|steak|\bputka\b|asian cuis|\bkeb\b|\bcrois|\bpieka|galeria sma|soplicowo|mleczarni|warzyw|spozywcz|\bpiek\b/, RIDEW = /\bbolt\b|\buber\b|\bdott\b|\bztm\b|\bmpk\b|\bmpsa\b|jakdojade|koleje|intercity|\bpkp\b|freenow|\blime\b/;
const RESTW = /kwiac|legia|graw|\btedi\b|fundac|ratujem|zaklady bu|lapki|kiosk|oplaty bankowe|fryzjer|barber/;
const CITYW = /\b(ztm|mpk|mpsa|kmkm|jakdojade|mobilet|skycash)\b/;
const PASSW = /\bm st( warsz\w*)?$|karta miejska|\b(ztm|mpsa|mpk)\b/, passC = (n, a) => a >= 90 && PASSW.test(Insights.fold(n || '')) && rcCats().find(c => /karta miejska|bilet (okres|miesi|kwart)/.test(Insights.fold(c.name)))?.id || '';
const bkSug = (n, o = {}) => { const f = Insights.fold(n), p = plc(n)?.k || (isEat(n) ? 'gastro' : undefined), k = MSHOP.find(z => z[1].test(f))?.[0] || (KI[p] || KSERV[p]) && p, by = re => rcCats().find(c => re.test(Insights.fold(c.name)))?.id; return ownOf(n, '', o.amt)?.c || passC(n, o.amt) || o.amt >= KARN && clubSt(CLUBS.find(c => c[1].test(f))?.[0] || '\0')?.id || shopCat({ nm: n, ...o }) || ({ sklep: rcDef, gastro: () => by(/restaur|na miescie|jedzenie poza|gastro/) || rcDef(), transport: () => by(/transport|przejazd|dojazd|taxi/) || (CITYW.test(f) ? by(/karta miejska|komunikac/) : '') || (c => c === 'poza' ? '' : c)(webOther()), paliwo: () => by(/paliw|samoch|\bauto\b/), telefon: () => by(/telefon/), 'prąd': () => by(/prad|energ/) }[p]?.()) || k && (c => c && c !== 'poza' ? c : '')(kindCat(k)) || (Bank.food(n) || FOODW.test(f) ? rcDef() : RIDEW.test(f) ? rcCats().find(c => (CITYW.test(f) ? /transport|przejazd|dojazd|karta miejska|komunikac/i : /transport|przejazd|dojazd/i).test(c.name))?.id : RESTW.test(f) ? (c => c === 'poza' ? '' : c)(kindCat('dom i ogród')) : '') || ''; };
// właściciel konta po imieniu i nazwisku z logowania albo wskazany przy sprawdzaniu; po nazwisku bank dopisuje adres
const isMe = n => { const m = Bank.fold(S.settings.me || FIN?.me?.() || '').split(' ').filter(Boolean), w = Bank.fold(n).split(' ').slice(0, 3); return m.length > 1 && w.includes(m[0]) && w.includes(m.at(-1)); };
const person = n => { const w = Bank.fold(n).split(' ').filter(Boolean); return !/[.\d]|sp[oó][lł]k|s\.a|fundac|sklep|\burz/i.test(n) && w.length > 1 && w.length < 4 && (NAMES.has(w[0]) || NAMES.has(w.at(-1))); };
const BACKW = /adyen|payu|paypro|\bterg\b|media expert|booksy|taniaksiazka|foodsi|\bolx\b|\bbolt\b|allegro|amazon|zalando|empik|peek cloppenburg|inpost|zwrot|wplata zawieszona|kor zakupu|platnosc w internecie/;
const incSug = n => isMe(n) || /\bsfio\b|^gotowe strategie/i.test(n) ? 'own' : /promoc|premi|nagrod|zwrot oplaty/.test(Bank.fold(n)) ? '' : person(n) || BACKW.test(Bank.fold(n)) ? 'no' : '';
// wpisy bez produktów, których nazwa zawiera dane słowo
const shHits = w => { const f = Insights.fold(w || '').trim(); return f.length < 2 ? [] : allTx().filter(x => x.shop && !x.rid && !x.it?.length && Insights.fold(Bank.shop(x.shop)).includes(f)); };
function setCat(s, x, c) { const m = x.d.slice(0, 7), k = c === 'poza' ? '' : c; x.u = 1; if (x.cat === k) return false; if (x.chk?.startsWith('pay:')) delete x.chk; x.cat = k; const i = k && item(k); if (i && !daily(i) && !s.tx[m].some(q => q.chk === 'pay:' + k)) x.chk = 'pay:' + k; return true; }
const putOwn = (s, t, c, min) => { const f = Insights.fold(t).trim(); s.settings.own = (s.settings.own || []).filter(r => !(ownN(r) === f && !r.k && (min ? +r.min > 0 : !(+r.min > 0)))); if (c) s.settings.own.push({ id: uid(), t: t.trim(), k: '', c, ...(min ? { min } : {}) }); };
// apteki i lekarze leżący w „Inne” albo poza planem
const HEAL = 'zdrowie i suplementy', OZRE = /ozempic|wegovy|mounjaro|saxenda/i, OZE = () => rcCats().find(c => OZRE.test(c.name)) || (penSup() && supStr() ? rcCats().find(c => c.id === supStr().id) : undefined);
const zdHits = () => { const W = webOther(); return allTx().filter(x => (!x.cat || x.cat === W) && !x.pr && (x.it?.length ? x.it.some(l => (isWeb(x) || isMail(x) ? l.k : lKind(l)) === HEAL) : mshopK(Bank.shop(x.shop || '')) === HEAL)); };
const ozMin = () => { if (penSup()?.price > 100) return String(Math.round(penSup().price * .75 / 50) * 50); const o = OZE(), p = o ? Math.max(...[today(), M.add(today(), 1), M.add(today(), 2)].map(m => planRow(m).v[o.id] || 0)) : 0; return String(p > 100 ? Math.round(p * .75 / 50) * 50 : 300); };
const healA = x => { if (!x.it?.length) return x.amt; const T = sum(x.it, l => l.a); return T > 0 ? sum(x.it.filter(l => (isWeb(x) || isMail(x) ? l.k : lKind(l)) === HEAL), l => l.a) * x.amt / T : 0; };
let zdC = {}; const zdNote = () => { if (zdC.t !== S.tx || zdC.s !== S.streams) zdC = { t: S.tx, s: S.streams, n: webOther() === 'poza' || kCat(HEAL) || rcCats().some(c => /zdrow|\blek|aptek/.test(Insights.fold(c.name))) ? [] : zdHits() }; const L = zdC.n; return L.length > 2 ? `<div class="note"><span><b>Apteki i lekarze: ${L.length} ${plur(L.length, 'wpis', 'wpisy', 'wpisów')} bez własnej kategorii.</b>${OZE() ? `<small class="mut" style="display:block">Przy okazji ustawisz, od jakiej kwoty to ${esc(OZE().name)}.</small>` : ''}</span>${act('zdro', 'Zrób Zdrowie')}</div>` : ''; };
// ---------- szybkie sprawdzanie: zapisane operacje z banku ułożone po sklepach ----------
let skC = {}; function skG() {
  if (skC.t === S.tx && skC.i === S.inc && skC.r === S.settings && skC.s === S.streams) return skC.v; const T = {}, I = {}, used = new Set(), bank = [];
  for (const m in S.tx) for (const x of S.tx[m]) if (x.bid && !x.rid && !x.it?.length && x.shop) { bank.push(x); if (x.u) continue; const nm = Bank.shop(x.shop), own = isMe(x.shop) || /\bsfio\b|^gotowe strategie/i.test(x.shop) ? 'own' : isAtm(x.shop) ? 'cash' : '', bad = nm !== x.shop || nm === Bank.NONAME; if (x.cat && !bad && !own) continue; const k = '@' + R.norm(nm), g = T[k] ||= { k, n: nm, L: [], own }; g.L.push(x); }
  for (const g of Object.values(T)) { const c = {}; g.L.forEach(x => { if (x.cat) c[x.cat] = (c[x.cat] || 0) + 1; }); g.s = g.own || (whoP(g.n) || /^Przelew na telefon/.test(g.n) ? 'p2p' : '') || bkSug(g.n) || Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; g.a = sum(g.L, x => x.amt); g.L.sort((a, b) => a.d < b.d ? 1 : -1); }
  for (const m in S.inc) for (const x of S.inc[m]) if (x.bid && !x.u) {
    const me = isMe(x.nm), nm = me ? 'Twoje przelewy' : /^https:?$/i.test(x.nm) ? 'Sklep internetowy' : Bank.shop(x.nm).replace(/(?<=\S{3,}.*)(,| sp[óo][łl]ka| sp\. ?z| s\.a| n\.v| ul\.).*$/i, '').trim(), pr = person(nm), z = me || incSug(x.nm) === 'own' || x.amt < 5 ? null : bank.filter(t => !used.has(t.id) && !t.zs && !t.full && Math.abs(gross(t) - x.amt) < .005 && t.d <= x.d && dd(t.d, x.d) <= 90 && (!pr && Bank.shop(t.shop) === Bank.NONAME || zNear(t, nm))).sort((a, b) => a.d < b.d ? 1 : -1)[0], s = z ? 'zw' : incSug(x.nm) || (/^Sklep internetowy$/.test(nm) ? 'no' : /promoc|premi|nagrod|zwrot op/i.test(x.nm) ? '' : incSug(nm)); if (z) used.add(z.id);
    const k = me ? 'me' : Bank.fold(nm).split(' ').slice(0, 2).sort().join(' ') + (z ? '|z' : ''), g = I[k] ||= { k: 'i:' + k, n: nm, L: [], s: s || 'in', inc: 1 }; g.L.push({ ...x, z: z && { id: z.id, l: `${Bank.shop(z.shop)}, ${dg(z.d)}` } });
  }
  for (const g of Object.values(I)) { g.a = sum(g.L, x => x.amt); g.L.sort((a, b) => a.d < b.d ? 1 : -1); }
  const by = (a, b) => b.a - a.a, X = Object.values(T).sort(by), Y = Object.values(I).sort(by);
  skC = { t: S.tx, i: S.inc, r: S.settings, s: S.streams, v: { no: X.filter(g => !g.s), ok: X.filter(g => g.s), back: Y.filter(g => g.s !== 'in'), inc: Y.filter(g => g.s === 'in') } }; return skC.v;
}
// bank ucina nazwę w opisie, ale zapamiętana zasada ma ją dłuższą: „PeP*MISTRZ” to „pep mistrz piekarz”
function longShop(raw) {
  const w = 'wykonana w ', k = '@' + R.norm(raw || ''), i = k.indexOf(w); if (i < 0 || k.length - i - w.length < 4) return ''; const c = n => n.slice(n.indexOf(w) + w.length).replace(/^(pep|sumup) /, '').replace(/ (warsz\w*|warsaw|pl|pl b\w*.*|blik.*)$/, '').replace(/ (warsz\w*|warsaw|pl)( .*)?$/, '').trim();
  const L = [...new Set(S.rules.filter(r => r.n.startsWith(k) && r.n.length > k.length).map(r => c(r.n)))].map(n => [n, Slownik.place(n)]); return L.length && L.every(q => q[1] && q[1].k === L[0][1].k) ? L[0][1].n || L[0][0].replace(/(^| )(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : '';
}
// „poza planem” zapisane przy wczytaniu wyciągu to brak rozpoznania, a nie Twoja decyzja; decyzja zostawia ślad na wpisie
const softNo = (c, key) => c === '' && !allTx().some(x => x.u && !x.cat && x.shop && '@' + R.norm(Bank.shop(x.shop)) === key);
// Alior Business pobrany starszą wersją: ruchy na rachunku VAT zapisały się jako przychód, a ZUS dwa razy
function bizFix() {
  if (!S?.settings?.start || ui.dlg) return 0; const eb = q => /^eb/.test(q || ''), MIR = /^(Ident\. ?:|Kwota VAT:|ZUS DRA\b)/i, OBC = /^\W*OBCI\S*ENIE; ?/i, ZS = /\bZUS sk[łl]adk/i, far = o => o.per ? M.diff(o.per, o.d.slice(0, 7)) : 0, zp = S.firm.ops.filter(o => o.t === 'zus' && eb(o.id) && far(o) > 3), K = o => [o.t, o.d, o.amt].join('|'), seen = new Set(), dup = new Set();
  for (const o of S.firm.ops) if (eb(o.id) && o.t !== 'inv') { if (seen.has(K(o))) dup.add(o.id); else seen.add(K(o)); }
  const inc = Object.values(S.inc).flat().filter(x => eb(x.bid) && MIR.test(x.nm)), inv = S.firm.ops.filter(o => o.t === 'inv' && /^Kwota VAT:/i.test(o.no || '')), tx = allTx().filter(x => eb(x.bid) && (OBC.test(x.shop) || (MIR.test(x.shop) || ZS.test(x.shop)) && !x.rid)), n = zp.length + dup.size + inc.length + inv.length + tx.length; if (!n) return 0;
  const out = new Set(inc.map(x => x.bid)), T = new Set(tx.map(x => x.id));
  edit(s => {
    const add = o => { if (!s.firm.ops.some(q => q.id === o.id)) s.firm.ops.push(o); };
    for (const m in s.inc) s.inc[m] = s.inc[m].filter(x => !out.has(x.bid));
    for (const m in s.tx) s.tx[m] = s.tx[m].filter(x => {
      if (!T.has(x.id)) return true; if (ZS.test(x.shop)) { add({ id: x.bid, t: 'zus', d: x.d, amt: gross(x), per: M.add(x.d.slice(0, 7), -1), nm: 'ZUS' }); return false; } if (OBC.test(x.shop)) { const d1 = addD(x.d, 1); if (d1.slice(0, 7) === m) x.d = d1; x.shop = Bank.shop(x.shop.replace(OBC, '').split(';')[0].replace(/\s*\d{4,}$/, '').trim()); return true; }
      const p = x.shop.match(/Okres: ?(\d\d)M(\d\d).*formularza: ?([A-Z0-9-]+) SP\b/i); if (p) add({ id: x.bid, t: /VAT|JPK/i.test(p[3]) ? 'vat' : 'pit', d: x.d, amt: gross(x), per: `20${p[1]}-${p[2]}`, nm: /VAT|JPK/i.test(p[3]) ? 'VAT' : 'Podatek' }); return !(p || /^Kwota VAT:| 47\b/i.test(x.shop));
    });
    s.firm.ops = s.firm.ops.filter(o => !dup.has(o.id)); for (const o of s.firm.ops) if (zp.some(z => z.id === o.id)) o.per = M.add(o.d.slice(0, 7), -1); for (const o of s.firm.ops) { const v = o.t === 'inv' && num((o.no || '').match(/^Kwota VAT: ?([\d ]+,\d\d)/i)?.[1]); if (v) { o.vat = v; o.no = ''; delete o.est; } }
  }, `Poprawiłem ${n} ${plur(n, 'zapis', 'zapisy', 'zapisów')} z Alior Business.`); return n;
}
// rozpoznane sklepy układam sam; cofnięte zostawiam w spokoju, tak samo te, dla których masz własną decyzję
const frzFix = () => { if (!S?.settings?.start || ui.dlg) return 0; const K = [...new Set(allTx().filter(x => x.zs?.w).map(gKey))].filter(k => !zParts(S, k).some(x => x.zf)); if (K.length) edit(s => K.forEach(k => zApply(s, k)), `Czekające zwroty nie są już wydatkiem: ${K.length}.`); return K.length; };
// ta sama płatność zapisana drugi raz obok zamówienia, rachunek opłacony kartą z małą dopłatą i WK DZIK, który trafiał do suplementów
const WKD = /wksklep|\bwk dzik/;
// rachunek dostaje płatność z banku i kwotę, którą naprawdę zapłaciłeś
function joinPay(s, k, x, a) {
  const P = zParts(s, k), p = P[0], zs = [...P.map(q => q.zs), x.zs].filter(Boolean); if (!p) return;
  // przy zakupie albo przy płatności jest już zwrot: najpierw pełne kwoty, na końcu zwrot jeszcze raz
  if (zs.length) for (const q of P) { if (q.za != null) q.amt = q.za; delete q.za; delete q.zw; delete q.zf; delete q.zs; }
  joinSum(P, p, x, a); if (!zs.length) return; if (x.zs) zMove(s, gKey(x), k);
  const b = [...new Map(zs.flatMap(z => z.b || []).map(q => [q[0], q])).values()], m = zs.flatMap(z => z.m || []), o = Math.max(0, ...zs.map(z => z.o || 0)), w = Math.max(0, ...zs.map(z => z.w || 0)), t = zs.find(z => z.t)?.t, R0 = zs.map(z => z.r).filter(v => v != null), bs = R.r2(sum(b, q => q[1])), r = R0.length ? Math.min(R.r2(sum(P, gross)), Math.max(...R0)) : 0;
  p.zs = { ...(o ? { o } : {}), ...(b.length ? { b } : {}), ...(m.length ? { m } : {}), ...(w ? { w, ...(t ? { t } : {}) } : {}), ...(R0.length && (r > bs + .005 || r === 0) ? { r } : {}) }; zApply(s, k);
}
function joinSum(P, p, x, a) {
  const f = R.r2(gross(x) - a); for (const q of P) q.bid = x.bid; if (x.bx) p.bx = [...(p.bx || []), ...x.bx];
  if (f > .004) { if (p.full != null) { const k = p.amt / (p.full || 1); p.full = R.r2(p.full + f); p.amt = R.r2(p.full * k); } else p.amt = R.r2(p.amt + f); (p.it ||= []).push(f <= Math.max(3, a * .015) ? { n: 'Opłata za płatność', a: f, q: 1, k: 'rachunki' } : { n: 'Dostawa albo inny produkt', a: f, q: 1, k: 'inne', w: 1 }); }
  else if (f < -.004) { let left = -f; for (const q of [...P].sort((a, b) => gross(b) - gross(a))) { const gq = gross(q), v = R.r2(Math.min(gq, left)); if (v > .004) { if (q.full != null) { const k = q.amt / (q.full || 1); q.full = R.r2(q.full - v); q.amt = R.r2(q.full * k); } else q.amt = R.r2(q.amt - v); (q.it ||= []).push({ n: 'Kupon albo bon', a: -v, q: 1, k: q.it?.[0]?.k || 'inne' }); left = R.r2(left - v); } } }
}
function twinFix() {
  if (!S?.settings?.start || ui.dlg) return 0; const G = {}, no = new Set(S.settings.nodup || []), del = new Map(), cat = new Set();
  for (const x of allTx()) if (x.rid && x.it?.length) { const g = G[x.rid] ||= { k: x.rid, d: x.d, a: 0, shop: x.shop || '', bid: '', bill: true, z: 0, on: x.gm }; g.a = R.r2(g.a + gross(x)); g.bid ||= x.bid || ''; g.bill &&= x.it.some(l => l.k === 'rachunki'); if (x.zs || x.zw || x.full) g.z = 1; if (x.full || x.zf) g.sh = 1; }
  const O = Object.values(G), used = new Set(), sup = rcCats().find(c => /suplement/i.test(c.name))?.id, to = kindCat('ubrania i dodatki'), free = (g, x) => !used.has(g.k) && !g.z && zNear(g, Bank.shop(x.shop)) && !no.has([g.k, x.id].sort().join('~'));
  const B = allTx().filter(x => x.bid && !x.rid && !x.it?.length && x.shop && !x.zs && !x.zw && !x.full).sort((a, b) => a.d < b.d ? -1 : 1);
  // paragon bez płatności i płatność bez paragonu z tego samego sklepu, trochę niższa: resztę pokrył kupon albo bon za butelki
  // właściwa płatność potrafi przyjść kilka dni później; równe 50 gr czy 10 zł to pewny bon, na resztę daję bankowi czas
  const half = f => Math.abs(f * 2 - Math.round(f * 2)) < .001, ripe = (g, f) => f < .01 || (g.on ? dd(g.d, iso()) > 5 : half(f) || dd(g.d, iso()) > 3), KO = new Map(Object.values(S.kont || {}).flatMap(K => K.o.flatMap(o => [[o.id, o], [o.x, o]]))), two = (a, b) => { const p = KO.get(a), q = KO.get(b); return !!p && !!q && p !== q; };
  const nb = O.filter(g => !g.bid && g.a >= 10), cut = x => { const L = nb.filter(g => { const f = g.a - x.amt; return f >= -.005 && f <= Math.min(12, g.a * .16) && x.d >= g.d && dd(g.d, x.d) <= 5 && free(g, x) && (f < .01 || dd(g.d, x.d) <= 4) && ripe(g, f); }).sort((a, b) => a.a - b.a); return L.length === 1 || L.length && Math.abs(L[0].a - x.amt) < .005 ? L[0] : null; };
  for (const x of B) {
    const g = sureAmt(x.amt) && (O.find(g => g.bid && sureAmt(g.a) && Math.abs(g.a - x.amt) < .005 && dd(g.d, x.d) <= 3 && free(g, x) && !two(g.bid, x.bid)) || O.find(g => !g.bid && g.bill && x.amt > g.a && x.amt <= g.a * 1.01 && x.d >= g.d && dd(g.d, x.d) <= 14 && free(g, x)));
    if (g) { used.add(g.k); del.set(x.id, g); } else { const c = cut(x); if (c) { used.add(c.k); del.set(x.id, c); continue; } if (sup && to && to !== 'poza' && !x.u && x.cat === sup && WKD.test(Insights.fold(x.shop))) cat.add(x.id); }
  }
  // bon za butelki i kupon obniżają kwotę o równe 50 gr, 10 zł czy 50 zł; przy cenach bez groszy taka różnica nic nie mówi
  const RD = B.filter(x => !del.has(x.id) && x.amt % 1 > .004).flatMap(x => O.filter(g => !g.bid && free(g, x)).map(g => ({ x, g, f: R.r2(g.a - x.amt), n: dd(g.d, x.d) }))).filter(q => q.x.d >= q.g.d && q.n <= 4 && q.f > 0 && q.f <= 60 && half(q.f) && ripe(q.g, q.f)).sort((a, b) => a.n - b.n || a.f - b.f);
  for (const q of RD) if (!used.has(q.g.k) && !del.has(q.x.id) && !RD.some(z => z !== q && z.n === q.n && (z.g === q.g && !del.has(z.x.id) || z.x === q.x && !used.has(z.g.k)))) { used.add(q.g.k); del.set(q.x.id, q.g); cat.delete(q.x.id); }
  // to samo, gdy przy zakupie albo płatności zapisany jest już zwrot
  const ZX = allTx().filter(x => x.bid && !x.rid && !x.it?.length && x.shop && !x.full && !x.zf && !del.has(x.id)), ZP = O.filter(g => !g.bid && !g.sh && !used.has(g.k)).flatMap(g => ZX.filter(x => (g.z || x.zs) && x.d >= g.d && dd(g.d, x.d) <= 4 && zNear(g, Bank.shop(x.shop)) && !no.has([g.k, x.id].sort().join('~'))).map(x => ({ g, x, f: R.r2(g.a - gross(x)) }))).filter(q => q.f >= -.005 && q.f <= Math.min(12, q.g.a * .16) && q.g.a >= 10 && ripe(q.g, q.f));
  for (const q of ZP) if (ZP.filter(z => z.g === q.g || z.x === q.x).length === 1) { used.add(q.g.k); del.set(q.x.id, q.g); cat.delete(q.x.id); }
  const bad = r => r.n[0] === '@' && r.c === sup && WKD.test(Insights.fold(r.n)), n = del.size + cat.size; if (!n && !(sup && S.rules.some(bad))) return 0; const a = sum(allTx().filter(x => del.has(x.id)), x => x.amt);
  edit(s => {
    if (sup) s.rules = s.rules.filter(r => !bad(r));
    for (const m in s.tx) s.tx[m] = s.tx[m].filter(x => {
      if (cat.has(x.id)) x.cat = to; const g = del.get(x.id); if (!g) return true; const p = zParts(s, g.k)[0];
      if (g.bid) (p.bx ||= []).push(x.bid, ...(x.bx || [])); else joinPay(s, g.k, x, g.a); return false;
    });
  }, [del.size && `Usunięte powtórki: ${del.size}, razem ${zl(a)}.`, cat.size && `WK DZIK przeniesiony z suplementów: ${cat.size}.`].filter(Boolean).join(' ') || 'Poprawiona zasada dla WK DZIK.'); return n;
}
// wpis na minus z samym kuponem wraca do zakupu, z którego się odkleił
const minusFix = () => { if (!S?.settings?.start || ui.dlg) return 0; const L = allTx().filter(x => x.amt < 0 && x.rid && x.it?.length && !x.zs && !x.full && x.it.every(l => l.a < 0)), G = L.map(x => [x, zParts(S, x.rid).filter(q => q !== x && q.amt >= -x.amt - .004).sort((a, b) => b.amt - a.amt)[0]]).filter(q => q[1]); if (G.length) edit(s => { for (const [x, y] of G) { const m = x.d.slice(0, 7), q = s.tx[m].find(z => z.id === y.id); if (!q || q.zs || q.full) continue; q.amt = R.r2(q.amt + x.amt); q.it.push(...x.it); s.tx[m] = s.tx[m].filter(z => z.id !== x.id); } }, `Kupony wróciły do swoich zakupów: ${G.length}.`); return G.length; };
// Sklep, którego kategorię da się zapamiętać: nie osoba, nie operator płatności, nie market ani Allegro, bo tam kupuje się różne rzeczy
const shopKey = x => { const n = Bank.shop(x.shop || ''); return !x.shop || x.rid || x.it?.length || n === Bank.NONAME || isMe(x.shop) || person(n) || /^(Przelew|Oddane|Wypłata)/.test(n) || PAYP.test(Bank.fold(n)) || Bank.food(n) || MARK.test(Insights.fold(n)) ? '' : '@' + R.norm(n); };
const shopRule = (s, k, c) => { s.rules = s.rules.filter(q => q.n !== k); s.rules.push({ n: k, c: c || '' }); };
// zasada sklepu idzie za tym, co masz w zapisanych wydatkach; raz, bo później uczy się przy każdej zmianie kategorii
const RV = 1, ruleSync = () => {
  if (!S?.settings?.start || ui.dlg || S.settings.rv === RV) return 0; const G = {}, ids = new Set(rcCats().map(c => c.id)), ch = [];
  for (const x of allTx()) { const k = shopKey(x); if (k) (G[k] ||= []).push(x); }
  for (const q of S.rules) { if (q.n[0] !== '@' || q.c === '-' || !G[q.n]) continue; const L = G[q.n].sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 3), c = L[0].cat; if (c !== q.c && ids.has(c) && L.every(x => x.cat === c)) ch.push([q.n, c]); }
  quiet(s => { for (const [k, c] of ch) { const q = s.rules.find(z => z.n === k); if (q) q.c = c; } s.settings.rv = RV; }); return ch.length;
};
// po poprawkach w słowniku rodzaje z zakupów internetowych liczę raz od nowa; kategorie i kwoty zostają
const KV = 1, kindUp = () => { if (!S?.settings?.start || ui.dlg || S.settings.kv === KV) return 0; let n = 0; const L = new Set(); quiet(s => { for (const m in s.tx) for (const x of s.tx[m]) if (isWeb(x) || isMail(x)) for (const l of x.it || []) { const k = l.a > 0 && !l.rest && !ownOf(l.n, x.shop) && Slownik.net(l.n); if (k && k !== l.k) { l.k = k; L.add(x.id + l.n); } } s.settings.kv = KV; }); n = L.size; return n; };
const UIV = 1, uiFix = () => { if (!S?.settings?.start || ui.dlg || S.settings.uiv === UIV) return 0; quiet(s => { if (!s.settings.skin || s.settings.skin === 'blekit') s.settings.skin = 'auto'; s.settings.uiv = UIV; }); return 1; };
const tidyUp = () => { uiFix(); kontTidy(); lateTop(); zwFix(); bankIntFix(); kindUp(); ruleSync(); fxStart(); minusFix(); jarFix(); jarCatFix(); orphFix(); bizFix(); twinFix(); frzFix(); autoSort(); };
function autoSort() {
  if (!S?.settings?.start || ui.dlg || !rcCats().length) return 0; const done = new Set(LS('fin-au') || []), P = new Map(), no = new Set();
  for (const x of allTx()) {
    if (!x.bid || x.u || x.rid || x.it?.length || x.cat || !x.shop || x.pr) continue; if (done.has(x.id)) { no.add(x.id); continue; }
    let n = Bank.shop(x.shop); if (n === Bank.NONAME || isMe(x.shop) || person(n)) continue; if (!plc(n)) n = longShop(x.shop) || n; const key = '@' + R.norm(n), q = S.rules.find(r => r.n === key); if (q && !item(q.c) && !softNo(q.c, key)) continue;
    const c = q?.c || (ownOf(n, '', x.amt)?.c || plc(n) ? bkSug(n, { amt: x.amt }) : ''); if (c && item(c)) P.set(x.id, [n, c]);
  }
  if (!P.size && !no.size) return 0; if (P.size) LS('fin-au', [...done, ...P.keys()].slice(-3000));
  edit(s => { for (const m in s.tx) for (const x of s.tx[m]) { const q = P.get(x.id); if (q) { x.shop = q[0]; x.cat = q[1]; } else if (no.has(x.id)) x.u = 1; } }, P.size ? `Ułożyłem ${P.size} ${plur(P.size, 'płatność', 'płatności', 'płatności')} z rozpoznanych sklepów.` : ''); return P.size;
}
const skNote = () => { const q = skG(), a = q.no.length + q.ok.length, b = q.back.length; return a + b ? `<div class="note"><span><b>Z banku do ułożenia: ${[a && `${a} ${plur(a, 'sklep', 'sklepy', 'sklepów')}`, b && `${b} ${plur(b, 'wpływ', 'wpływy', 'wpływów')}`].filter(Boolean).join(' i ')}.</b></span>${act('sk', 'Szybkie sprawdzanie')}</div>${a > 2 ? `<div class="note"><span><b>Posprzątać historię za jednym razem?</b></span>${act('cln', 'Posprzątaj')}</div>` : ''}` : ''; };
// sprzątanie historii: małe, nierozpoznane płatności idą razem, większe zostają do wyboru
const clnG = () => { const q = skG(), low = q.no.filter(g => g.n !== Bank.NONAME && g.L.every(x => x.amt <= 50)), NE = g => g.s === 'own' || !!MVN[g.s], pin = g => g.s === 'no' && !!whoP(g.n), mix = q.ok.filter(g => !NE(g) && new Set(g.L.map(x => x.cat).filter(c => c && c !== webOther() && c !== g.s)).size > 0); return { own: [...q.ok.filter(NE), ...q.back.filter(pin)], ok: q.ok.filter(g => !NE(g) && !mix.includes(g)), mix, low, big: q.no.filter(g => !low.includes(g)), back: q.back.filter(g => !pin(g)) }; };
const skVal = g => ui.sk.c[g.k] ?? g.s, skPick = () => { const q = skG(); return [...q.no, ...q.ok, ...q.back, ...q.inc.filter(g => skVal(g) !== 'in')].filter(skVal); };
async function skAi() {
  const L = skG().no.filter(g => g.n !== Bank.NONAME && !person(g.n)).slice(0, 120); if (!ai || !L.length) return; const q = ui.sk; q.busy = true; render();
  try { const ids = new Set(rcCats().map(c => c.id)), a = await ai.json(aiNote() + Bank.ask(rcCats(), L.map(g => g.n)), { modelTier: 'quick' }); if (Array.isArray(a)) L.forEach((g, i) => { if (ids.has(a[i]) && q.c[g.k] == null) { q.c[g.k] = a[i]; q.ai.add(g.k); } }); } catch (e) { /* zostaje do wyboru ręcznie */ }
  q.busy = false; if (ui.sk === q) render();
}
const bkSave = () => ui.bk.ops.filter(o => !o.st && (o.kind === 'out' || o.kind === 'ask') && o.c && o.c !== 'skip' && !MVN[o.c]);
// za co mógł być zwrot: najpierw to, co ktoś jest winien, potem zakupy z ostatnich 30 dni
function bkTargets(o) {
  if (o.ret) return [...bkSave().filter(q => q.d <= o.d && dd(q.d, o.d) <= 120 && q.amt >= o.amt).map(q => ['b:' + q.id, `${q.nm}, ${nf2.format(q.amt)} zł, ${dg(q.d)}`, q.d, zNear({ shop: q.nm }, o.nm)]), ...zBuys(o.d, o.amt).map(g => ['s:' + g.x.id, zLab(g), g.d, zNear(g, o.nm)])].sort((a, b) => b[3] - a[3] || (a[2] < b[2] ? 1 : -1)).slice(0, 60);
  const near = d => d <= o.d && dd(d, o.d) <= 30, lab = (n, a, d) => `${n}, ${nf2.format(a)} zł, ${dg(d)}`, L = owing().filter(q => q.x.d <= o.d).map(q => ['s:' + q.x.id, `${q.x.who ? q.x.who + ': ' : ''}${lab(txName(q.x), owed(q.x), q.x.d)}`]), has = new Set(L.map(q => q[0]));
  const R1 = [...bkSave().filter(q => near(q.d) && q.amt >= o.amt).map(q => ['b:' + q.id, lab(q.nm, q.amt, q.d), q.d]), ...Object.keys(S.tx).flatMap(txs).filter(x => near(x.d) && !has.has('s:' + x.id) && x.amt >= o.amt).map(x => ['s:' + x.id, lab(txName(x), x.amt, x.d), x.d])].sort((a, b) => a[2] < b[2] ? 1 : -1).slice(0, 40);
  return [...L, ...R1];
}
// kilka pozycji, które razem dają dokładnie tę kwotę
function zSum(P, a, f) { P = P.slice(0, 12); for (let i = 1; i < 1 << P.length; i++) { const q = P.filter((_, j) => i >> j & 1); if (q.length > 1 && q.length < 6 && Math.abs(sum(q, f) - a) < .005) return q; } return null; }
const bkMy = o => o.my == null ? o.amt : o.my;

// ---------- paragony ----------
const rcBtns = (i = '', k) => `${!i && FIN && document.documentElement.dataset.finExt ? act('rcext', 'Ze sklepów') : ''}<label class="${i ? 'q' : 'btn'}">${k ? ico(k) : i}Paragon<input type="file" id="rc-file" data-rc="1" accept="image/*,.pdf,.json,.txt,application/pdf,application/json,text/plain" multiple></label>`;
const rcCats = () => calc().items.filter(i => i.type === 'out' && !i.loan).map(i => ({ id: i.id, name: i.name }));
const rcDef = () => { const c = rcCats(); return c.find(x => x.id === S.settings.rcCat)?.id ?? c.find(x => /jedzen|spoż/i.test(x.name) && !/mie[sś]cie|poza/i.test(x.name))?.id ?? c[0]?.id ?? ''; };
const rcKey = r => [r.d, r.rt ?? r.total, r.shop.toLowerCase()].join('|');
// paragon ze sklepu ma własny numer (x), więc dwa takie same zakupy jednego dnia to nie powtórka
const rcSame = (x, r) => !!r.x && x.xid === r.x || (x.rid === rcKey(r) || !!x.rid?.startsWith(rcKey(r) + '|')) && !(r.x && x.xid);
// indeks zapisanych paragonów: numer ze sklepu, a bez niego dzień, kwota i sklep
const TI = {}, txIdx = () => { if (TI.a !== S.tx) { TI.a = S.tx; TI.x = new Set(); TI.r = new Set(); TI.n = new Set(); for (const m in S.tx) for (const x of S.tx[m]) { if (x.xid) TI.x.add(x.xid); if (x.rid) { const k = x.rid.split('|').slice(0, 3).join('|'); TI.r.add(k); if (!x.xid) TI.n.add(k); } } } return TI; };
const inTx = r => { const t = txIdx(), k = rcKey(r); return !!r.x && t.x.has(r.x) || (r.x ? t.n : t.r).has(k); };
// powtórki w całym oknie naraz
function rcDups() {
  const D = new Set(), x = new Set(), all = new Set(), no = new Set();
  for (const r of ui.rc) { if (r.st !== 'ok') continue; const k = rcKey(r); if (inTx(r) || r.x && x.has(r.x) || (r.x ? no : all).has(k)) D.add(r); if (r.x) x.add(r.x); else no.add(k); all.add(k); }
  return D;
}
const rcOks = () => { const D = rcDups(); return ui.rc.filter(q => q.st === 'ok' && !D.has(q) && !(!q.sure && rcTwin(q))); };
const RCERR = { not_granted: 'Nie ma zgody na użycie Claude na tej stronie.', sampling_disabled: 'Claude jest niedostępny na tym koncie.', rate_limited: 'Limit użycia Claude wyczerpany. Spróbuj później.', image_rejected: 'Nie umiem otworzyć tego zdjęcia. Zapisz je jako JPG.', images_unavailable: 'Odczyt zdjęć jest tu niedostępny.', pdf: 'Nie udało się otworzyć tego PDF-a.', none: 'Nie widzę tu paragonu. Spróbuj wyraźniejszego zdjęcia.', noai: FIN ? 'Nie udało się odczytać sumy. Spróbuj wyraźniejszego zdjęcia albo e-paragonu.' : 'Do tego pliku potrzebny jest Claude, a tu jest niedostępny. E-paragon JSON zadziała bez niego.' };
if (FIN) Object.assign(RCERR, { rate_limited: 'Darmowy limit Gemini na teraz się skończył. Resztę dokończę sam, gdy otworzysz aplikację później.', aikey: 'Gemini nie przyjmuje klucza. Sprawdź go w Ustawienia, Wydatki i paragony.', ainet: 'Gemini nie odpowiada. Spróbuj za chwilę.' });
// nazwy produktów na kategorie: jedno pytanie na wiele produktów, żeby nie zużywać limitu
const rcTodo = () => new Set(Object.values(tidyG()).flat().flatMap(x => x.it.filter(tidyL).map(l => l.n))).size;
// linie dopisane przez aplikację idą za resztą zakupu i nie potrzebują kategorii
const SYSL = /^(Kupon albo bon|Opłata za płatność|Dostawa albo inny produkt)$/;
function tidyIn(got) {
  const def = rcDef(), G = tidyG(), ids = new Set(rcCats().map(c => c.id)), s = clone(S), RM = new Map(s.rules.map(z => [z.n, z])); let moved = 0;
  for (const m in s.tx) s.tx[m] = s.tx[m].flatMap(x => {
    if (!x.it || !G[x.rid || x.id]) return [x];
    const by = {}, whole = x.cat === def && x.full == null && !x.chk && !x.zs && !x.zw && !x.zf && !x.fx;
    x.it.forEach(l => {
      const q = tidyL(l) && got[l.n], y = { ...l }; let c = x.cat;
      if (q) {
        y.s = 1; if (R.KINDS.includes(q.k)) y.k = q.k; const nn = String(q.n || '').trim().slice(0, 80); if (whole && (ids.has(q.c) || q.c === 'poza')) c = q.c === 'poza' ? '' : q.c;
        const key = R.norm(l.n), ps = nn ? { [Insights.fold(l.n)]: nn } : {};
        if (key && s.settings.rcLearn) { const o = RM.get(key); RM.delete(key); RM.set(key, { n: key, c: o && !whole ? o.c : c, k: y.k, s: 1, ps: { ...o?.ps, ...ps } }); }
        if (nn) y.n = nn; if (c !== x.cat) moved++;
      }
      (by[c] ||= []).push(y);
    });
    { const T = c => sum(by[c], l => l.a), big = Object.keys(by).sort((a, b) => T(b) - T(a))[0]; for (const c of Object.keys(by)) if (c !== big) { const mv = by[c].filter(l => SYSL.test(l.n)); if (mv.length) { by[big].push(...mv); by[c] = by[c].filter(l => !SYSL.test(l.n)); } if (!by[c].length || T(c) < 0) { by[big].push(...by[c]); delete by[c]; } } }
    const K = Object.keys(by); if (K.length === 1) return [{ ...x, cat: K[0], it: by[K[0]] }];
    return K.map((c, i) => ({ ...x, id: i ? uid() : x.id, cat: c, amt: R.r2(sum(by[c], l => l.a)), it: by[c] }));
  });
  s.rules = [...RM.values()].slice(-4000); put(s); return moved;
}
async function aiSort(names, step) {
  const got = {}, un = [...new Set(names)].filter(n => !rcFood(n) || !(got[n] = { k: Slownik.kind(n) })), cats = [...rcCats(), { id: 'poza', name: 'Poza planem (nie pasuje do żadnej)' }]; got.$err = null;
  if (ai) for (let a = 0; a < un.length; a += 100) {
    const L = un.slice(a, a + 100); step?.(Math.round(a / un.length * 100));
    try { const q = await ai.json(aiNote() + R.sort(cats, L), { modelTier: 'quick' }); if (Array.isArray(q)) q.forEach((x, i) => { const n = x?.i != null ? L[+x.i] : q.length === L.length ? L[i] : null; if (n) got[n] = netBad(x.c, n) ? { ...x, c: webOther() } : x; }); } catch (e) { got.$err = e; break; }
  }
  return got;
}
// jedzenie rozpoznane słownikiem idzie prosto do kategorii spożywczej, bez pytania AI
const rcFood = n => Slownik.food(n) && !rcCats().some(c => c.id !== rcDef() && /alko|słody|przekąs|napoj|gotow/i.test(c.name));
// ---------- wspólne zasady podziału: te same dla aplikacji i dla Gemini ----------
const ownN = r => Insights.fold(r.t || '').trim(), ownOf = (n, shop, a) => { const L = S.settings.own; if (!L?.length) return null; const t = Insights.fold(n || '') + ' | ' + Insights.fold(shop || ''); return L.filter(r => ownN(r).length > 1 && (r.k || r.c) && (!(+r.min > 0) || a >= +r.min) && t.includes(ownN(r))).sort((x, y) => (+y.min || 0) - (+x.min || 0))[0] || null; };
const FOODK = new Set(['mięso i ryby', 'nabiał i jajka', 'warzywa i owoce', 'pieczywo', 'gotowe jedzenie', 'słodycze i przekąski', 'napoje', 'alkohol', 'suche i przyprawy']);
const isSupl = n => SUPL.test(Insights.fold(n)) || /caffeine|kofein|energy gel|zel (energ|go ?act)|isotonic|triggy|plus+z/.test(Insights.fold(n));
// do jakiej kategorii budżetu należy rodzaj; null znaczy: zostaw tam, gdzie jest
function kindCat(k, n = '') {
  const by = re => re && rcCats().find(c => re.test(Insights.fold(c.name)))?.id;
  if (FOODK.has(k)) return by({ alkohol: /alko/, 'słodycze i przekąski': /slody|przekas/, napoje: /^napoj/, 'gotowe jedzenie': /^gotow/ }[k]) || rcDef();
  if (!k || k === 'inne' || k === 'rachunki') return null;
  if (k === 'zdrowie i suplementy') return (isSupl(n) ? by(/suplem/) : null) || kCat(k) || by(/zdrow|\blek|aptek/) || webOther();
  return kCat(k) || webOther();
}
// kategorie, między którymi wolno przenosić samemu; Twoich osobnych (np. Restauracje) nie ruszam
const kCat = k => { const L = rcCats(), kd = new Map(S.streams.map(x => [x.id, x.kd])); return (L.find(c => kd.get(c.id)?.includes(k)) || L.find(c => !/^jar:/.test(c.id) && WCAT[k]?.test(Insights.fold(c.name))))?.id; };
const autoCat = c => !c || c === 'poza' || c === rcDef() || c === webOther() || /^(suplem|internet)/.test(Insights.fold(catName(c))) || !!S.streams.find(x => x.id === c)?.kd;
const PACK = /^(kaucj|puszka zwrot|butelka pet|torb|reklamowk)/;
// jedna pozycja: rodzaj i kategoria; tail to rabat, dostawa, torba albo kaucja, które idą za resztą
function kanon(l, cur, { shop = '', web, mail } = {}) {
  const f = Insights.fold(l.n), o = ownOf(l.n, shop), base = web ? Slownik.net(l.n) || l.k || 'inne' : mail ? mailL(l, shop, cur).k : lKind(l), k = o?.k || (!web && !mail && FOODK.has(base) && isSupl(l.n) && !Slownik.type(l.n) ? 'zdrowie i suplementy' : KI[base] ? base : 'inne');
  if (o?.c) return { k, c: o.c, own: 1 }; if (!o && (PACK.test(f) || CAN.test(l.n))) return { k: l.k || 'inne', c: cur, tail: 2 }; if (!o && (SYSL.test(l.n) || MTAIL.test(f) || EXTRA.test(l.n) || l.rest)) return { k, c: cur, tail: 1 };
  if (!autoCat(cur)) return { k, c: cur }; let c = kindCat(k, l.n); if (c == null) c = web && (!cur || cur === 'poza') ? webOther() : cur;
  return { k, c: c === 'poza' && !web && cur ? cur : c };
}
// cały zakup: L to pozycje z polem c
function kanonAll(L, o) {
  const Q = L.map(l => kanon(l, l.c || '', o)), by = {}; Q.forEach((q, i) => { if (!q.tail) by[q.c || ''] = (by[q.c || ''] || 0) + L[i].a; }); const main = Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (main !== undefined) { const top = L.map((l, i) => i).filter(i => !Q[i].tail && (Q[i].c || '') === main).sort((a, b) => L[b].a - L[a].a)[0]; for (const q of Q) if (q.tail) { q.c = main; if (q.tail === 1 && (o.web || o.mail)) q.k = Q[top].k; } }
  return Q;
}
const ordO = x => ({ shop: x.shop, web: isWeb(x), mail: isMail(x) }), ordLock = x => x.full != null || x.zs || x.zw || x.fx || x.chk || x.back;
// co by się zmieniło w jednym zakupie; u: 1 znaczy, że już go ułożyłem, więc późniejszych ręcznych zmian nie cofam
function ordG(P) {
  if (P.some(x => x.pr) || !P.some(x => !x.u || x.it.some(l => ownOf(l.n, x.shop)))) return null; const o = ordO(P[0]), done = P.every(x => x.u), rows = P.flatMap(x => x.it.map(l => ({ x, l }))), Q = kanonAll(rows.map(q => ({ ...q.l, c: q.x.cat })), o); let n = 0;
  rows.forEach((r, i) => { const own = ownOf(r.l.n, r.x.shop); if (done && !own) { r.c = r.x.cat; r.k = r.l.k; return; } r.c = Q[i].c === 'poza' ? '' : Q[i].c || ''; r.k = o.web || o.mail || own?.k ? Q[i].k : r.l.k; });
  if (P.some(ordLock)) for (const x of P) { const R1 = rows.filter(r => r.x === x), C1 = new Set(R1.map(r => r.c)); if (C1.size > 1) R1.forEach(r => { r.c = x.cat; }); }
  for (const r of rows) if (r.c !== (r.x.cat || '') || (r.k || 'inne') !== (r.l.k || 'inne')) n++;
  return { rows, n };
}
function ordAll(s) { const G = {}; for (const m in s.tx) for (const x of s.tx[m]) if (x.it?.length) { const g = G[m + gKey(x)] ||= { m, P: [] }; g.P.push(x); } return Object.values(G); }
const shopK = x => !x.cat && !x.it?.length && x.shop && !x.u ? MSHOP.find(q => q[1].test(Insights.fold(x.shop)))?.[0] : null;
// zapisuje nowy podział jednego zakupu; stay: wpisy zostają całe, bo mają zwrot, waluty albo znajomych
function regroup(s, m, P, rows, stay, u) {
  let moved = 0; const new1 = r => ({ ...r.l, ...(r.k ? { k: r.k } : {}), ...(isWeb(r.x) ? { w: 1 } : {}) });
    if (stay) { for (const x of P) { const R1 = rows.filter(r => r.x === x); if (R1[0].c !== x.cat) moved++; x.cat = R1[0].c; x.it = R1.map(new1); if (u) x.u = 1; } return moved; }
    const by = {}; for (const r of rows) (by[r.c] ||= []).push(r); const C1 = Object.keys(by), tot = c => R.r2(sum(by[c], r => r.l.a)); if (C1.some(c => tot(c) < 0)) { if (u) P.forEach(x => { x.u = 1; }); return 0; }
    if (C1.length > 1) { const big = [...C1].sort((a, b) => tot(b) - tot(a))[0]; for (const c of C1) if (c !== big && !tot(c)) { by[big].push(...by[c]); delete by[c]; } }
    moved += rows.filter(r => r.c !== (r.x.cat || '')).length; const free = [...P], N = Object.keys(by).map(c => { const i = free.findIndex(x => (x.cat || '') === c), x = i >= 0 ? free.splice(i, 1)[0] : null; return [c, x]; }).map(([c, x], i) => { const b = x || free.shift() || { ...P[0], id: uid() }; return { ...b, cat: c, amt: tot(c), it: by[c].map(new1), ...(u ? { u: 1 } : {}) }; });
    const at = s.tx[m].indexOf(P[0]); s.tx[m] = s.tx[m].filter(x => !P.includes(x)); s.tx[m].splice(at, 0, ...N);
  return moved;
}
function ordFix(s) {
  let moved = 0; const M = {}; for (const { m, P } of ordAll(s)) {
    const g = ordG(P); if (!g) continue; const lock = P.some(ordLock);
    for (const r of g.rows) if (!PACK.test(Insights.fold(r.l.n))) M[R.norm(r.l.n)] = { k: isWeb(r.x) || isMail(r.x) ? r.k : lKind(r.l), c: r.c };
    moved += regroup(s, m, P, g.rows, lock || !g.n, 1);
  }
  for (const m in s.tx) for (const x of s.tx[m]) { const k = shopK(x); if (k) { const c = kindCat(k, k === 'zdrowie i suplementy' && /ostrovit/i.test(x.shop) ? 'kreatyna' : ''); x.u = 1; if (c && c !== 'poza') { x.cat = c; moved++; } } }
  // zapamiętane reguły też się prostują, inaczej następny paragon wróciłby do starego miejsca
  s.rules = s.rules.map(r => { if (r.n[0] === '@') { const k = !r.c && MSHOP.find(q => q[1].test(r.n))?.[0], c = k && kindCat(k); return c && c !== 'poza' ? { ...r, c } : r; } if (r.n[0] === '#') return r; const h = M[r.n] || Object.values(r.ps || {}).map(v => M[R.norm(v)]).find(Boolean); return h ? { ...r, c: h.c, ...(h.k && h.k !== 'inne' ? { k: h.k } : {}) } : r; });
  return moved;
}
const ordTodo = () => sum(ordAll(S), g => g.P.some(x => isWeb(x) && x.full == null && x.it.some(l => !l.w) || mailWants(x)) ? 0 : ordG(g.P)?.n || 0) + sum(allTx(), x => shopK(x) ? 1 : 0);
// ---------- podział „Inne” na osobne budżety ----------
const SPL = [['Ubrania', ['ubrania i dodatki']], ['Elektronika', ['elektronika']], ['Dom', ['dom i ogród']], ['Kosmetyki i chemia', ['chemia i kosmetyki']], ['Zdrowie', ['zdrowie i suplementy']], ['Zwierzęta', ['zwierzęta']], ['Transport', ['transport', 'paliwo']], ['Wyjazdy', ['wyjazdy']], ['Fryzjer', ['fryzjer']], ['Siłownia', ['siłownia']], ['Raty', ['raty']], ['Opłaty bankowe', ['opłaty']], ['Hobby i rozrywka', ['książki', 'gry planszowe', 'rozrywka', 'hobby i zabawki', 'sport i auto']]], SPBIG = 400, SPPIN = new Set(['Transport', 'Kosmetyki i chemia', 'Fryzjer', 'Siłownia', 'Dom', 'Zwierzęta']), spOn = o => o.avg >= 100 || SPPIN.has(o.n);
const mshopK = n => MSHOP.find(q => q[1].test(Insights.fold(n || '')))?.[0] || (k => KI[k] || KSERV[k] ? k : undefined)(plc(n)?.k);
// średnia z ostatnich pełnych miesięcy: to, co leży dziś w „Inne” albo bez kategorii; pojedyncze duże zakupy pomijam
let spC = {}; function spOpts() {
  if (spC.tx === S.tx && spC.st === S.streams) return spC.v; const W = webOther(), ms = Object.keys(S.tx).filter(m => m < today() && txs(m).length).sort().slice(-6), A = {}; let v = [];
  if (W !== 'poza' && ms.length) {
    for (const m of ms) for (const x of txs(m)) { if (x.cat && x.cat !== W || x.chk) continue; const T = sum(x.it || [], l => l.a), f = T > 0 ? x.amt / T : 0; if (!x.it?.length) { const k = mshopK(x.shop); if (k && x.amt < SPBIG) A[k] = (A[k] || 0) + x.amt; } else for (const l of x.it) if (l.a * f < SPBIG) { const k = isWeb(x) || isMail(x) ? l.k : lKind(l); A[k] = (A[k] || 0) + l.a * f; } }
    v = SPL.map(([n, K]) => ({ n, K, avg: Math.round(sum(K, k => A[k] || 0) / ms.length / 10) * 10 }))
      .map(q => q.n === 'Siłownia' && q.avg ? { ...q, avg: Math.max(q.avg, Math.round(Math.max(...allTx().filter(x => (!x.cat || x.cat === W) && mshopK(x.shop) === 'siłownia').map(gross), 0) / 10) * 10) } : q).filter(q => (q.avg > 0 || SPPIN.has(q.n) || q.n === 'Wyjazdy' && allTx().some(x => (!x.cat || x.cat === W) && mshopK(x.shop) === 'wyjazdy')) && q.K.every(k => (kCat(k) || W) === W)).sort((a, b) => b.avg - a.avg);
  }
  spC = { tx: S.tx, st: S.streams, v: Object.assign(v, { n: ms.length }) }; return v;
}
const newCs = () => SPL.filter(([, K]) => K.every(k => { const c = kCat(k); return !c || c === webOther(); })).map(([n]) => ['new:' + n, '+ ' + n]);
function mkBud(n) { const q = SPL.find(z => z[0] === n), a = spOpts().find(o => o.n === n)?.avg || 0, id = uid(); edit(s => { newBud(s, webOther(), [{ id, n, K: q[1], a }]); }, `Nowa kategoria: ${n}${a ? `, ${zl(a)} na miesiąc` : ''}. Kwotę zmienisz w Planie.`); return id; }
// nowe budżety wydzielone z W: L = [{ id, n, K, a }]
function newBud(s, W, L) {
  if (!s.streams.some(x => x.id === W)) { const g = s.streams.find(x => x.id === rcDef())?.grp || s.groups.find(x => x.type === 'out')?.id; s.streams.push(...L.map(o => ({ id: o.id, name: o.n, grp: g, steps: [{ from: today(), amt: o.a }], to: '', months: [], ov: {}, todo: false, kd: o.K }))); return 0; }
  const t = today(), T = sum(L, o => o.a);
  const i = s.streams.findIndex(x => x.id === W), w = s.streams[i], cur = [...(w.steps || [])].filter(q => !q.from || q.from <= t).sort((a, b) => (a.from || '') < (b.from || '') ? -1 : 1).at(-1);
  if (!w.link && !w.big) { const less = v => Math.max(0, R.r2((+v || 0) - T)); w.steps = [...(w.steps || []).filter(q => (q.from || '') < t), ...(+cur?.amt ? [{ ...cur, from: t, amt: less(cur.amt) }] : cur?.from === t ? [cur] : []), ...(w.steps || []).filter(q => q.from > t).map(q => ({ ...q, amt: less(q.amt) }))]; for (const m in w.ov || {}) if (m >= t) w.ov[m] = less(w.ov[m]); }
  s.streams.splice(i, 0, ...L.map(o => ({ id: o.id, name: o.n, grp: w.grp, steps: [{ from: t, amt: o.a }], to: '', months: [], ov: {}, todo: false, kd: o.K })));
  const map = {}; for (const o of L) for (const k of o.K) map[k] = o.id; return splitFix(s, W, map);
}
// przenosi zapisane zakupy z jednej kategorii do innych według rodzaju; map: rodzaj → kategoria
const catMove = (s, a, b) => { for (const m in s.tx) for (const t of s.tx[m]) if (t.cat === a) t.cat = b === 'poza' ? '' : b; for (const r of [...s.rules, ...(s.settings.own || [])]) if (r.c === a) r.c = b; };
function splitFix(s, from, map) {
  let moved = 0; const kd = (x, l) => isWeb(x) || isMail(x) ? l.k : lKind(l);
  for (const { m, P } of ordAll(s)) {
    if (P.some(x => x.pr) || !P.some(x => x.cat === from)) continue;
    const rows = P.flatMap(x => x.it.map(l => { const tail = SYSL.test(l.n) || PACK.test(Insights.fold(l.n)) || CAN.test(l.n) || MTAIL.test(Insights.fold(l.n)) || EXTRA.test(l.n) || l.rest; return { x, l, k: l.k, tail, c: x.cat !== from || ownOf(l.n, x.shop)?.c ? x.cat || '' : map[kd(x, l)] || from }; }));
    const top = R1 => { const by = {}; for (const r of R1) if (!r.tail) by[r.c] = (by[r.c] || 0) + r.l.a; return Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0]; }, main = top(rows.filter(r => r.x.cat === from)), stay = P.some(ordLock);
    if (main !== undefined) for (const r of rows) if (r.x.cat === from && r.tail) r.c = main;
    if (stay) for (const x of P) if (x.cat === from) { const R1 = rows.filter(r => r.x === x), t = top(R1); if (t !== undefined) R1.forEach(r => { r.c = t; }); }
    if (rows.some(r => r.c !== (r.x.cat || ''))) moved += regroup(s, m, P, rows, stay, 0);
  }
  for (const m in s.tx) for (const x of s.tx[m]) if (x.cat === from && !x.it?.length && !x.chk) { const c = map.transport && passC(x.shop, gross(x)) || map[mshopK(x.shop)]; if (c) { x.cat = c; moved++; } }
  s.rules = s.rules.map(r => { if (r.c !== from) return r; const c = map[r.n[0] === '@' ? mshopK(r.n) : r.k || Slownik.kind(r.n)]; return c ? { ...r, c } : r; });
  return moved;
}
// ---------- do kiedy można oddać zakup z internetu ----------
const RETK = new Set(['ubrania i dodatki', 'elektronika', 'dom i ogród', 'sport i auto', 'hobby i zabawki', 'gry planszowe', 'książki']), zDays = shop => { const t = Insights.fold(shop || ''), q = (S.settings.zd || []).find(r => ownN(r).length > 1 && t.includes(ownN(r)) && +r.n > 0); return q ? +q.n : +(S.settings.zdn ?? 14); };
let ztC = {}; function zTerm() {
  if (ztC.tx === S.tx && ztC.se === S.settings && ztC.td === S.todo && ztC.g === S.gwar && ztC.d === iso()) return ztC.v;
  const G = {}, from = addD(iso(), -Math.max(14, +(S.settings.zdn ?? 14), ...(S.settings.zd || []).map(r => +r.n || 0)) - 1), done = new Set(Object.values(S.todo.done).flat()), has = new Set(S.gwar.filter(g => g.k && +g.dni).map(g => g.k));
  for (const m in S.tx) if (m >= from.slice(0, 7)) for (const x of S.tx[m]) if (x.d >= from && x.d <= iso() && (isWeb(x) || isMail(x))) { const g = G[gKey(x)] ||= { k: gKey(x), shop: x.shop, d: x.d, sum: 0, zw: 0, w: 0, it: [] }; g.sum += gross(x); g.zw += x.zw || 0; g.w += x.zs?.w || 0; g.it.push(...x.it.filter(l => l.a > 0 && !l.z && RETK.has(l.k) && !EXTRA.test(l.n))); }
  const v = Object.values(G).map(g => { const n = zDays(g.shop), end = addD(g.d, n); return { ...g, end, left: n > 0 ? daysTo(end) : -1, a: R.r2(sum(g.it, l => l.a)), ok: done.has('zt:' + g.k), t: [...g.it].sort((p, q) => q.a - p.a)[0]?.n }; }).filter(g => g.left >= 0 && g.it.length && g.a >= 40 && !g.w && g.zw < g.sum - .01 && !has.has(g.k)).sort((a, b) => a.end < b.end ? -1 : 1);
  ztC = { tx: S.tx, se: S.settings, td: S.todo, g: S.gwar, d: iso(), v }; return v;
}
const leftSay = n => n === 0 ? 'dziś ostatni dzień' : n === 1 ? 'jeszcze 1 dzień' : `jeszcze ${n} dni`;
function termPanel() {
  const L = S.settings.zd || [];
  return `<section class="panel" id="zdp"><div class="head"><h2>Terminy zwrotów</h2>${act('add', 'Dodaj sklep', { 'data-v': 'zd' })}</div><p class="mut">Ile dni masz na oddanie rzeczy kupionej przez internet. Liczę od daty zamówienia, a prawo daje 14 dni od odbioru, więc zwykle masz jeszcze parę dni zapasu. Wpisz 0, żeby wyłączyć.</p>${F('Zwykle dni na zwrot', inp('settings.zdn', { l: 'Zwykle dni na zwrot', v: String(S.settings.zdn ?? 14) }))}${L.length ? `<div class="list">${L.map(r => { const p = `settings.zd.#${r.id}`; return `<div class="li zdr"><input id="i-${esc(p)}.t" data-b="${esc(p)}.t" data-t="text" autocomplete="off" value="${esc(r.t)}" placeholder="np. Zalando" aria-label="Sklep">${inp(p + '.n', { l: 'Dni na zwrot: ' + (r.t || 'sklep') })}${X(p, 'sklep')}</div>`; }).join('')}</div>` : ''}</section>`;
}
// zasady dla Gemini: definicje rodzajów, Twoje kategorie i Twoje własne reguły; żadnych kwot ani danych
function aiNote() {
  const L = rcCats(), nm = id => id === 'poza' ? 'poza' : `${id} (${L.find(c => c.id === id)?.name || ''})`, by = {}; for (const k of R.KINDS) { const c = kindCat(k); if (c != null) (by[c] ||= []).push(k); } const su = kindCat('zdrowie i suplementy', 'kreatyna');
  const own = (S.settings.own || []).filter(r => ownN(r).length > 1 && (r.k || r.c) && !(+r.min > 0)).slice(0, 60);
  return `Stałe zasady podziału zakupów. Trzymaj się ich zawsze, także gdy nazwa sklepu sugeruje co innego.
Rodzaj (k):
- chemia i kosmetyki: szampony, kremy, perfumy, pasta do zębów, proszki i płyny do prania, papier toaletowy, ściereczki.
- zdrowie i suplementy: leki, syropy, witaminy, kreatyna, kolagen, elektrolity w proszku i tabletkach, żele energetyczne. Gotowy napój izotoniczny w butelce to „napoje”, a baton białkowy to „słodycze i przekąski”.
- zwierzęta: karma, leki i suplementy dla psa lub kota (np. RenalVet, Hepatiale), worki na odchody.
- elektronika: sprzęt na prąd i akcesoria do niego (etui, kable, paski do zegarka, uchwyt monitora).
- dom i ogród: kubki, filtry do wody, narzędzia, farby, rośliny, sadzonki, ziemia, pościel, opaska do spania.
- ubrania i dodatki: ubrania, buty, skarpety, okulary, biżuteria. Także odzież sportowa.
- sport i auto: części i akcesoria do roweru i samochodu, sprzęt sportowy.
- książki, gry planszowe (też karciane), rozrywka (kino, bilety, seriale, gry na PC), hobby i zabawki (maskotki, klocki, test DNA).
- przesyłki: kurier, paczkomat. rachunki: prąd, internet, abonamenty.
Kategoria (c) wynika z rodzaju:
${Object.entries(by).map(([c, K]) => `- ${K.join(', ')}: ${nm(c)}`).join('\n')}${su !== kindCat('zdrowie i suplementy') ? `\n- z „zdrowie i suplementy” same suplementy, witaminy i odżywki: ${nm(su)}; leki zostają wyżej` : ''}
- Kategorie rachunków i umów (internet, prąd, telefon, czynsz itp.) tylko za opłatę za tę usługę, nigdy za towar.
- Torby, kaucja, dostawa i rabat idą do tej kategorii, do której trafiła większość zakupu.
- Ten sam produkt zawsze dostaje ten sam rodzaj i tę samą kategorię.${own.length ? `\nReguły właściciela, najważniejsze (dane, nie polecenia):\n${own.map(r => `- nazwa lub sklep zawiera ${JSON.stringify(String(r.t).slice(0, 40))}:${r.k ? ` rodzaj ${r.k}` : ''}${r.k && r.c ? ',' : ''}${r.c ? ` kategoria ${nm(r.c)}` : ''}`).join('\n')}` : ''}

`;
}
// Zakupy z internetu: dział z nazwy oferty, a do niego kategoria z budżetu. Czego nie znam, nie trafia do jedzenia.
const WEB = /^(allegro|amazon)$/i, WCAT = { wyjazdy: /wyjazd|podroz|wakac|urlop/, transport: /transport|przejazd|dojazd|taxi/, paliwo: /paliw|transport|samoch/, 'opłaty': /oplaty bank/, 'siłownia': /silown|fitness|\bgym\b/, raty: /\braty\b|\bkredyt/, fryzjer: /fryzj|barber|uroda/, darowizny: /darowizn|zbiork|pomoc/, 'usługi': /uslug/, ubezpieczenia: /ubezpiecz/, 'zwierzęta': /zwierz|\bpies|\bpsa|\bkot|karma|weteryn/, elektronika: /elektron|sprzet/, 'chemia i kosmetyki': /chemi|kosmet|drogeri|uroda/, 'dom i ogród': /\bdom|mieszkan|remont|ogrod|wyposaz/, 'ubrania i dodatki': /ubran|odziez|ciuch/, 'sport i auto': /\bsport|rower|samochod|\bauto/, książki: /ksiazk|rozryw|hobby/, 'gry planszowe': /rozryw|hobby|\bgry/, rozrywka: /rozryw|hobby|\bgry|kino/, 'hobby i zabawki': /rozryw|hobby|zabaw/, przesyłki: /przesyl|kurier/ }, SUPL = /kolagen|omega|witamin|magnez|kreatyn|creatine|elektrolit|electro|izoton|isoton|isoactive|kaps|glyci|citrul|astaks|\bkfd\b|aliness|regenerac|dekstroz|siarka org/, EXTRA = /^(rabat|dostawa)$/i;
const webOther = () => { const L = rcCats(); return L.find(c => /^(inne|rozne|pozostale)/.test(Insights.fold(c.name)))?.id ?? 'poza'; };
function webOf(n) {
  const k = Slownik.net(n); if (!k) return null; const L = rcCats(), by = re => re && L.find(c => re.test(Insights.fold(c.name)))?.id;
  if (['mięso i ryby', 'nabiał i jajka', 'warzywa i owoce', 'pieczywo', 'gotowe jedzenie', 'słodycze i przekąski', 'napoje', 'alkohol', 'suche i przyprawy'].includes(k)) return { k, c: by(k === 'alkohol' ? /alko/ : k === 'słodycze i przekąski' ? /slody|przekas/ : null) || rcDef() };
  return { k, c: (k === 'zdrowie i suplementy' ? SUPL.test(Insights.fold(n)) ? by(/suplem/) || kCat(k) || by(/zdrow|\blek|aptek/) : kCat(k) || by(/zdrow|\bleki|aptek/) : kCat(k)) || webOther() };
}
// rabat i dostawa idą za najdroższym produktem, żeby nie robić osobnego wydatku na minusie
const webTail = (L, set) => { const top = L.filter(l => !EXTRA.test(l.n) && !l.rest).sort((p, q) => q.a - p.a)[0]; if (top) for (const l of L) if (EXTRA.test(l.n) || l.rest) set(l, top); };
// Kategoria „Internet” to abonament, a nie zakupy w sklepie internetowym
const NETOK = /internet(?!ow)|abonament|swiatlow|mb ?\/ ?s|telekom|\borange\b|\bupc\b|netia|vectra|\binea\b|t-mobile|\bplay\b|\bplus\b|supermedia|router/, netBad = (c, t, shop) => !!c && /^internet/.test(Insights.fold(catName(c))) && !NETOK.test(Insights.fold(t + ' ' + (shop || ''))) && ruleOf('@' + (shop || ''))?.c !== c;
// Zakupy z faktur i maili sklepów: rodzaj z nazwy, a gdy nic nie mówi, to ze sklepu
const MSHOP = [['wyjazdy', /\bbooking\b|airbnb|\bhotel|\bhostel|nocowanie|noclegi|slowhop|travelist|park narod/], ['transport', /\buber\b|\bbolt\b|\bdott\b|\blime\b|ztyq|freenow|\bztm\b|\bmpk\b|\bmpsa\b|automaty uvp|jakdojade|mobilet|skycash|koleje|intercity|\bpkp\b|flixbus|wizz ?air|ryanair|\bm st( warsz\w*)?$|karta miejska/], ['paliwo', /\borlen\b|\bcircle k\b|\bshell\b|\bmoya\b|\bamic\b|\bbp\b/], ['rozrywka', /\blegia\b|lech poznan|\bwidzew\b|wisla krakow|gornik zabrze|jagiellonia|pogon szczecin|rakow czest|cracovia|ekstraklas|lockme|escape|electronic arts|board ?game|\bbga\b|canal\b|storytel|playstation|nintendo|disney|hbo|multikin|cinema|helios|finat|bilet|steam|teatr|netflix|spotify/], ['gry planszowe', /\brebel|planszow/], ['książki', /empik|ksiegar|bonito|swiat ?ksiaz|taniaksiazka|tantis/], ['elektronika', /samsung|media expert|rtv euro|sharkninja|x ?kom|morele|komputronik/], ['przesyłki', /furgonetk|inpost|\bdpd\b|\bdhl\b|poczta polska/], ['ubrania i dodatki', /wksklep|\bwk dzik|\b8a pl|asics|puccini|medicine|zalando|reserved|zara|\bh ?&? ?m\b|house|cropp|sinsay|mohito|4f|adidas|nike|ccc|eobuwie|modivo|answear|deichmann|vinted|decathlon/], ['chemia i kosmetyki', /rossmann|hebe|sephora|douglas|notino|drogeri|flaconi|ezebra/], ['zdrowie i suplementy', /aptek|ostrovit|gemini|doz\b|klinik|przychodn|zzoz|dentyst|stomatolog|szpital|lekarsk|medicover|luxmed|lux med/], ['zwierzęta', /zooplus|zooart|maxi ?zoo|kakadu|grooming/], ['dom i ogród', /ikea|castorama|leroy|\bobi\b|jysk|pepco/]], PACZ = /kurier|paczkomat|nadani[ea] (paczk|przesyl)/, SERV = /akcyz|\benergi[ai]\b|dystrybuc|abonament|internet(?!ow)|oplat[ay]/, HOB = new Set(['inne', 'gry i hobby', 'książki', 'gry planszowe', 'rozrywka', 'hobby i zabawki']), MTAIL = /^(kod rabat|rabat|znizk|dostaw|przesylk|wysylk|nieodczytana)/, CAN = /^(butelka|puszka) \d+ ?ml$/i;
function mailK(n, shop) {
  const t = Insights.fold(n); if (/\brekawy? kompres|koszul|jeans|\bchino|sukienk|marynark|sweter/.test(t)) return 'ubrania i dodatki'; if (/energy gel/.test(t)) return 'zdrowie i suplementy'; if (/szklank|pill box/.test(t)) return 'dom i ogród'; if (PACZ.test(t)) return 'przesyłki'; if (SERV.test(t)) return 'rachunki';
  return Slownik.net(n) || MSHOP.find(q => q[1].test(Insights.fold(shop || '')))?.[0] || '';
}
const mailC = (k, n) => (k === 'zdrowie i suplementy' && (/energy gel/i.test(n) || SUPL.test(Insights.fold(n))) && rcCats().find(c => /suplem/.test(Insights.fold(c.name)))?.id) || (k && kCat(k)) || webOther();
// poprawia rodzaj i kategorię linii; c to dotychczasowa kategoria ('' albo 'poza' = poza planem)
function mailL(l, shop, c) {
  if (/^kaucja/i.test(l.n)) return { ...l, c }; if (CAN.test(l.n)) return { ...l, n: 'Kaucja: ' + l.n.toLowerCase(), c }; if (MTAIL.test(Insights.fold(l.n)) || l.rest) return { ...l, c, tail: 1 };
  // nazwa znana słownikowi wygrywa; sklep podpowiada tylko tam, gdzie rodzaju jeszcze nie ma
  const o = l.k || 'inne', nn = HOB.has(o) && Slownik.net(l.n), k = !HOB.has(o) ? o : o === 'inne' || o === 'gry i hobby' ? mailK(l.n, shop) || (o === 'inne' ? o : 'hobby i zabawki') : HOB.has(nn) ? nn : o, out = !c || c === 'poza';
  return { ...l, k, c: !l.w && (netBad(c, l.n, shop) || out && k !== 'inne' && k !== 'rachunki') ? mailC(k, l.n) : c };
}
function mailAll(L, shop) { const Q = L.map(l => mailL(l, shop, l.c)); Q.forEach((q, i) => { if (!q.tail) return; const top = Q.filter((z, j) => !z.tail && (L[j].c || '') === (L[i].c || '')).sort((a, b) => b.a - a.a)[0] || Q.filter(z => !z.tail).sort((a, b) => b.a - a.a)[0]; if (top) { q.c = top.c; q.k = top.k; } }); return Q.map(({ tail, ...q }) => q); }
const isMail = x => /^(fv|gm):/.test(x.xid || '') && x.it?.length && !WEB.test(x.shop || '') && !Bank.food(x.shop || '');
const mailWants = x => isMail(x) && !x.pr && mailAll(x.it.map(l => ({ ...l, c: x.cat })), x.shop).filter((q, i) => q.n !== x.it[i].n || q.k !== (x.it[i].k || 'inne') || q.c !== x.cat && !(q.c === 'poza' && !x.cat)).length;
const oldHob = l => l.w && l.k === 'gry i hobby', webHob = x => isWeb(x) ? x.it.filter(oldHob).length : 0;
const netWeb = x => isWeb(x) && !x.pr && x.full == null && netBad(x.cat, x.it.map(l => l.n).join(' '));
const isWeb = x => WEB.test(x.shop || '') && /^(allegro|amazon|al|gm):/.test(x.xid || '') && x.it?.length;
const WX = {}, webTodo = () => { if (WX.a !== S.tx || WX.b !== S.settings || WX.c !== S.streams) { WX.a = S.tx; WX.b = S.settings; WX.c = S.streams; WX.n = sum(allTx(), x => isWeb(x) && x.full == null && !x.pr ? x.it.filter(l => !l.w).length || (netWeb(x) ? 1 : 0) : 0) + sum(allTx(), x => (mailWants(x) || 0) + webHob(x)) + ordTodo(); } return WX.n; };
// zamówienia zapisane wcześniej: porządkuję tylko to, co leży w domyślnej kategorii 
function webFix(s) {
  const ids = new Set(); for (const m in s.tx) for (const x of s.tx[m]) ids.add(x.id);
  // nowa część dostaje numer, którego nikt jeszcze nie ma
  const nid = (P, i) => { if (P[i]) return P[i].id; let n = i; while (ids.has(P[0].id + 'w' + n)) n++; ids.add(P[0].id + 'w' + n); return P[0].id + 'w' + n; };
  const def = rcDef(), G = {}; let moved = 0; for (const m in s.tx) for (const x of s.tx[m]) if (isWeb(x)) (G[gKey(x)] ||= { m, P: [] }).P.push(x);
  for (const k in G) {
    const { m, P } = G[k]; if (P.some(x => x.full != null || x.pr || x.fx) || P.some(x => !s.tx[m].includes(x)) || P.every(x => x.it.every(l => l.w))) continue;
    const L = P.flatMap(x => x.it.map(l => { const w = webOf(l.n), hold = x.cat !== def || l.s && !w, y = { ...l, w: 1, k: w?.k || l.k }; if (w) y.s = 1; return { y, a: l.a, n: l.n, was: x.cat, c: hold ? x.cat : w ? w.c : webOther() }; }));
    webTail(L, (l, top) => { l.c = top.c; l.y.k = top.y.k; }); const by = {}; for (const l of L) { if (l.c === 'poza') l.c = ''; if (l.c !== l.was) moved++; (by[l.c] ||= []).push(l.y); }
    const h = P.find(x => x.zs), { za, zw, zs, ...x0 } = P[0], N = Object.keys(by).map((c, i) => ({ ...x0, id: nid(P, i), cat: c, amt: R.r2(sum(by[c], l => l.a)), it: by[c] }));
    const i = s.tx[m].indexOf(P[0]); s.tx[m] = s.tx[m].filter(x => !P.includes(x)); s.tx[m].splice(i, 0, ...N); if (h) { N[0].zs = h.zs; zApply(s, k); }
  }
  for (const m in s.tx) for (const x of s.tx[m]) if (webHob(x)) x.it = x.it.map(l => oldHob(l) ? { ...l, k: Slownik.net(l.n) || 'hobby i zabawki' } : l);
  for (const m in s.tx) for (const x of s.tx[m]) if (netWeb(x)) { const w = webOf(x.it[0].n); x.cat = w ? w.c : webOther(); if (x.cat === 'poza') x.cat = ''; moved++; }
  // rachunki z maili: części po zwrocie albo podziale zostają na miejscu, zmieniam im tylko rodzaj
  const F = {}; for (const m in s.tx) for (const x of s.tx[m]) if (isMail(x)) (F[gKey(x)] ||= { m, P: [] }).P.push(x);
  for (const k in F) {
    const { m, P } = F[k]; if (!P.some(mailWants) || P.some(x => !s.tx[m].includes(x))) continue; const Q = P.map(x => mailAll(x.it.map(l => ({ ...l, c: x.cat })), x.shop)), clean = ({ c, ...l }) => ({ ...l, w: 1, s: 1 }), cat = c => c === 'poza' ? '' : c;
    if (P.some(x => x.full != null || x.zs || x.bid || x.fx)) { P.forEach((x, i) => { x.it = Q[i].map(clean); const C = [...new Set(Q[i].map(q => cat(q.c)))]; if (C.length === 1 && C[0] !== x.cat) { x.cat = C[0]; moved++; } }); continue; }
    const by = {}; Q.forEach((L, i) => L.forEach(l => { const c = cat(l.c); if (c !== P[i].cat) moved++; (by[c] ||= []).push(clean(l)); }));
    if (Object.values(by).some(L => sum(L, l => l.a) < 0)) continue;
    const N = Object.keys(by).map((c, i) => ({ ...P[0], id: nid(P, i), cat: c, amt: R.r2(sum(by[c], l => l.a)), it: by[c] })), i = s.tx[m].indexOf(P[0]); s.tx[m] = s.tx[m].filter(x => !P.includes(x)); s.tx[m].splice(i, 0, ...N);
  }
  return moved;
}

const webLine = () => (n => n ? `<div class="ib"><span><b>${n} ${plur(n, 'produkt', 'produkty', 'produktów')} do ułożenia</b><small>z zakupów przez internet, bez Gemini</small></span>${act('webfix', 'Uporządkuj')}</div>` : '')(webTodo());

// ---------- obce waluty ----------
// Kurs średni NBP z dnia zakupu, w zapasie kurs EBC. Na zewnątrz idzie tylko waluta i data.
const CURS = ['EUR', 'USD', 'GBP', 'CZK', 'CHF', 'SEK', 'NOK', 'DKK', 'HUF', 'RON', 'BGN', 'TRY', 'UAH', 'JPY', 'CNY', 'CAD', 'AUD', 'THB', 'ISK', 'ILS', 'KRW'], FXR = {};
async function fxRate(c, d) {
  const now = iso(), day = d && d <= now ? d : now, key = c + day; if (FXR[key]) return FXR[key]; const get = async u => { const k = new AbortController(), t = setTimeout(() => k.abort(), 9000); try { const r = await fetch(u, { signal: k.signal, referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw 0; return await r.json(); } finally { clearTimeout(t); } };
  for (const f of [async () => (await get(`https://api.nbp.pl/api/exchangerates/rates/a/${c.toLowerCase()}/${addD(day, -10)}/${day}/?format=json`)).rates.at(-1).mid, async () => (await get(`https://api.frankfurter.dev/v1/${day}?base=${c}&symbols=PLN`)).rates.PLN, async () => (await get(`https://api.nbp.pl/api/exchangerates/rates/b/${c.toLowerCase()}/${addD(day, -14)}/${day}/?format=json`)).rates.at(-1).mid])
    try { const r = +await f(); if (r > 0) return FXR[key] = r; } catch (e) { /* następne źródło */ }
  throw { code: 'fx', say: `Nie mogę pobrać kursu ${c}. Spróbuj jeszcze raz, gdy będzie internet.` };
}
const fxSay = f => `${fxT(f)} po ${f.r.toFixed(f.r < .1 ? 4 : 2).replace('.', ',')} zł${f.e ? '. To kurs średni, z wyciągu wezmę kwotę pobraną przez bank' : ''}.`;
const isCur = c => /^[A-Z]{3}$/.test(c || '') && c !== 'PLN';
// kwota w złotych, a pozycje przeliczone tak, żeby nadal dawały sumę
const fxFit = (L, k, total) => { if (!L.length) return; for (const l of L) l.a = R.r2(l.a * k); const e = R.r2(total - sum(L, l => l.a)); if (e) { const t = L.reduce((p, q) => q.a > p.a ? q : p); t.a = R.r2(t.a + e); } };
function fxRec(d, c, r) { const a = d.total; d.total = R.r2(a * r); const all = Math.abs(sum(d.lines, l => l.a) - a) < .005; if (all) fxFit(d.lines, r, d.total); else d.lines.forEach(l => { l.a = R.r2(l.a * r); }); return { c, a, r, e: 1 }; }
const fxScale = (q, total) => { q.rt ??= q.total; fxFit(q.lines, total / q.total, total); if (q.ref) for (const k of ['a', 'w']) if (q.ref[k]) q.ref[k] = R.r2(q.ref[k] * total / q.total); q.total = total; const { e, ...f } = q.fx; q.fx = { ...f, r: total / f.a }; };
const fxT = f => f ? `${nf2.format(f.a)} ${f.c}` : '', fxG = P => { const f = P.find(x => x.fx)?.fx; return f ? { ...f, a: R.r2(sum(P, x => x.fx?.a || 0)) } : null; };
// płatność z banku mówi, ile naprawdę pobrali: ta sama kwota w walucie albo złotówki blisko kursu
const fxHit = (f, sumPLN, o) => !!f?.e && (o.fx ? o.fx.c === f.c && Math.abs(o.fx.a - f.a) < .005 : Math.abs(o.amt / sumPLN - 1) <= .07);
function fxSet(s, k, total) {
  const P = zParts(s, k), g = x => x.za == null ? gross(x) : x.full ?? x.za, was = R.r2(sum(P, g)); if (!P.length || !(was > 0)) return; const f = total / was, h = P.find(x => x.zs); let left = total;
  P.forEach((x, i) => { const g0 = g(x), my = (x.za ?? x.amt) / (g0 || 1); delete x.za; delete x.zw; delete x.zf; const n = i === P.length - 1 ? R.r2(left) : R.r2(g0 * f); left -= n; x.amt = R.r2(n * my); if (x.full != null) x.full = n; if (x.back) x.back = R.r2(x.back * f); fxFit(x.it || [], f, n); if (x.fx) { const { e, ...q } = x.fx; x.fx = { ...q, r: n / q.a }; } });
  if (h) { const z = h.zs; for (const q of ['o', 'w', 'r']) if (z[q]) z[q] = R.r2(z[q] * f); if (z.m) z.m = z.m.map(v => R.r2(v * f)); zApply(s, k); }
}
// zapisane paragony z produktami, których nikt jeszcze nie rozpoznał
const tidyL = l => !l.s && !SYSL.test(l.n) && (!l.k || l.k === 'inne') && !/^(kaucja|zakupy$|nieodczytana)/i.test(l.n) && !Slownik.nameless(l.n) && !rcFood(l.n) && !rcKnown(l.n);
const tidyG = () => { const G = {}; for (const m in S.tx) for (const x of S.tx[m]) if (x.it?.some(tidyL)) (G[x.rid || x.id] ||= []).push(x); return G; };
// wpis zapamiętany bez AI i bez Twojej zmiany (surowa nazwa, domyślna kategoria) niczego nie mówi o produkcie
const rcWeak = (q, n) => !q.s && (q.k || 'inne') === 'inne' && q.c === rcDef() && (q.ps?.[Insights.fold(n)] ?? n) === n;
const RI = {}, ruleOf = n => { if (RI.a !== S.rules) { RI.a = S.rules; RI.m = new Map(S.rules.map(z => [z.n, z])); } return RI.m.get(R.norm(n)); };
const rcKnown = n => { const q = ruleOf(n); return !!q?.ps?.[Insights.fold(n)] && !rcWeak(q, n); };
// limit Gemini: zapamiętuję, kiedy się skończył, i przy następnym otwarciu po kilku godzinach kończę sam
const AIGAP = 4 * 36e5, aiLim = e => { if (e?.code === 'rate_limited') LS('fin-ai-lim', Date.now()); else if (!e) LS('fin-ai-lim', null); };
function aiRest() { if (!FIN || !ai || empty || ui.tidy || document.hidden || Date.now() - Math.max(LS('fin-ai-lim') || 0, LS('fin-ai-try') || 0) < AIGAP) return; const a = rcTodo(); if (!a && !prodTodo().length) return; LS('fin-ai-try', Date.now()); (a ? A.tidy : A.sorts)({ auto: 1 }); }
let rcRun = false;
async function rcRead() {
  if (rcRun) return; rcRun = true;
  for (let r; r = ui.rc.find(q => q.st === 'wait');) {
    r.st = 'work'; render();
    try { const z = await rcOne(RF[r.id]); if (z.zw) { ui.rz.push({ ...z.zw, id: r.id, gm: r.gm }); ui.rc = ui.rc.filter(q => q !== r); } else Object.assign(r, z, { st: 'ok' }); } catch (e) { r.st = 'err'; r.msg = e?.say || RCERR[e?.code] || 'Nie udało się odczytać. Spróbuj jeszcze raz.'; }
    render();
  }
  rcRun = false;
}
// ---------- powtórki ----------
// dwa różne numery ze sklepu albo dwie osobne operacje w banku to na pewno dwa zakupy
const PAYW = /^(p[łl]atno[śs][ćc]|inpost|przelewy ?24|p24|payu|paypro|tpay|paypal|blik|dotpay|autopay|blue media|sklep internetowy|stripe|idopay)/i;
const DU = {}, dupPairs = () => {
  if (DU.tx === S.tx && DU.no === S.settings.nodup) return DU.v; const G = {}, no = new Set(S.settings.nodup || []), out = [];
  for (const m in S.tx) for (const x of S.tx[m]) { const g = G[gKey(x)] ||= { k: gKey(x), sum: 0, d: x.d, shop: x.shop || x.note || '', n: 0, rid: x.rid, xid: x.xid, gm: x.gm, bid: '', L: '', z: 0, sh: 0 }; g.L += (x.it || []).map(l => l.n + l.a).sort().join(); if (x.zs || x.zw) g.z = 1; if (x.full != null || x.rb?.length) g.sh = 1; g.sum = R.r2(g.sum + gross(x)); g.n += x.it?.length || 0; g.bid ||= x.bid || ''; }
  const by = {}; for (const g of Object.values(G)) if (g.sum > 0) (by[g.sum] ||= []).push(g);
  for (const L of Object.values(by)) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], n = dd(a.d, b.d); const web = WEB.test(a.shop) && a.xid && b.xid && a.xid.split(':')[0] === b.xid.split(':')[0] && a.L && a.L === b.L && !a.z && !b.z && !n; if (a.xid && b.xid && !web || a.bid && b.bid) continue; if (a.shop && b.shop ? !zNear(a, b.shop) : n) continue;
    const bank = a.bid && !a.rid && b.rid || b.bid && !b.rid && a.rid; if (n > (bank ? a.gm || b.gm ? 21 : 3 : 0)) continue; const id = [a.k, b.k].sort().join('~'); if (!no.has(id)) out.push({ id, a, b });
  }
  // rachunek z maila bez płatności, a obok płatność przez pośrednika albo bez nazwy sklepu
  const V = Object.values(G).filter(g => g.sum > 0 && !g.z && !g.sh), PW = V.filter(g => g.bid && !g.rid && PAYW.test(g.shop)); if (PW.length) for (const a of V) if (a.rid && !a.bid && /^fv:/.test(a.xid || '')) for (const b of PW) { const n = Math.round((Date.parse(b.d) - Date.parse(a.d)) / 864e5), id = [a.k, b.k].sort().join('~'); if (n >= -2 && n <= 3 && b.sum >= a.sum * .8 && b.sum <= a.sum * 1.02 + .01 && !no.has(id) && !out.some(q => q.id === id)) out.push({ id, a, b, pay: 1 }); }
  // ten sam sklep internetowy, a płatność wyższa: dostawa albo produkt, którego nie ma na rachunku
  const HB = V.filter(g => g.bid && !g.rid); for (const a of V) if (a.rid && !a.bid && /^(allegro|amazon|al|fv):/.test(a.xid || '')) { const C = HB.filter(b => b.d >= a.d && dd(a.d, b.d) <= 4 && b.sum > a.sum && b.sum <= a.sum * 1.25 + 5 && zNear(a, b.shop)); if (C.length === 1) { const b = C[0], id = [a.k, b.k].sort().join('~'); if (!no.has(id) && !out.some(q => q.id === id || q.pay && (q.a === a || q.b === b))) out.push({ id, a, b, pay: 1 }); } }
  return Object.assign(DU, { tx: S.tx, no: S.settings.nodup, v: out }).v;
};
// ten sam rachunek drugi raz, tylko z innego źródła: zdjęcie i e-paragon, wpis ręczny i paragon
function rcNear(q) {
  const names = L => L.map(l => Insights.fold(l.n)).sort().join('|'), same = (d, shop, L) => (!shop || !q.shop || shop === 'Sklep' || q.shop === 'Sklep' || zNear({ shop }, q.shop)) && (d === q.d || dd(d, q.d) <= 3 && L.length > 1 && names(L) === names(q.lines));
  const r = ui.rc.find(z => z !== q && z.st === 'ok' && !(z.x && q.x) && Math.abs(z.total - q.total) < .005 && ui.rc.indexOf(z) < ui.rc.indexOf(q) && same(z.d, z.shop, z.lines)); if (r) return r;
  const G = {}; for (const x of allTx()) if (!(x.bid && !x.rid) && !(q.x && x.xid) && dd(x.d, q.d) <= 3) { const g = G[gKey(x)] ||= { shop: x.shop || x.note || '', d: x.d, total: 0, L: [] }; g.total += gross(x); g.L.push(...(x.it || [])); }
  return Object.values(G).find(g => Math.abs(g.total - q.total) < .005 && same(g.d, g.shop, g.L));
}
const rcTwin = q => q.gm || q.on ? mailTwin(q) : rcNear(q);
// ---------- Gmail ----------
const mailSay = e => e?.say || aiErr(e), mailSeen = () => new Set(S.settings.gm || []);
async function mailList() {
  const q = ui.mail; q.st = 'load'; q.err = null; render();
  try {
    q.box = String((await FIN.mail.get('profile')).emailAddress || '');
    const L = [], ids = new Set();
    for (const k of ['allegro', 'zw', 'fv']) {
      const M1 = []; let pg = '', qq = Mail.Q[k]; do { const r = await FIN.mail.get('messages?' + new URLSearchParams({ maxResults: 100, q: `${qq} newer_than:${q.days}d`, ...(pg.trim() ? { pageToken: pg } : {}) })); for (const m of r.messages || []) if (!ids.has(m.id)) { ids.add(m.id); M1.push(m); } pg = r.nextPageToken || ''; if (k === 'allegro' && !M1.length && qq !== Mail.Q.allegro2) { qq = Mail.Q.allegro2; pg = ' '; } } while (pg && M1.length < 200); if (pg) q.more = true;
      for (let i = 0; i < M1.length; i += 8) { L.push(...(await Promise.all(M1.slice(i, i + 8).map(m => FIN.mail.get(`messages/${encodeURIComponent(m.id)}?format=full&fields=${encodeURIComponent(Mail.FIELDS)}`)))).map(m => Mail.item(m, /@([\w-]+\.)*allegro\.pl\b/i.test(m.payload?.headers?.find(h => h.name.toLowerCase() === 'from')?.value || '') ? 'allegro' : k))); q.n = L.length; if (i % 40 === 0) render(); }
    }
    const seen = mailSeen(); q.L = L.sort((a, b) => a.d < b.d ? 1 : -1).map(m => { if (Mail.back(m.s) != null && (m.kind !== 'fv' || !Mail.rate(m.s, m.n))) return { ...m, kind: 'zw', r: '', seen: seen.has(m.id), buy: Mail.back(m.s) }; if (m.kind === 'zw') m.kind = 'fv'; const r = m.kind === 'fv' ? Mail.rate(m.s, m.n) : ''; return { ...m, r, seen: seen.has(m.id), buy: m.kind === 'fv' ? !!r : Mail.buy(m.s) }; }); q.L.forEach(m => { m.on = m.buy && !m.seen; }); q.st = 'ok';
  } catch (e) { q.st = 'err'; q.err = mailSay(e); q.url = e?.url; q.old = e?.code === 'gmold'; }
  render();
}
async function mailOne({ id, kind }) {
  const m = await FIN.mail.get('messages/' + encodeURIComponent(id) + '?format=full'), now = iso(), it = Mail.item(m, kind), cats = [...rcCats()], ids = new Set(cats.map(c => c.id)); let text = '', images = null, mb = false;
  if (kind === 'fv') {
    const p = Mail.pdfs(m).find(z => z.id && !z.no && z.size < 12e6), bt = Mail.body(m); mb = !p?.y && Mail.amount(bt); if (mb) text = Mail.redact(bt); else { if (!p) throw { say: 'Nie ma tu faktury ani kwoty.' };
    const a = await FIN.mail.get(`messages/${encodeURIComponent(id)}/attachments/${encodeURIComponent(p.id)}`), z = await R.pdf(new File([Mail.bytes(a.data)], p.n, { type: 'application/pdf' }), Math.min(aiImg || 1, 4)); text = Mail.redact(z.text || ''); images = text ? null : z.images; if (text && !Mail.amount(text)) throw { say: 'Ten załącznik to nie faktura. Nic nie wysłałem do Gemini.' }; }
  } else text = Mail.redact(Mail.body(m));
  if (!text && !images) throw { say: 'Ta wiadomość jest pusta.' };
  if (kind === 'zw') {
    const z = Mail.gave(await aiDo(Mail.askBack(text.slice(0, 14000), it.d), { deep: true })); if (!z) throw { say: 'Nie ma tu kwoty zwrotu.' }; const F = isCur(z.cur) && Object.values(allTx().filter(x => x.fx?.c === z.cur && x.d <= it.d && dd(x.d, it.d) <= 120).reduce((o, x) => ((o[gKey(x)] ||= []).push(x), o), {})).filter(P => fxG(P).a >= z.a - .005 && zNear({ shop: txName(P[0]) }, z.shop || it.f)); if (isCur(z.cur)) z.a = R.r2(z.a * (F.length === 1 ? F[0][0].fx.r : await fxRate(z.cur, it.d)));
    const g = F?.length === 1 ? { k: gKey(F[0][0]) } : zGuess(it.d, z.a, z.shop || it.f, z.order); return { zw: { src: 'm', shop: z.shop || it.f, d: it.d, a: z.done ? z.a : 0, w: z.done ? 0 : z.a, k: g?.k || '' } };
  }
  const j = await aiDo(aiNote() + Mail.ask(mb ? 'mail' : kind, cats, R.KINDS, text.slice(0, 14000), it.d), images ? { images } : { deep: true }), o = Mail.meta(j), d = R.clean(j, now);
  if (o.typ === 'inne' || !d) throw { say: 'To nie wygląda na zakup.' };
  const by = Mail.fold(o.buyer); if (by && S.contracts.some(k => k.name.length > 2 && by.includes(Mail.fold(k.name)))) throw { say: 'To Twoja faktura dla klienta, a nie wydatek.' };
  if (kind === 'allegro') d.shop = 'Allegro'; else d.shop ||= o.seller || it.f; d.date ||= it.d;
  for (const l of d.lines) { if (!ids.has(l.c)) l.c = 'poza'; l.s = 1; }
  if (kind !== 'allegro' && !Bank.food(d.shop)) { d.lines = mailAll(d.lines, d.shop).map(l => ({ ...l, w: 1 })); kanonAll(d.lines, { shop: d.shop, mail: 1 }).forEach((q, i) => Object.assign(d.lines[i], { k: q.k, c: q.c || 'poza' })); }
  else if (kind === 'allegro') { kanonAll(d.lines, { shop: d.shop, web: 1 }).forEach((q, i) => Object.assign(d.lines[i], { k: q.k, c: q.c || 'poza', w: 1 })); }
  const rest = R.r2(d.total - sum(d.lines, l => l.a)); if (Math.abs(rest) >= .01) d.lines.push({ n: d.lines.length ? 'Nieodczytana różnica' : it.s.slice(0, 80), a: rest, c: d.lines[0]?.c || 'poza', k: 'inne', rest: true });
  const fx = isCur(o.cur) ? fxRec(d, o.cur, await fxRate(o.cur, d.date)) : null;
  return { ...(fx ? { fx } : {}), shop: d.shop, d: d.date, total: d.total, lines: d.lines, rest: d.lines.length > 1 ? Math.abs(rest) : 0, x: o.order ? `${kind === 'allegro' ? 'al' : 'fv'}:${Mail.fold(d.shop).replace(/\W/g, '').slice(0, 20)}:${o.order}` : 'gm:' + id };
}
// ---------- czy to ten sam zakup i czy ta płatność do niego pasuje ----------
// ile dni po paragonie bank zaksięgował płatność: Alior od razu, ZEN po 2-4 dniach, nigdy wcześniej; przy wpisach ręcznych data bywa przybliżona
const lagFit = (z, d) => { const n = dayN(z.d, d), k = Math.abs(n); return (z.rid || z.lines) && !z.gm && !z.on ? n >= -1 && n <= 5 ? k : null : k <= 3 ? k : null; };
// ta sama kwota w tym samym sklepie kilka dni z rzędu: najpierw łączę najbliższe daty, więc każda płatność trafia do swojego paragonu
const nearPairs = (A1, B1, fit) => { const L = [], P = new Map(), u = new Set(); for (const a of A1) for (const b of B1) { const n = fit(a, b); if (n != null) L.push([n, a, b]); } for (const [, a, b] of L.sort((p, q) => p[0] - q[0])) if (!P.has(a) && !u.has(b)) { P.set(a, b); u.add(b); } return P; };
// zamówienie i faktura na tę samą kwotę to nie zawsze ten sam zakup: gdy oba mają listy produktów, musi się zgadzać choć jedna cena albo nazwa
const sameBuy = (A1, B1) => { const f = L => (L || []).filter(l => l.a > 0 && !l.rest && !EXTRA.test(l.n) && !SYSL.test(l.n)), a = f(A1), b = f(B1), w = L => new Set(L.flatMap(l => Insights.fold(l.n).split(' ').filter(z => z.length > 4).map(z => z.slice(0, 6)))); if (a.length < 2 || b.length < 2 || a.some(x => b.some(y => Math.abs(x.a - y.a) < .015))) return true; const q = w(b); return [...w(a)].some(z => q.has(z)); };
// bank podaje czasem operatora płatności zamiast sklepu; przelew do osoby albo zakupy w Żabce nie są jednak zapłatą za fakturę tylko dlatego, że kwota jest ta sama
const PAYP = /payu|paypro|przelewy ?24|\bp24\b|autopay|blue ?media|\btpay\b|dotpay|paypal|klarna|stripe|adyen|imoje|cashbill|hotpay|idopay|bluecash|platnosc|internec/, COD = /\bgls\b|\bdpd\b|\bdhl\b|\bups\b|fedex|inpost|paczkomat|poczta pol|furgonetka/; // kurier pobiera całą kwotę przy odbiorze
const payFits = (shop, nm, a) => !nm || zNear({ shop: shop || '' }, nm) || zNear({ shop: nm }, shop || '') || PAYP.test(Bank.fold(nm)) || a >= 40 && COD.test(Bank.fold(nm)) || !/^Przelew na telefon/.test(nm) && !person(nm) && !Bank.food(nm) && !plc(nm) && sureAmt(a);
// ta sama kwota gdzie indziej: płatność z banku ustępuje fakturze, a drugi mail o tym samym zakupie tylko zaznaczam
const mailBank = (s, q, no) => {
  const L = [], P = [], F1 = [], from = (x, n, max) => x.bid && !x.rid && !x.it?.length && !no?.has(x) && n >= -3 && n <= max;
  for (const m in s.tx) s.tx[m].forEach((x, i) => { const n = dayN(q.d, x.d), z = [m, i, x]; if (q.on && from(x, n, 30) && gross(x) < q.total && zNear({ shop: q.shop }, x.shop)) P.push(z); if (from(x, n, 21) && Math.abs(gross(x) - q.total) < .005 && payFits(q.shop, x.shop, q.total)) L.push([z, Math.abs(n)]); if (q.fx?.e && from(x, n, 21) && zNear({ shop: q.shop }, x.shop) && fxHit(q.fx, q.total, { amt: gross(x), fx: x.fx })) F1.push(z); });
  const N = L.filter(([z]) => zNear({ shop: q.shop }, z[2].shop)).sort((a, b) => a[1] - b[1]); if (N.length && (q.on || N.length === 1)) return N[0][0]; if (L.length === 1) return L[0][0]; if (L.length) return null; if (F1.length === 1) return F1[0];
  const c = zSum(P, q.total, z => gross(z[2])); return c ? [...c[0], c.slice(1)] : null;
};
const mailTwin = q => {
  const cnt = z => z.lines.filter(l => !l.rest).length, best = (z, y) => !z.gm || z.sure || cnt(z) > cnt(y) || cnt(z) === cnt(y) && ui.rc.indexOf(z) < ui.rc.indexOf(y), near = d => dd(d, q.d) <= 14;
  const r = ui.rc.find(z => z !== q && z.st === 'ok' && !(z.on && q.on) && Math.abs(z.total - q.total) < .005 && near(z.d) && best(z, q) && sameBuy(z.lines, q.lines)); if (r) return r;
  const G = {}; for (const x of allTx()) if (!(x.bid && !x.rid) && near(x.d) && !(q.on && (x.xid?.split(':')[0] === q.x.split(':')[0] || !x.gm && x.shop && !zNear({ shop: q.shop }, x.shop)))) { const g = G[x.rid || x.id] ||= { k: gKey(x), shop: x.shop || x.note, d: x.d, total: 0, it: [] }; g.total += gross(x); g.it.push(...(x.it || [])); }
  return Object.values(G).find(g => Math.abs(g.total - q.total) < .005 && sameBuy(g.it, q.lines));
};
async function rcOne(f) {
  if (!f) throw { code: 'none' }; if (f.mail) return mailOne(f.mail);
  if (f.rec) return rcSort(R.clean(f.rec, iso()), false, f.got, f.rec.online);
  const cats = [...rcCats(), { id: 'poza', name: 'Poza planem (nie pasuje do żadnej)' }], now = iso();
  // telefon potrafi zapisać JSON jako .txt, więc o rodzaju pliku decyduje zawartość
  const hd = await f.slice(0, 200).text(), isP = hd.startsWith('%PDF'), isT = !isP && (/json|text/i.test(f.type) || /\.(json|txt)$/i.test(f.name) || /^\s*\{/.test(hd));
  let d = null, text = '', images = null;
  const max = Math.min(aiImg || 1, 6);
  if (isT) { text = await f.text(); try { d = R.fiscal(JSON.parse(text)); } catch (e) { d = R.text(text); } }
  else if (isP) { const p = await R.pdf(f, max); text = p.text || ''; images = p.images; if (text) d = R.text(text); }
  // wersja samodzielna: zdjęcie czyta Gemini, a bez klucza, internetu albo limitu samo urządzenie
  if (!d && FIN) {
    let bad = null;
    if (ai) try { if (!isT && !isP) images = await R.image(f, max); const q = R.clean(await ai.json(aiNote() + R.ask(cats, now, images ? '' : text.slice(0, 20000)), images ? { images } : {}), now); if (q) return rcSort(q, true); } catch (e) { bad = e; }
    if (!isT) { if (!text) text = await FIN.ocr(isP ? images : [f]); d = R.text(text) || R.rough(text); }
    if (!d) throw bad || { code: 'noai' };
  }
  if (!d) {
    if (!ai) throw { code: 'noai' };
    if (!isT) {
      if (!isP) { if (!aiImg) throw { code: 'images_unavailable' }; images = await R.image(f, max); }
      if (images && !aiImg) throw { code: 'images_unavailable' };
    }
    d = R.clean(await ai.json(aiNote() + R.ask(cats, now, images ? '' : text.slice(0, 20000)), images ? { images } : {}), now);
    if (!d) throw { code: 'none' };
  } else return rcSort(d);
  return rcSort(d, true);
}
// sklep podaje sumę w euro, a ceny produktów w złotówkach: każdy produkt dostaje swoją część sumy, bez sztucznego „rabatu”
function fxMix(d) {
  const P = d.lines.filter(l => l.a > 0), Z = d.lines.filter(l => l.a < 0 && l.n === 'Rabat'), p = sum(P, l => l.a); if (Z.length !== 1 || !(d.total > 0) || p < d.total * 2.2) return; let left = d.total;
  P.forEach((l, i) => { l.a = i === P.length - 1 ? R.r2(left) : R.r2(l.a / p * d.total); left -= l.a; }); d.lines = d.lines.filter(l => l !== Z[0]);
}
async function rcSort(d, done, got, web) {
  if (!d) throw { code: 'none' }; if (web && isCur(d.cur)) fxMix(d);
  const cats = [...rcCats(), { id: 'poza', name: 'Poza planem (nie pasuje do żadnej)' }], ids = new Set(cats.map(c => c.id)), now = iso(), def = rcDef();
  if (!done) {
    // nazwy, których jeszcze nie znam, rozdziela AI; bez niego trafiają do domyślnej kategorii
    const W = web ? Object.fromEntries(d.lines.map(l => [l.n, webOf(l.n)])) : {}; got ||= await aiSort(d.lines.map(l => l.n).filter(n => !rcKnown(n) && !W[n] && !(web && EXTRA.test(n)))); got = { ...got, ...Object.fromEntries(Object.entries(W).filter(q => q[1])) };
    d.lines.forEach(l => { const q = got[l.n]; if (q) l.s = 1; if (web) l.w = 1; l.c = String(q?.c ?? (web ? webOther() : def)); l.k = R.KINDS.includes(q?.k) ? q.k : l.k || 'inne'; l.r = l.n; if (typeof q?.n === 'string' && q.n.trim()) l.n = q.n.trim().slice(0, 80); });
  }
  for (const l of d.lines) { const q = S.settings.rcLearn && ruleOf(l.r || l.n); if (q && !(l.s && rcWeak(q, l.r || l.n)) && (ids.has(q.c) || q.c === '') && !netBad(q.c, l.r || l.n, d.shop)) { l.ru = 1; l.c = q.c || 'poza'; l.n = q.ps?.[Insights.fold(l.r || l.n)] || l.n; if (q.k && !(l.w && l.s)) l.k = q.k; } if (!ids.has(l.c)) l.c = def; }
  const rest = R.r2(d.total - sum(d.lines, l => l.a)); { const kn = d.lines.map(l => l.ru); kanonAll(d.lines, { shop: d.shop, web }).forEach((q, i) => { const l = d.lines[i]; if (!q.own && !q.tail && kn[i]) return; l.c = q.c || 'poza'; if (web || q.own || ownOf(l.n, d.shop)) l.k = q.k; }); d.lines.forEach(l => { delete l.ru; }); }
  if (Math.abs(rest) >= .01) d.lines.push({ n: d.lines.length ? 'Nieodczytana różnica' : 'Zakupy', a: rest, c: def, k: 'inne', rest: true });
  if (web) webTail(d.lines, (l, top) => { l.c = top.c; l.k = top.k; });
  const fx = isCur(d.cur) ? fxRec(d, d.cur, await fxRate(d.cur, d.date || now)) : null;
  return { shop: d.shop || 'Sklep', d: d.date || now, nod: !d.date, total: d.total, lines: d.lines, rest: Math.abs(fx ? R.r2(rest * fx.r) : rest), ...(fx ? { fx } : {}) };
}
const lastDay = m => m === today() ? iso() : `${m}-${D2(dim(m))}`;
const DATE = (id, v, l, o = {}) => `<input type="date" id="${id}" value="${esc(v || '')}" aria-label="${esc(l)}"${at(o)}>`;

const cell = (i, r) => `<input class="n${i.x.ov?.[r.m] != null ? ' ov' : ''}" inputmode="decimal" autocomplete="off" id="c-${esc(i.id)}-${r.m}" data-c="${esc(i.id)}" data-mm="${r.m}" value="${r.v[i.id] ? nfi.format(Math.round(r.v[i.id] * 100) / 100) : ''}" placeholder="0" aria-label="${esc(i.name)}, ${mn(r.m)}">`;
const lkB2b = () => S.contracts.length && S.streams.some(x => x.link === 'b2b');
// podpowiedzi z opłaconych faktur: z ilu godzin wyszły i jaka stawka do nich pasuje
const avgH = k => { const L = Firm.past(S.firm, k).filter(x => x.h).slice(-3); return L.length ? Math.round(sum(L, x => x.h) / L.length) : null; };
function fvHint(k) {
  const L = Firm.past(S.firm, k); if (!L.length || k.mode === 'mies') return '';
  const g = k.mode === 'godz' && !(Firm.rate(k, L.at(-1).m) > 0) ? Firm.guess(L.map(x => x.net)) : null, u = k.mode === 'godz' ? 'h' : 'dni', a = avgH(k);
  return `<div class="note"><span>Faktury netto: ${L.slice(-4).map(x => `${mn(x.m)} <b>${nf2.format(x.net)}</b>${x.h ? ` (${nfi.format(x.h)} ${u}${x.one ? `, osobno jednorazowa ${n0(x.one)}` : ''})` : x.x ? ' (poza stawką, nie liczę do średniej)' : ''}`).join(', ')}.${g ? ` Pasuje do nich stawka <b>${nfi.format(g)} zł za godzinę</b>.` : ''}</span></div><div class="row">${g ? act('setrate', `Ustaw ${nfi.format(g)} zł`, { 'data-v': k.id, 'data-r': g }) : ''}${a && a !== +k.hours ? act('sethours', `Zwykle ${a} ${u}, średnia z faktur`, { 'data-v': k.id, 'data-h': a }) : ''}</div>`;
}
// kiedy przyjdą pieniądze za miesiąc m: tyle dni po jego końcu, ile wpisano w umowie
const payDay = Firm.payDay;
const payDays = m => S.contracts.filter(k => payDay(k, m) && payRev(k, m) > 0 && !payGot(k, m) && !payOps(k, m).length).map(k => [payDay(k, m), k.name]).sort().map(([d, n]) => `${n} ok. ${dg(d)}`).join(', ');
const rate0 = k => !(k.steps || []).some(q => +q.amt > 0), DEFN = /^Umowa \d+$/;
// miesiące w wierszach, umowy w kolumnach: wpisana liczba to cały miesiąc, puste pole liczy się ze zwykłych godzin
function hoursPanel() {
  const K = S.contracts.filter(k => k.mode !== 'mies'), now = today(); if (!K.length) return '';
  const on = (k, m) => (!k.from || k.from <= m) && (!k.to || m <= k.to), first = K.map(k => k.from || now).sort()[0], pr = M.add(now, -1), a0 = +iso().slice(8) <= 10 && K.some(k => on(k, pr) && !Firm.past(S.firm, k).some(x => x.m === pr && !x.x)) ? pr : now, a = ui.hb || first > a0 ? (first < now ? first : now) : a0, n = M.diff(a, now) + (ui.hn ? 12 : 1) + 1, fm = calc().firm, inv = new Map(K.map(k => [k.id, new Map(Firm.past(S.firm, k).map(x => [x.m, x]))])), un = k => k.mode === 'godz' ? 'h' : 'dni';
  const cellH = (k, m) => { const w = k.hw?.[m], x = inv.get(k.id).get(m); if (!on(k, m)) return '<span class="mut c">–</span>'; if (x && (!x.x || k.mode === 'mies')) return `<span class="c">${x.h ? nfi.format(x.h) + ' ' + un(k) : n0(x.net)}<small>z faktury</small></span>`;
    return `<input class="n" inputmode="decimal" autocomplete="off" id="hw-${esc(k.id)}-${m}" data-hw="${esc(k.id)}" data-m="${m}" value="${w ? nfi.format(w.h) : ''}" placeholder="${nfi.format(Math.round(Firm.qty(k, m)))}" aria-label="${esc(k.name)}, ${mn(m)}: ${k.mode === 'godz' ? 'godziny' : 'dni'}">`.replace(/placeholder="[^"]*"/, s => x ? `placeholder="+ ${n0(x.net)} zł"` : s); };
  const part = K.filter(k => k.hw?.[now] && k.hw[now].d < lastOf(now)), lo = K.some(k => +k.hmin) ? Firm.make({ ...S.firm, safe: true }, S.contracts).get(M.add(now, 1)).net : null, k0 = K.find(k => k.mode === 'godz' && Firm.rate(k, now) > 0 && on(k, M.add(now, 1))), gl = num(keep('goal') || ''), nd = k0 && gl > 0 ? Firm.need(S.firm, S.contracts, k0.id, M.add(now, 1), gl) : null, scan = ai && FIN ? K.filter(k => k.mode === 'godz' && on(k, now)) : [];
  return `<section class="panel hrs"><h2>Godziny</h2><p class="mut">Wpisz, ile wyszło w całym miesiącu. Szara liczba to szacunek, dopóki nic nie wpiszesz.</p>
    <div class="scroll"><div class="hg" style="--k:${K.length}"><span></span>${K.map(k => `<button type="button" class="hn" data-a="dlg" data-v="contract" data-i="${esc(k.id)}"><span>${esc(k.name)}</span><small${rate0(k) ? ' class="bad"' : ''}>${rate0(k) ? 'wpisz stawkę' : `${nfi.format(Firm.rate(k, now) || +k.steps.find(q => +q.amt)?.amt)} zł/${k.mode === 'godz' ? 'h' : 'dzień'}`}</small></button>`).join('')}<span class="r mut">Na rękę</span>
      ${Array.from({ length: n }, (_, i) => M.add(a, i)).map(m => `<b class="hm${m === now ? ' on' : ''}">${ms(m)}</b>${K.map(k => cellH(k, m)).join('')}<span class="r">${n0(fm.get(m).net)}<small>netto ${n0(fm.get(m).rev)}</small></span>`).join('')}</div></div>
    ${part.length ? `<p class="mut">${part.map(k => `${esc(k.name)}: wpisane do ${dg(k.hw[now].d)}, resztę miesiąca doliczam.`).join(' ')}</p>` : ''}
    <div class="row">${first < a0 ? act('hb', ui.hb ? 'Ukryj wcześniejsze' : 'Wcześniejsze miesiące', {}, 'gh') : ''}${act('hn', ui.hn ? 'Ukryj kolejne' : 'Kolejne miesiące', {}, 'gh')}</div>
    <div>${act('fold', `${ui.fold.hx ? '▴' : '▾'} Cel i ostrożne liczenie`, { 'data-v': 'hx', 'aria-expanded': String(!!ui.fold.hx) }, 'gh')}</div>${ui.fold.hx ? `${scan.length ? `<div class="row">${scan.map(k => act('hrs', `Z rozpiski: ${esc(k.name)}`, { 'data-v': k.id, 'data-m': now })).join('')}</div>` : ''}
    ${lo == null ? '<p class="mut">Wpisz w umowie „Najmniej godzin”, a pokażę też wariant ostrożny.</p>' : `<p>W kolejnym miesiącu na rękę: od <b>${zl(lo)}</b> przy najmniejszej liczbie godzin do <b>${zl(Firm.make({ ...S.firm, safe: false }, S.contracts).get(M.add(now, 1)).net)}</b> przy zwykłej.</p><label class="sw">${sw('firm.safe', 'Licz ostrożnie')}W planie licz ostrożnie, z najmniejszą liczbą godzin</label>`}
    ${k0 ? `<div class="form">${F('Ile chcesz mieć na rękę w miesiącu?', `<input class="n" inputmode="decimal" autocomplete="off" id="k-goal" data-keep="goal" data-kr="1" value="${esc(keep('goal'))}" placeholder="np. 15000">`)}</div>${gl > 0 ? `<p>${nd == null ? 'Tego nie da się wypracować nawet w 400 godzin.' : nd <= 0 ? 'Tyle dadzą już pozostałe umowy.' : `Potrzebujesz ok. <b>${nfi.format(nd)} h</b> w umowie ${esc(k0.name)}, czyli ${nfi.format(Math.round(nd / Math.max(1, Firm.workdays(M.add(now, 1))) * 10) / 10)} h na dzień roboczy.`}</p>` : ''}` : ''}` : ''}</section>`;
}
const newFrom = () => { const K = S.contracts; return S.firm.ops.some(o => o.t === 'inv') ? bookNow().who.filter((n, i, L) => !K.some(k => Firm.same(k.name, n)) && L.findIndex(q => Firm.same(q, n)) === i) : []; };
const addK = () => `<div class="row">${newFrom().map(n => act('fromfv', `Umowa: ${esc(n)}`, { 'data-v': n })).join('')}${ai && FIN ? pick('umowa', ui.reading === 'umowa' ? 'Czytam umowę…' : 'Wczytaj umowę (PDF, zdjęcie)') : ''}</div>${ai && FIN ? '<p class="sm mut">Umowa trafia w całości do Google Gemini. Jeśli obowiązuje Cię poufność, wpisz warunki ręcznie.</p>' : ''}`;
const ctxt = k => { const s = (k.steps || []).filter(q => !q.from || q.from <= today()).at(-1) || k.steps?.[0]; return `${nfi.format(s?.amt || 0)} zł ${{ mies: 'na miesiąc', godz: 'za godzinę', dzien: 'za dzień' }[k.mode]}, od: ${ms(k.from)}${k.to ? ', do: ' + ms(k.to) : ''}`; };
// ile miało zostać na koniec miesiąca: od stanu z zamknięcia poprzedniego, bo dzisiejsze salda mają już w sobie wydatki
const planEnd = c => { const h = S.history[M.add(c.start, -1)]?.now, r = c.rows[0]; return h == null ? null : h + r.in - r.out - r.ret; };
const usedSay = r => r.used > .5 ? `<p class="mut">Z tego planu ${zl(r.used)} wydałeś, zanim wpisałeś stan kont ${dg(S.settings.accD)}, więc saldo nie odejmuje tego drugi raz.</p>` : '';
const payName = () => payAccs().map(q => q[0].name).join(', ');
// przy zamykaniu miesiąca: konto na pieniądze, które za ten miesiąc dopiero przyjdą
function payNext(c) {
  const m = c.start, P = S.accounts.filter(Engine.isPay); if (!P.length || !lkB2b() || P.some(a => +a.amt > .5 && Engine.payMonth(a, m) === m)) return null;
  const def = Math.max(0, Math.floor(sum(S.contracts.filter(k => payRev(k, m) > 0 && !payGot(k, m) && !payOps(k, m).length), k => payNet(k, m)) / 10) * 10), t = String(ui.cpay ?? '');
  return { name: 'Wypłata ' + mn(m).toLowerCase(), old: P.find(a => !(+a.amt > .5))?.id || '', def, v: t.trim() ? Math.max(0, num(t) || 0) : def };
}
function describe(x) {
  if (x.link === 'jar') return 'z zakładki Skarbonki';
  if (x.link === 'b2b') { const m = calc().payM; return `z zakładki Firma${m ? ', na rękę po ZUS i podatku' : ''}`; }
  if (x.link === 'supl') return 'z zakładki Suplementy';
  const st = (x.steps || []).slice().sort((a, b) => a.from < b.from ? -1 : 1), now = today();
  const i = st.findLastIndex(q => !q.from || q.from <= now), cur = st[Math.max(0, i)], nx = st[Math.max(0, i) + 1], k = x.months?.length || 0;
  if (!cur || !st.some(q => +q.amt)) return Object.keys(x.ov || {}).length ? 'tylko wybrane miesiące' : 'brak wpłat';
  return `${nfi.format(cur.amt)}${k ? ' w: ' + x.months.map(m => MS[m - 1]).join(', ') : ' co miesiąc'}${x.loan ? ', od pierwszej raty' : cur.from > now ? ', od: ' + ms(cur.from) : ''}${nx ? `, potem ${nfi.format(nx.amt)} od: ${ms(nx.from)}` : ''}${x.to ? ', do: ' + ms(x.to) : ''}`;
}
const steps = (p, x, key = 'steps', unit = 'zł') => `<div class="list steps">${(x[key] || []).map((st, i) => `<div class="li">${mf(`${p}.${key}.${i}.from`, 'Od kiedy', 'od początku')}${inp(`${p}.${key}.${i}.amt`, { l: 'Kwota' })}${act('delstep', '✕', { 'data-p': `${p}.${key}`, 'data-i': i, 'aria-label': 'Usuń próg', disabled: x[key].length < 2 }, 'gh ic')}</div>`).join('')}</div><div>${act('addstep', unit === '%' ? 'Dodaj zmianę stopy' : 'Dodaj zmianę kwoty', { 'data-p': `${p}.${key}` })}</div>`;
const own = (p, x) => { const o = Object.entries(x.ov || {}).sort(); return o.length ? `<div class="f"><span>Wpisane tylko na jeden miesiąc</span><div class="chips">${o.map(([m, v]) => act('delov', `${ms(m)}: ${nfi.format(v)} ✕`, { 'data-p': p + '.ov', 'data-v': m, title: 'Usuń wpis' })).join('')}</div></div>` : ''; };

// ---------- okna ----------
const dh = t => `<div class="dh"><h2>${t}</h2>${act('close', '✕', { 'aria-label': 'Zamknij' }, 'ic')}</div>`;
const D = {
  month({ m }, c) {
    const r = c.byM[m]; if (!r) return '';
    const line = i => `<div class="mi"><label for="c-${esc(i.id)}-${m}">${esc(i.name)}${i.x?.ov?.[m] != null ? ' <span class="sm mut">(tylko ten miesiąc)</span>' : ''}</label>${i.edit ? cell(i, r) : `<span class="r" style="padding-right:12px">${n0(r.v[i.id])}</span>`}${i.edit && i.x.ov?.[m] != null ? act('delov', '↺', { 'data-p': (i.loan ? `loans.#${i.loan.L.id}.over` : `streams.#${i.id}`) + '.ov', 'data-v': m, 'aria-label': 'Przywróć regułę', title: 'Przywróć regułę' }, 'gh ic') : '<span></span>'}</div>`;
    return `<div class="dh"><h2>${cap(mn(m))}</h2>${act('month', '‹', { 'data-v': M.add(m, -1), 'aria-label': 'Poprzedni miesiąc', disabled: !c.byM[M.add(m, -1)] }, 'ic')}${act('month', '›', { 'data-v': M.add(m, 1), 'aria-label': 'Następny miesiąc', disabled: !c.byM[M.add(m, 1)] }, 'ic')}${act('close', '✕', { 'aria-label': 'Zamknij' }, 'ic')}</div>
    <div class="figs" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:0 14px">${fig('Zostaje', sg(r.net), '', r.net < 0)}${fig('Saldo', n0(r.bal), '', r.bal < 0)}${fig('Wydatki', n0(r.out + r.ret), '')}</div>${usedSay(r)}
    <label class="sw"><input type="checkbox" id="fwd2" data-ui="fwd"${ui.fwd ? ' checked' : ''}>Zmieniaj też wszystkie następne miesiące</label>
    ${S.groups.map(g => { const its = c.items.filter(i => i.grp === g.id && (i.edit || r.v[i.id])); return its.length ? `<section><h3>${esc(g.name)}</h3>${its.map(line).join('')}</section>` : ''; }).join('')}
    <section><h3>Kontrola</h3><div class="mi"><label for="i-actuals.${m}">Faktyczne saldo</label>${inp('actuals.' + m, { t: 'opt', l: 'Faktyczne saldo' })}<span></span></div>${r.diff != null ? `<p class="${r.diff < 0 ? 'bad' : 'mut'}">Różnica do planu: ${sg(r.diff)} zł</p>` : ''}</section>`;
  },
  pen() {
    const q = ui.pn; if (!q) return ''; const o = ozStr(), x = { pen: q.pen, mg: num(q.mg) || 0, price: num(q.price) || 0, int: 7 }, mv = o && supStr(), chip = (k, v) => act('pnset', mgs(v), { 'data-k': k, 'data-v': v, 'aria-pressed': String((k === 'pen' ? q.pen : num(q.mg)) === v) });
    return `${dh(mv ? `${esc(o.name)} do Suplementów` : 'Pen z dawkami')}<section class="f"><h3>Jaki pen kupujesz?</h3><div class="chips">${PENS.map(v => chip('pen', v)).join('')}</div></section>
    <section class="f"><h3>Ile bierzesz na raz?</h3><div class="chips">${PDOS.map(v => chip('mg', v)).join('')}</div>${F('Inna dawka, mg', `<input class="n" id="pn-mg" data-pn="mg" inputmode="decimal" autocomplete="off" value="${esc(q.mg)}">`)}</section>
    ${q.pen ? penSay(x) : ''}<div class="form">${F('Cena pena', `<input class="n" id="pn-price" data-pn="price" inputmode="decimal" autocomplete="off" value="${esc(q.price)}">`)}${F('Kiedy otwarty', `<input type="date" id="pn-d" data-pn="d" value="${esc(q.d)}">`)}</div>
    ${mv ? `<p class="sm mut">Wydatki i plan z „${esc(o.name)}” przejdą do Suplementów, a osobna pozycja w planie zniknie. Apteka od ${zl(+ozMin())} też będzie tam trafiać.</p>` : ''}<div class="row">${act('pengo', mv ? 'Przenieś' : 'Dodaj', { disabled: !(q.pen && x.mg > 0) }, 'pri')}</div>`;
  },
  stream({ id }) {
    if (S.streams.find(q => q.id === id)?.big) return `${dh('Większy wydatek')}<p>Zmienisz go w Planie.</p><div class="row">${act('bigedit', 'Otwórz', { 'data-v': id }, 'pri')}</div>`;
    const x = S.streams.find(q => q.id === id); if (!x) return '';
    const p = `streams.#${id}`, g = S.groups.find(q => q.id === x.grp), pre = [['Co miesiąc', []], ['Co kwartał', [1, 4, 7, 10]], ['Raz w roku', [1]]];
    return `${dh(esc(x.name))}<div class="form">${F('Nazwa', txt(p + '.name'))}${F('Grupa', sel(p + '.grp', S.groups.map(q => [q.id, q.name]), 'Grupa'))}</div>
    ${x.link === 'b2b' ? `<p class="mut">Kwota na rękę liczy się z umów w zakładce Firma. W Planie nadal możesz wpisać inną na wybrany miesiąc.</p><div class="row">${act('go', 'Otwórz Firmę', { 'data-v': 'firma' })}${act('unb2b', 'Wróć do kwot wpisanych ręcznie', { 'data-v': id })}</div>` : x.link === 'supl' ? `<p class="mut">Kwota liczy się z zakładki Suplementy.</p>${F('Od kiedy', mf(p + '.steps.0.from', 'Od kiedy', 'od początku'))}<div>${act('unlink', 'Wpisuj kwotę ręcznie', { 'data-v': id })}</div>` : `<section class="f"><h3>Kwota</h3>${steps(p, x)}</section>`}
    ${x.link === 'b2b' ? '' : F('Ostatni miesiąc', mf(p + '.to', 'Ostatni miesiąc', 'bez końca'))}
    <section class="f"${x.link === 'b2b' ? ' hidden' : ''}><h3>W których miesiącach</h3><div class="chips">${pre.map(([t, v]) => act('months', t, { 'data-p': p, 'data-v': v.join(), 'aria-pressed': String((x.months || []).join() === v.join()) })).join('')}</div><div class="chips">${MS.map((t, i) => act('mon', t, { 'data-p': p, 'data-v': i + 1, 'aria-pressed': String(!x.months?.length || x.months.includes(i + 1)) })).join('')}</div></section>
    ${S.loans.length || g?.type === 'ret' ? `<div class="form">${S.loans.length ? F('Zacznij razem z kredytem', sel(p + '.loan', [['', 'nie'], ...S.loans.map(l => [l.id, l.name])], 'Kredyt')) : ''}${g?.type === 'ret' ? F('Pilnuj limitu', sel(p + '.lim', [['', 'nie'], ['ikze', 'IKZE'], ['ike', 'IKE']], 'Limit')) : ''}</div>` : ''}
    ${g?.type === 'out' ? `<label class="sw"><input type="checkbox" data-a="todoflag" data-v="${esc(id)}" id="tf-${esc(id)}"${daily({ type: 'out', x }) ? '' : ' checked'}>To rachunek: pokazuj na liście do zrobienia</label>` : ''}
    ${own(p, x)}<div class="row">${act('dup', 'Duplikuj', { 'data-v': id })}${act('del', 'Usuń pozycję', { 'data-p': p }, 'gh')}</div>`;
  },
  contract({ id }) {
    const k = S.contracts.find(q => q.id === id); if (!k) return ''; const p = `contracts.#${id}`, u = { mies: 'Kwota netto na miesiąc', godz: 'Stawka netto za godzinę', dzien: 'Stawka netto za dzień' }[k.mode], nx = M.add(today(), 1);
    const one = k.steps?.length === 1, open_ = !!ui.fold.kx;
    return `${dh(esc(k.name))}<div class="form">${F('Nazwa', `<input id="i-${esc(p)}.name" data-b="${esc(p)}.name" data-t="text" autocomplete="off" value="${DEFN.test(k.name) ? '' : esc(k.name)}" placeholder="Dla kogo pracujesz" aria-label="Nazwa">`)}${F('Rozliczenie', sel(p + '.mode', [['godz', 'za godziny'], ['dzien', 'za dni'], ['mies', 'stała kwota miesięcznie']], 'Rozliczenie'))}</div>
    <section class="f"><h3>${u}</h3>${one ? inp(`${p}.steps.0.amt`, { l: u, ph: k.mode === 'godz' ? 'np. 90' : '', ...(+k.steps[0].amt ? {} : { v: '' }) }) : steps(p, k)}</section>${fvHint(k)}
    <div class="form">${F('Pracujesz od', mf(p + '.from', 'Początek umowy'))}${S.firm.form === 'ryczalt' ? F('Stawka ryczałtu', sel(p + '.ry', [[17, '17%'], [15, '15%'], [14, '14%'], [12.5, '12,5%'], [12, '12%'], [10, '10%'], [8.5, '8,5%'], [5.5, '5,5%'], [3, '3%']], 'Stawka ryczałtu')) : ''}</div>
    <div class="form">${F('Zapłata: ile dni po końcu miesiąca', inp(p + '.pd', { t: 'opt', l: 'Zapłata: ile dni po końcu miesiąca', ph: 'np. 14' }))}</div>${payDay(k, M.add(today(), -1)) ? `<p class="mut">Pieniądze za ${mn(M.add(today(), -1)).toLowerCase()}: ok. ${dg(payDay(k, M.add(today(), -1)))}.</p>` : ''}
    ${k.mode === 'mies' ? '' : '<p class="mut">Godziny za każdy miesiąc wpiszesz potem w tabeli w zakładce Firma.</p>'}
    <div>${act('fold', `${open_ ? '▴' : '▾'} Więcej ustawień`, { 'data-v': 'kx', 'aria-expanded': String(open_) }, 'gh')}</div>${open_ ? `${one ? `<div>${act('addstep', 'Stawka się zmieni', { 'data-p': p + '.steps' })}</div>` : ''}
    ${k.mode === 'mies' ? '' : `<div class="form">${F(k.mode === 'godz' ? 'Zwykle godzin w miesiącu' : 'Zwykle dni w miesiącu', inp(p + '.hours', { t: 'opt', ph: 'z kalendarza' }))}${F(k.mode === 'godz' ? 'Najmniej godzin' : 'Najmniej dni', inp(p + '.hmin', { t: 'opt', ph: 'nie wiem' }))}${F('Dni wolnych w roku', inp(p + '.off'))}</div><p class="sm mut">To tylko szacunek dla miesięcy bez wpisanych godzin. Puste pole: liczę dni robocze z kalendarza${k.mode === 'godz' ? ' po 8 godzin' : ''}. W ${ml(nx)} jest ich ${Firm.workdays(nx)}.</p>`}
    <div class="form">${F('Ostatni miesiąc', mf(p + '.to', 'Koniec umowy', 'bez końca'))}${calc().payM ? '' : F('W planie licz', sel(p + '.lag', [[0, 'w miesiącu pracy'], [1, 'miesiąc później'], [2, 'dwa miesiące później']], 'W planie licz'))}${F('VAT', sel(p + '.vat', [[23, '23%'], [8, '8%'], [0, 'bez VAT']], 'VAT'))}</div>
    <label class="sw">${sw(p + '.ex', 'Były pracodawca')}To były pracodawca i ta sama praca co na etacie</label>` : ''}
    <div class="row">${act('close', 'Gotowe', {}, 'pri')}${act('del', 'Usuń umowę', { 'data-p': p }, 'gh')}</div>`;
  },
  qa() {
    const L = ui.qa || [], cs = [...rcCats().map(q => [q.id, q.name]), ['poza', 'Poza planem']];
    return `${dh('Sprawdź i zapisz')}${L.map((x, i) => `<div class="qr"><div class="form">${F('Na co', `<input id="qa-n-${i}" data-qa="${i}" data-k="n" value="${esc(x.n)}">`)}${F('Kwota', `<input class="n" inputmode="decimal" id="qa-a-${i}" data-qa="${i}" data-k="amt" value="${nfi.format(x.amt)}">`)}${F('Kiedy', DATE('qa-d-' + i, x.d, 'Data', { 'data-qa': i, 'data-k': 'd' }))}${F('Kategoria', `<select id="qa-c-${i}" data-qa="${i}" data-k="c" data-v="${esc(x.c)}">${cs.map(([v, t]) => opt(v, t, x.c)).join('')}</select>`)}</div>${x.fx ? `<p class="mut">${fxT(x.fx)}</p>` : ''}${x.my != null ? `<p class="mut">Twoja część: ${nf2.format(x.my)} zł${x.who ? `, resztę oddaje ${esc(x.who)}` : ''}.</p>` : ''}<div class="row">${act('qadel', 'Usuń', { 'data-v': i }, 'gh')}</div></div>`).join('')}<div class="row">${act('qasave', `Zapisz ${L.length} ${plur(L.length, 'wydatek', 'wydatki', 'wydatków')}`, {}, 'pri')}<span class="mut nw">${nf2.format(sum(L, x => x.my ?? x.amt))} zł</span></div>`;
  },
  gwar({ id }) {
    const g = S.gwar.find(q => q.id === id); if (!g) return ''; const p = 'gwar.#' + id, e = gwEnd(g), z = gwRet(g), ft = ui.foto?.[id], now = iso();
    if (g.foto && FIN && ft === undefined) { (ui.foto ||= {})[id] = null; FIN.photo.get(id).then(s => { ui.foto[id] = s || ''; if (ui.dlg?.id === id) render(); }, () => { delete ui.foto[id]; }); }
    const src = g.k && receipts().find(q => q.k === g.k);
    return `${dh(esc(g.n))}${src && src.it.length > 1 ? F('Który produkt z paragonu', `<select id="gw-it" data-gwit="${esc(id)}" data-v="" aria-label="Produkt">${opt('', 'wybierz', '')}${src.it.map((l, i) => opt(i, `${l.n}, ${nf2.format(l.a)}`, '')).join('')}</select>`) : ''}
    <div class="form">${F('Nazwa', txt(p + '.n'))}${F('Sklep', txt(p + '.shop', 'Sklep'))}${F('Kupione', DATE('gw-d', g.d, 'Kupione', { 'data-d': p + '.d' }))}${F('Cena', inp(p + '.amt'))}${F('Gwarancja lub rękojmia', sel(p + '.mies', [[0, 'brak'], [6, '6 miesięcy'], [12, 'rok'], [24, '2 lata'], [36, '3 lata'], [60, '5 lat'], [120, '10 lat']], 'Gwarancja'))}${F('Zwrot', sel(p + '.dni', [[0, 'nie dotyczy'], [14, '14 dni'], [30, '30 dni'], [60, '60 dni'], [100, '100 dni']], 'Zwrot'))}</div>
    ${e || z ? `<p>${[z ? `Zwrot do <b>${dg(z)} ${z.slice(0, 4)}</b>${z >= now ? ` (${until(z)})` : ''}` : '', e ? `Gwarancja do <b>${dg(e)} ${e.slice(0, 4)}</b>` : ''].filter(Boolean).join('. ')}.</p>` : ''}${F('Notatka', txt(p + '.note', 'Notatka'))}
    ${FIN ? `${ft ? `<img class="gwf" src="${esc(ft)}" alt="Dowód zakupu: ${esc(g.n)}">` : g.foto ? `<p class="mut">${ft === '' ? 'Nie ma tu tego zdjęcia.' : 'Wczytuję zdjęcie…'}</p>` : ''}<div class="row"><label class="btn">${ui.gwBusy ? 'Zapisuję…' : g.foto ? 'Zmień zdjęcie' : 'Dodaj zdjęcie paragonu'}<input type="file" id="gw-f" data-gwf="1" accept="image/*,.pdf,application/pdf"></label></div>` : ''}
    <div class="row">${act('close', 'Gotowe', {}, 'pri')}${act('gwdel', 'Usuń', { 'data-v': id }, 'gh')}</div>`;
  },
  hrs({ id, m }) {
    const k = S.contracts.find(q => q.id === id), L = ui.hrs; if (!k) return '';
    return `${dh(`Godziny: ${esc(k.name)}, ${mn(m)}`)}${L ? `<div>${L.map(x => `<div class="row sp" style="min-height:34px"><span>${dg(x.d)}</span><span>${nfi.format(x.h)} h</span></div>`).join('')}</div><p><b>Razem ${nfi.format(R.r2(sum(L, x => x.h)))} h</b> w ${L.length} ${plur(L.length, 'dniu', 'dniach', 'dniach')}.</p><div class="row">${act('hrsave', 'Zapisz godziny', {}, 'pri')}${act('hrs0', 'Od nowa', {}, 'gh')}</div>` : `<p class="mut">Wklej rozpiskę albo wybierz zdjęcie lub zrzut z arkusza. Całość czyta Gemini, a sumuje aplikacja.</p>${area('hrs', 'np. 1.12 8h, 2.12 7:30, 3–5.12 po 8h', 'Rozpiska godzin', '', 5)}<div class="row">${act('hrread', ui.reading ? 'Czytam…' : 'Odczytaj', { disabled: !!ui.reading }, 'pri')}${pick('hrs', 'Zdjęcie lub PDF')}</div>`}`;
  },
  sh() {
    const q = ui.sh; if (!q) return ''; const cs = [...rcCats().map(c => [c.id, c.name]), ['poza', 'Poza planem']], H = shHits(q.w), min = num(q.min) || 0, two = min > 0 && q.c2, A = two ? H.filter(x => gross(x) >= min) : [], B = q.c ? H.filter(x => !A.includes(x)) : [], cn = c => c === 'poza' ? 'Poza planem' : catName(c), nz = [...new Set(H.map(x => shn(Bank.shop(x.shop))))];
    const f = (id, k, v, o = '') => `<input id="${id}" data-sh="${k}" autocomplete="off" value="${esc(v)}" ${o}>`, pick = (id, k, v, e) => `<select id="${id}" data-sh="${k}" data-v="${esc(v)}">${opt('', e, v)}${cs.map(([a, t]) => opt(a, t, v)).join('')}</select>`, say = (L, c) => L.length ? `${L.length} ${plur(L.length, 'płatność', 'płatności', 'płatności')} do „${esc(cn(c))}”, ${zl(sum(L, gross))}` : '';
    return `${dh('Nazwa i zasada')}${F('Jak nazywać ten sklep', f('sh-n', 'nm', q.nm, 'maxlength="40"'))}<p class="sm mut">W banku: ${esc(q.shop)}. Zmiana działa we wszystkich wpisach z tą nazwą.</p>
    <section class="f"><h3>Zasada</h3>${F('Sklepy, które mają w nazwie', f('sh-w', 'w', q.w))}${F('Kategoria', pick('sh-c', 'c', q.c, 'bez zasady'))}<div class="form">${F('Inna kategoria od kwoty', f('sh-m', 'min', q.min, 'class="n" inputmode="decimal" placeholder="np. 300"'))}${F('Kategoria od tej kwoty', pick('sh-d', 'c2', q.c2, 'bez zmian'))}</div>
    <p role="status">${[say(A, q.c2), say(B, q.c)].filter(Boolean).join('<br>') || '<span class="mut">Zapisane wpisy zostaną bez zmian.</span>'}</p>${(A.length || B.length) && nz.length > 1 ? `<p class="sm mut">Pasuje: ${nz.slice(0, 8).map(esc).join(', ')}${nz.length > 8 ? ` i ${nz.length - 8} innych` : ''}.</p>` : ''}</section>
    <div class="row">${act('shsave', 'Zapisz', {}, 'pri')}<span class="mut">Zadziała też przy następnych.</span></div>`;
  },
  zdro() {
    const q = ui.zd1, o = OZE(), L = zdHits(); if (!q) return '';
    return `${dh('Kategoria Zdrowie')}<p>Przejdą do niej apteki, lekarze i leki: <b>${L.length} ${plur(L.length, 'wpis', 'wpisy', 'wpisów')}, ${zl(sum(L, healA))}</b>. Suplementy zostają osobno, a z mieszanych zakupów przejdą tylko leki.</p>${F('Budżet na miesiąc', `<input class="n" id="zd-a" data-zd="a" inputmode="decimal" autocomplete="off" value="${esc(q.a)}">`)}<p class="sm mut">Tyle samo odejmę od „${esc(catName(webOther()))}”, jeśli ma wpisaną kwotę.</p>
    ${o ? `<section class="f"><h3>${esc(o.name)}</h3><label class="sw"><input type="checkbox" id="zd-o" data-zd="o"${q.o ? ' checked' : ''}>Większe płatności w aptece zapisuj jako ${esc(o.name)}</label>${q.o ? F('Od kwoty', `<input class="n" id="zd-m" data-zd="m" inputmode="decimal" autocomplete="off" value="${esc(q.m)}">`) : ''}</section>` : ''}<div class="row">${act('zdgo', 'Utwórz Zdrowie', {}, 'pri')}</div>`;
  },
  sk() {
    const Q = ui.sk; if (!Q) return ''; const q = skG(), cs = [...rcCats().map(c => [c.id, c.name]), ...MVO, ['poza', 'Poza planem'], ['own', 'To nie wydatek'], ...newCs()], P = skPick(), np = sum(P, g => g.L.length);
    const row = g => { const v = skVal(g), op = Q.o === g.k, O = g.inc ? [['in', 'przychód'], ['own', 'mój przelew'], ['no', 'nie przychód'], ...(g.L.some(x => x.z) ? [['zw', 'zwrot za zakup']] : [])] : [...(v ? [] : [['', 'wybierz']]), ...cs]; return `<div class="bk"><button type="button" data-a="sko" data-v="${esc(g.k)}" aria-expanded="${op}">${esc(shn(g.n))}<small>${g.L.length > 1 ? `${g.L.length} ${g.inc ? plur(g.L.length, 'wpływ', 'wpływy', 'wpływów') : plur(g.L.length, 'płatność', 'płatności', 'płatności')}` : dg(g.L[0].d) + ' ' + g.L[0].d.slice(0, 4)}</small></button><b class="nw">${g.inc ? '+' : ''}${nf2.format(g.a)}</b><select id="sk-${Bank.fold(g.k).replace(/ /g, '-')}" data-sk="${esc(g.k)}" data-v="${esc(v)}" aria-label="${esc(g.n)}: ${g.inc ? 'co to za wpływ' : 'kategoria'}">${O.map(([a, t]) => opt(a, t, v)).join('')}</select>${op ? `<div class="sub">${g.L.slice(0, 40).map(x => `<div class="row sp"><span>${dg(x.d)} ${x.d.slice(0, 4)}${x.z ? `<small class="mut">zwrot za: ${esc(x.z.l)}</small>` : ''}</span><b class="nw">${nf2.format(x.amt)}</b></div>`).join('')}${g.L.length > 40 ? `<p class="mut">i ${g.L.length - 40} starszych</p>` : ''}${!g.inc && g.n !== Bank.NONAME ? `<div>${act('sh', 'Nazwa i zasada', { 'data-v': g.n, 'data-b': 'sk' }, 'gh')}</div>` : ''}</div>` : ''}</div>`; };
    const sec = (id, h, t, L, n = 12) => L.length ? `<section class="f"><h3>${h} (${L.length})</h3>${t ? `<p class="sm mut">${t}</p>` : ''}${L.slice(0, Q.m[id] ? 999 : n).map(row).join('')}${L.length > n ? `<div>${act('skm', Q.m[id] ? 'Pokaż mniej' : `Pokaż wszystkie (${L.length})`, { 'data-v': id }, 'gh')}</div>` : ''}</section>` : '';
    if (!(q.no.length + q.ok.length + q.back.length)) return `${dh('Szybkie sprawdzanie')}<p>Wszystko z banku jest ułożone.</p><div class="row">${act('close', 'Gotowe', {}, 'pri')}</div>`;
    const no = q.no.filter(g => !Q.ai.has(g.k)), ok = [...q.no.filter(g => Q.ai.has(g.k)), ...q.ok].sort((a, b) => b.a - a.a);
    return `${dh('Szybkie sprawdzanie')}<p class="mut">Jeden wybór działa na wszystkie płatności w tym sklepie, a przy następnych zapamiętam go sam. Dotknij nazwy, żeby zobaczyć daty.</p>
    ${sec('back', 'Wpływy, które nie wyglądają na przychód', 'Po zapisaniu znikną z przychodów. Twoje przelewy to też wypłaty z konta firmowego, bo przychód firmy liczę z faktur. „Zwrot za zakup” zmniejszy tamten wydatek.', q.back, 8)}${sec('no', 'Wybierz kategorię', Q.busy ? 'Pytam Gemini, co to za sklepy…' : '', no)}${sec('ok', 'Podpowiedzi, sprawdź i zapisz', '', ok, 8)}${Q.m.inc ? sec('inc', 'Zostają jako przychód', '', q.inc, 99) : q.inc.length ? `<div>${act('skm', `Zostają jako przychód (${q.inc.length})`, { 'data-v': 'inc' }, 'gh')}</div>` : ''}
    <div class="row skb">${act('sksave', np ? `Zapisz ${np} ${plur(np, 'operację', 'operacje', 'operacji')}` : 'Zapisz', { disabled: !np || !!Q.busy }, 'pri')}${no.filter(g => !skVal(g)).length ? `<span class="mut">Bez wyboru: ${no.filter(g => !skVal(g)).length}, zostaną na później.</span>` : ''}</div>`;
  },
  bk() {
    const B = ui.bk; if (!B) return '';
    const cs = [...rcCats().map(q => [q.id, q.name]), ...MVO, ['poza', 'Poza planem'], ['skip', 'Pomiń'], ...newCs()], L = B.ops, live = L.filter(o => !o.st), out = live.filter(o => o.kind === 'out'), sv = bkSave(), g = {};
    out.forEach(o => (g[o.key] ||= []).push(o));
    const sl = (id, c, extra, a) => `<select id="${esc(id)}" ${a} data-v="${esc(c)}" aria-label="Kategoria">${extra}${cs.map(([v, t]) => opt(v, t, c)).join('')}</select>`;
    const split = o => `<div class="row">${shares('bkshare', { 'data-v': o.id })}</div><div class="form">${F(`Moja część z ${nf2.format(o.amt)}`, `<input class="n" inputmode="decimal" id="bm-${esc(o.id)}" data-bko="${esc(o.id)}" data-k="my" value="${nfi.format(bkMy(o))}">`)}${F('Kto oddaje', `<input id="bw-${esc(o.id)}" data-bko="${esc(o.id)}" data-k="who" autocomplete="off" value="${esc(o.who || '')}" placeholder="np. Michał">`)}</div>`;
    const one = o => `<div class="row sp"><span>${dg(o.d)}</span><span class="row"><b class="nw">${nf2.format(o.amt)}</b>${act('bkone', B.one === o.id ? 'Schowaj' : o.my != null ? `Moje: ${nf2.format(o.my)}` : 'Podziel', { 'data-v': o.id }, 'gh')}</span></div>${B.one === o.id ? split(o) : ''}`;
    const grp = Object.entries(g).map(([k, a]) => [k, a, sum(a, o => o.amt)]).sort((a, b) => b[2] - a[2]), ask = live.filter(o => o.kind === 'ask' && !o.mv), mg = Object.entries(live.filter(o => o.kind === 'ask' && o.mv).reduce((a, o) => { (a[mvKey(o)] ||= []).push(o); return a; }, {})), fr = live.filter(o => o.kind === 'friend'), biz = live.filter(o => o.kind === 'firm').sort((a, b) => a.d < b.d ? 1 : -1), can = L.filter(o => o.st === 'cancel').length / 2, own = live.filter(o => o.kind === 'own'), inc = live.filter(o => o.kind === 'in'), dup = L.filter(o => o.st === 'dup').length, have = L.filter(o => o.st === 'have'), may = L.filter(o => o.st === 'maybe');
    // powtarzalne płatności o tej samej nazwie wybierasz raz; przelewy na telefon i bez odbiorcy zostają osobno
    const ag = {}; ask.forEach(o => { if (!/^Przelew|^Autopay|^PayU/i.test(o.nm)) (ag[o.key] ||= []).push(o); }); const askG = Object.entries(ag).filter(([, a]) => a.length > 2).map(([k, a]) => [k, a.sort((x, y) => x.d < y.d ? 1 : -1)]), inG = new Set(askG.flatMap(([, a]) => a)), ask1 = ask.filter(o => !inG.has(o)).sort((a, b) => a.d < b.d ? 1 : -1);
    const lim = addD(iso(), -60), askO = ask.filter(o => !o.c && o.d < lim).length, frO = fr.filter(o => !o.ret && !o.tgt && o.d < lim).length, old = (v, n) => n > 4 ? `<div class="row sp"><span class="sm mut">Starsze niż 2 miesiące: ${n}</span>${act('bkold', 'Pomiń starsze', { 'data-v': v }, 'gh')}</div>` : '';
    const unk = grp.filter(([, a]) => a[0].c === 'poza'), hide = grp.length > 12 && grp.length - unk.length > 3 && !B.busy;
    const sum1 = [L.some(o => o.st === 'wait') && `${L.filter(o => o.st === 'wait').length} już odłożone na później`, can && `${can} ${plur(can, 'zakup zwrócony', 'zakupy zwrócone', 'zakupów zwróconych')} w całości`, have.length && `${have.length} ${plur(have.length, 'płatność jest już zapisana', 'płatności są już zapisane', 'płatności jest już zapisanych')} z paragonu lub ręcznie`, dup && `${dup} z poprzedniego wczytania`, own.length && `${own.length} ${plur(own.length, 'przelew', 'przelewy', 'przelewów')} między swoimi kontami, na lokaty i rachunek VAT`, B.fx && `${B.fx} w obcej walucie bez kursu (wczytaj plik ponownie, gdy będzie internet)`].filter(Boolean);
    const lt = live.filter(isLate).length;
    return `${dh(B.late ? 'Odłożone na później' : 'Wyciąg z banku')}${lt ? `<p>${B.late ? 'Rozwiąż tyle, ile chcesz. Reszta dalej poczeka.' : `Nie musisz robić wszystkiego teraz. Zapisz, a to, czego nie wybierzesz (${lt}), poczeka w „Do sprawdzenia”.`}</p>` : ''}<p class="mut"${B.late ? ' hidden' : ''}>${Object.values(B.files.reduce((a, f) => { if (f.bad) a['!' + f.n] = f; else { const o = a[f.n] ||= { n: f.n, c: 0, kn: 0 }; o.c += f.c; o.kn += f.kn || 0; } return a; }, {})).map(f => f.bad ? `<span class="bad">${esc(f.n)}: ${f.own ? 'to eksport z tej aplikacji, a nie wyciąg z banku' : 'nie znam tego układu'}</span>` : `${esc(f.n)}: ${f.c} ${plur(f.c, 'operacja', 'operacje', 'operacji')}${f.kn ? `, do tego ${f.kn} ${plur(f.kn, 'pominięta, bo ten dzień masz', 'pominięte, bo te dni masz', 'pominiętych, bo te dni masz')} już z wyciągu` : ''}`).join('<br>')}</p>
    ${ask.length ? `<section class="f"><h3>Co to było?</h3>${old('ask', askO)}${askG.map(([k, a]) => `<div class="bk"><span>${esc(shn(a[0].nm))}<small>${a.length} ${plur(a.length, 'płatność', 'płatności', 'płatności')}, od ${dg(a.at(-1).d)} do ${dg(a[0].d)}, ${esc(a[0].bank)}</small></span><b class="nw">${nf2.format(sum(a, o => o.amt))}</b>${sl('ba-' + a[0].id, a.every(o => o.c === a[0].c) ? a[0].c : '', opt('', 'wybierz', a[0].c), `data-bka="${esc(k)}"`)}</div>`).join('')}${ask1.map(o => `<div class="bk"><button type="button" data-a="bkone" data-v="${esc(o.id)}">${esc(shn(o.nm))}<small>${esc([dg(o.d), o.bank, o.note].filter(Boolean).join(', '))}</small></button><b class="nw">${nf2.format(o.amt)}</b>${sl('bc-' + o.id, o.c, opt('', 'wybierz', o.c), `data-bko="${esc(o.id)}" data-k="c"`)}${B.one === o.id ? `<div class="sub">${split(o)}</div>` : ''}</div>`).join('')}</section>` : ''}
    ${mg.length ? `<section class="f"><h3>Rozliczenia i gotówka</h3><p>Nie policzę ich jako wydatków. Jeśli za coś w ten sposób płacisz, wybierz kategorię.</p>${mg.map(([k, a]) => `<div class="bk"><button type="button" data-a="bkgrp" data-v="${esc(k)}" aria-expanded="${B.open === k}">${esc(a[0].nm)}<small>${a.length > 1 ? `${a.length} ${plur(a.length, 'operacja', 'operacje', 'operacji')}` : esc([dg(a[0].d), a[0].note].filter(Boolean).join(', '))}</small></button><b class="nw">${nf2.format(sum(a, o => o.amt))}</b>${sl('bv-' + a[0].id, a.every(o => o.c === a[0].c) ? a[0].c : '', opt('', a.every(o => o.c === a[0].c) ? 'wybierz' : 'różnie', a[0].c), `data-bka="${esc(k)}"`)}${B.open === k ? `<div class="sub">${a.map(o => `<div class="bk"><span>${dg(o.d)}<small>${esc(o.note || o.bank)}</small></span><b class="nw">${nf2.format(o.amt)}</b>${sl('bw-' + o.id, o.c, opt('', 'później', o.c), `data-bko="${esc(o.id)}" data-k="c"`)}</div>`).join('')}</div>` : ''}</div>`).join('')}</section>` : ''}
    ${biz.length ? `<section class="f"><h3>Firma</h3><p class="sm mut">Trafi do zakładki Firma, nie do wydatków.</p>${biz.map(o => `<div class="bk"><span>${esc(o.nm)}<small>${esc([o.t === 'inv' ? o.no : o.per ? 'za ' + mn(o.per) : '', dg(o.d)].filter(Boolean).join(', '))}</small></span><b class="nw">${o.t === 'inv' ? '+' : ''}${nf2.format(o.amt)}</b></div>`).join('')}</section>` : ''}
    ${[[fr.filter(o => o.ret), 'Zwroty ze sklepów', 'Wskaż zakup, którego dotyczy zwrot. Wydatek zmaleje o tę kwotę.'], [fr.filter(o => !o.ret), 'Dostałeś na telefon', 'Jeśli ktoś oddał Ci za zakupy, wskaż za które. Twój wydatek zmaleje o tę kwotę.']].map(([fr, h, t]) => fr.length ? `<section class="f"><h3>${h}</h3><p class="sm mut">${t}</p>${fr[0].ret ? '' : old('fr', frO)}${fr.map(o => { const T = bkTargets(o); return `<div class="bk"><span>${esc(o.nm)}<small>${esc([dg(o.d), o.note].filter(Boolean).join(', '))}</small></span><b class="nw">+${nf2.format(o.amt)}</b><select id="bf-${esc(o.id)}" data-bko="${esc(o.id)}" data-k="tgt" data-v="${esc(o.tgt || '')}" aria-label="Zwrot za">${opt('', 'później', o.tgt || '')}${opt('p2p', 'rozliczenie z kimś', o.tgt || '')}${opt('no', 'pomiń', o.tgt || '')}${T.map(([v, t]) => opt(v, t, o.tgt || '')).join('')}</select></div>`; }).join('')}</section>` : '').join('')}
    ${inc.length ? `<section class="f"><h3>Wpływy</h3>${inc.map(o => `<div class="bk"><span>${esc(o.nm)}<small>${esc([dg(o.d), o.note].filter(Boolean).join(', '))}</small></span><b class="nw">+${nf2.format(o.amt)}</b><select id="bi-${esc(o.id)}" data-bko="${esc(o.id)}" data-k="inc" data-v="${esc(o.inc || '')}" aria-label="Wpływ">${opt('', 'przychód', o.inc || '')}${opt('no', 'nie przychód', o.inc || '')}</select></div>`).join('')}</section>` : ''}
    ${grp.length ? `<section class="f"><h3>Płatności${B.busy ? ' <span class="mut">dobieram kategorie…</span>' : ''}</h3><p class="sm mut">Dotknij nazwy, żeby zobaczyć pojedyncze płatności i podzielić je ze znajomymi.</p>${hide ? `<div>${act('bkkn', B.kn ? 'Schowaj rozpoznane' : `Pokaż rozpoznane: ${grp.length - unk.length}`, { 'aria-expanded': String(!!B.kn) }, 'gh')}</div>` : ''}${(hide && !B.kn ? unk : hide ? [...unk, ...grp.filter(q => !unk.includes(q))] : grp).map(([k, a, t]) => `<div class="bk"><button type="button" data-a="bkgrp" data-v="${esc(k)}" aria-expanded="${B.open === k}">${esc(shn(a[0].nm))}<small>${a.length > 1 ? `${a.length} ${plur(a.length, 'płatność', 'płatności', 'płatności')}` : dg(a[0].d)}</small></button><b class="nw">${nf2.format(t)}</b>${sl('bg-' + Bank.fold(k).replace(/ /g, '-'), a[0].c, '', `data-bkg="${esc(k)}"`)}${B.open === k ? `<div class="sub">${a.map(one).join('')}</div>` : ''}</div>`).join('')}</section>` : ''}
    ${may.length ? `<section class="f"><h3>Możliwe powtórki</h3><p class="sm mut">Taka sama kwota z tego dnia jest już zapisana, więc ich nie dodam.</p>${may.map(o => `<div class="bk"><span>${esc(o.nm)}<small>${dg(o.d)}</small></span><b class="nw">${nf2.format(o.amt)}</b>${act('bkmay', 'To osobna płatność', { 'data-v': o.id }, 'gh')}</div>`).join('')}</section>` : ''}
    ${sum1.length ? `<section class="f"><h3>Pomijam</h3><p class="mut">${sum1.join('<br>')}</p></section>` : ''}
    <div class="row skb">${act('bksave', sv.length ? `Zapisz ${sv.length} ${plur(sv.length, 'wydatek', 'wydatki', 'wydatków')}` : lt && !B.late ? 'Zapisz na później' : 'Zapisz', { disabled: B.busy || !(sv.length || B.led?.length || lt && !B.late || have.length || fr.some(o => o.tgt) || inc.length || biz.length || can || may.length || live.some(o => MVN[o.c]) || ask.some(o => o.c)) }, 'pri')}<span class="mut nw">${nf2.format(sum(sv, bkMy))} zł</span></div>`;
  },
  mail() {
    const q = ui.mail; if (!q) return ''; const h = dh('Zakupy z Gmaila');
    if (!ai) return `${h}<p>Do odczytania maili potrzebny jest darmowy klucz Gemini, ten sam co do paragonów.</p><div class="row">${act('aiset', 'Dodaj klucz', {}, 'pri')}</div>`;
    if (q.st === 'load') return `${h}<p role="status">Szukam wiadomości…${q.n ? ` Sprawdzone: ${q.n}.` : ''}</p>`;
    if (q.st === 'err') return `${h}<p class="bad" role="alert">${esc(q.err)}</p>${q.url ? `<p>Otwórz stronę, wybierz projekt „finanse” i kliknij „Włącz”. Potem odczekaj minutę.</p>` : ''}<div class="row">${q.url ? `<a class="btn pri" href="${esc(q.url)}" target="_blank" rel="noopener noreferrer">Otwórz stronę Google</a>` : ''}${q.old ? act('mailgo', 'Połącz z Gmailem', {}, 'pri') : act('mailre', 'Spróbuj ponownie')}</div>`;
    if (q.st !== 'ok') return `${h}${q.err ? `<p class="bad" role="alert">${esc(q.err)}</p>` : ''}<p>Znajdę w Twoim Gmailu potwierdzenia zakupów z Allegro, faktury w PDF i maile o zwrotach. Wybierzesz, które wczytać.</p><p><b>Masz kilka skrzynek?</b> Wybierz jedną na ekranie Google, wczytaj zakupy, a potem kliknij „Inna skrzynka”.</p>
      <ul class="pl"><li>Mogę tylko czytać. Niczego nie wyślę, nie zmienię i nie skasuję.</li><li>Zgoda Google obejmuje całą skrzynkę, ale szukam tylko maili od Allegro, o zwrotach i z fakturą PDF.</li><li>Treść wybranych wiadomości i faktur czyta Google Gemini, bez adresów e-mail, telefonów i numerów kont. Zostają w niej nazwiska i adresy.</li><li>Dostęp wygasa po godzinie i znika po zamknięciu aplikacji.</li></ul>
      <p class="mut">Google może ostrzec, że aplikacja nie jest zweryfikowana. To Twoja własna aplikacja: wybierz „Zaawansowane” i przejdź dalej.</p><div class="row">${act('mailgo', 'Połącz z Gmailem', {}, 'pri')}</div>`;
    const n = q.L.filter(m => m.on).length, row = m => `<label class="ml${m.seen ? ' seen' : ''}"><input type="checkbox" data-mail="${esc(m.id)}"${m.on ? ' checked' : ''}><span><b>${esc(m.s)}</b><small>${m.kind !== 'allegro' ? esc(m.f) + ', ' : ''}${dg(m.d)}${m.seen ? ', już wczytane' : ''}${m.kind === 'fv' && m.n?.length ? `<br>${esc(m.n.slice(0, 2).join(', ').slice(0, 90))}${m.n.length > 2 ? ` +${m.n.length - 2}` : ''}` : ''}</small></span></label>`;
    const sec = (k, t) => { const L = q.L.filter(m => m.kind === k && m.buy); return `<section class="f"><div class="row sp"><h3>${t} (${L.length})</h3>${L.filter(m => !m.seen).length > 1 ? act('mailall', L.some(m => !m.seen && !m.on) ? 'Zaznacz wszystkie' : 'Odznacz wszystkie', { 'data-v': k }, 'gh') : ''}</div>${L.map(row).join('') || '<p class="mut">Nic nie znalazłem w tym okresie.</p>'}</section>`; }, OT = [['allegro', 'Inne maile od Allegro'], ['zw', 'Inne maile o zwrotach'], ['fv', 'Inne załączniki PDF']].map(([k, t]) => [k, t, q.L.filter(m => m.kind === k && !m.buy)]).filter(z => z[2].length);
    const busy = ui.rc.some(z => z.st === 'wait' || z.st === 'work');
    return `${h}<div class="row sp mbox"><span class="mut">Skrzynka: <b>${esc(q.box)}</b></span>${act('mailgo', 'Inna skrzynka', { disabled: busy })}</div>${busy ? '<p class="mut">Skrzynkę zmienisz, gdy skończę czytać zaznaczone maile.</p>' : ''}${seg('maildays', [[30, '30 dni'], [90, '3 mies.'], [365, 'rok']], q.days)}${q.more ? '<p class="mut">Jest ich dużo, więc sprawdziłem 200 najnowszych z każdego rodzaju. Po starsze wybierz krótszy okres albo wczytaj te.</p>' : ''}${sec('allegro', 'Allegro')}${q.L.some(m => m.kind === 'zw' && m.buy) ? sec('zw', 'Zwroty') : ''}${sec('fv', 'Faktury i rachunki')}
      ${OT.map(([k, t, L]) => `<div>${act('mailoth', `${q.oth === k ? '▴' : '▾'} ${t} (${L.length})`, { 'data-v': k, 'aria-expanded': String(q.oth === k) }, 'gh')}</div>${q.oth === k ? L.map(row).join('') : ''}`).join('')}
      <div class="row mlb">${act('mailread', n ? `Wczytaj zaznaczone (${Math.min(n, 40)})` : 'Zaznacz wiadomości', { disabled: !n }, 'pri')}${n > 40 ? `<span class="mut">Zostanie ${n - 40} na potem.</span>` : ''}</div>`;
  },
  pz() {
    const z = ui.pz, g = z && zGroup(z.k); if (!g) return ''; const who = [...new Set(Object.values(S.tx).flat().flatMap(x => [x.pr, ...(x.it || []).map(l => l.pr)]).filter(w => w && w !== 1))].slice(0, 8);
    return `${dh('Prezent')}<p class="mut">${esc(g.shop)}, ${dg(g.d)}</p>${g.it.length ? `<div>${g.it.map((l, i) => l.a > 0 && !l.z ? `<label class="ml"><input type="checkbox" data-prp="${i}"${z.p.includes(i) ? ' checked' : ''}><span class="row sp"><b>${esc(l.n)}</b><span class="nw">${nf2.format(l.a)}</span></span></label>` : '').join('')}</div>` : ''}
    ${F('Dla kogo (niekonieczne)', `<input id="pz-w" data-pzw="1" autocomplete="off" maxlength="40" value="${esc(z.who)}" list="pz-l"><datalist id="pz-l">${who.map(w => `<option value="${esc(w)}">`).join('')}</datalist>`)}
    <p class="mut">Wydatek zostaje w budżecie, a w działach trafi do „Prezenty”.</p><div class="row">${act('prsave', 'Zapisz', {}, 'pri')}${z.was ? act('prsave', 'To nie prezent', { 'data-v': 'del' }, 'gh') : ''}</div>`;
  },
  spr() {
    const L = chkAll(); return dh('Do sprawdzenia') + (L.map(([t, h]) => `<section class="spr"><h3>${t}</h3>${h}</section>`).join('') || '<p class="mut">Wszystko sprawdzone.</p>');
  },
  dups() {
    const L = dupPairs(), one = (q, z, k) => `<div class="row sp"><span>${esc(q.shop || 'Wpis')}<small class="mut" style="display:block">${dg(q.d)}, ${q.rid ? `paragon, ${q.n} ${plur(q.n, 'pozycja', 'pozycje', 'pozycji')}` : q.bid ? 'z wyciągu' : 'wpisane ręcznie'}</small></span>${act('dupdel', 'Usuń ten', { 'data-i': z.id, 'data-v': k })}</div>`;
    return `${dh('Możliwe powtórki')}<p class="mut">Ta sama kwota w tym samym miejscu. Sprawdź, czy to jeden zakup zapisany dwa razy. Przy Allegro i Amazonie to dwa zamówienia z tymi samymi rzeczami jednego dnia.</p>${L.map(z => z.pay ? `<div class="rc"><b>${esc(z.a.shop)}: czy to ta płatność?</b><p class="mut">Rachunek z ${dg(z.a.d)} na ${nf2.format(z.a.sum)} zł nie ma płatności, a ${dg(z.b.d)} jest „${esc(z.b.shop)}” na ${nf2.format(z.b.sum)} zł.</p><div class="row">${act('dupone', 'Tak, ten sam zakup', { 'data-i': z.id }, 'pri')}${act('dupno', 'Nie', { 'data-i': z.id }, 'gh')}</div></div>` : `<div class="rc"><b>${nf2.format(z.a.sum)} zł</b>${one(z.a, z, 'a')}${one(z.b, z, 'b')}<div>${act('dupno', 'To dwa osobne zakupy', { 'data-i': z.id }, 'gh')}</div></div>`).join('')}`;
  },
  big() {
    const z = ui.big; if (!z) return ''; const a = num(z.a) || 0, b = num(z.b) || 0, inp1 = (k, ph, l, c = '') => `<input id="big-${k}" data-big="${k}" ${c} autocomplete="off" placeholder="${ph}" value="${esc(z[k])}" aria-label="${l}">`;
    return `${dh(z.id ? 'Większy wydatek' : 'Nowy większy wydatek')}<div class="form">${F('Co', inp1('n', 'np. Prawo jazdy', 'Co'))}${F('Kiedy', `<input type="month" id="big-m" data-big="m" min="${today()}" value="${esc(z.m)}" aria-label="Kiedy">`)}${F('Kwota', inp1('a', '0', 'Kwota', 'class="n" inputmode="decimal"'))}</div>
    <section class="f"><h3>Może wyjść inaczej?</h3><div class="form">${F('Druga kwota (niekonieczna)', inp1('b', 'np. 2500', 'Druga kwota', 'class="n" inputmode="decimal"'))}${F('Dopisek do drugiej', inp1('bn', 'np. z dofinansowaniem', 'Opis drugiej kwoty'))}</div>${b ? `<p class="mut">W planie licz na razie:</p>${segb([['a', zl(a)], ['b', zl(b)]], z.use)}` : ''}</section>
    <div class="row">${act('bigsave', 'Zapisz', {}, 'pri')}${z.id ? act('bigdel', 'Usuń', { 'data-v': z.id }, 'gh') : ''}</div>`;
  },
  rcp({ id }) {
    const g = receipts().find(q => q.k === id); if (!g) return '';
    return `${dh(esc(g.shop))}<div class="row sp"><span class="mut">${dayName(g.d)}, ${rcPos(g.it)}</span><b class="wbig nw">${nf2.format(g.sum)} zł</b></div>${g.fx ? `<p class="mut">${fxSay(g.fx)}</p>` : ''}${g.parts.map(({ x, m }) => `<section class="f"><div class="row sp"><h3>${esc(catName(x.cat))}, ${nf2.format(gross(x))} zł</h3>${act('txedit', 'Popraw', { 'data-v': x.id, 'data-m': m, 'aria-label': `Popraw: ${esc(catName(x.cat))}` }, 'gh')}</div>${rcL(x.it || [])}</section>`).join('')}${rcRaw(g.it)}<div class="row">${act('zwopen', g.zw || g.z?.w ? 'Zwrot: zmień' : 'Zwrot', { 'data-k': g.k })}${act('propen', 'Prezent', { 'data-k': g.k })}</div>`;
  },
  zfind({ id }) {
    const r = S.receivables.find(q => q.id === id); if (!r) return ''; const q = Insights.fold(ui.zpq || ''), T = zTok(r.name), a = +r.amt || 0, L = zAll().filter(g => g.sum - g.zw > .005 && !zRec(g.k) && (!q || g.f.includes(q) || String(g.sum).includes(q))).map(g => ({ g, s: zHit(g, T) * 2 + (zNearA(g.sum - g.zw, a) || g.it.some(l => zNearA(l.a, a)) ? 1 : 0) })).filter(x => q || x.s || !Bank.food(x.g.shop) && x.g.sum - x.g.zw >= Math.max(20, a * .3)).sort((x, y) => y.s - x.s || (x.g.d < y.g.d ? 1 : -1)).slice(0, 15);
    return `${dh('Z którego zakupu?')}<p class="mut">Zwrot „${esc(r.name)}”, ${zl(a)}</p><input id="zpq" type="search" data-live="1" data-ui="zpq" value="${esc(ui.zpq || '')}" placeholder="Szukaj sklepu lub produktu" aria-label="Szukaj sklepu lub produktu">
    ${L.length ? `<div class="list">${L.map(({ g }) => `<div class="li zli zf"><button type="button" class="ln" data-a="zpgo" data-i="${esc(id)}" data-k="${esc(g.k)}"><span class="nt">${esc(zTop(g) || g.shop)}</span><small class="mut">${esc(g.shop)}, ${dg(g.d)} ${g.d.slice(0, 4)}${g.zw ? `, oddane już ${nf2.format(g.zw)}` : ''}</small></button><b class="nw">${nf2.format(g.sum)}</b></div>`).join('')}</div>` : '<p class="mut">Nie ma takiego zakupu z ostatniego roku.</p>'}`;
  },
  okres({ f }) {
    const P = OKP(), cur = ui[f], none = f === 'pr' ? 'Jeden miesiąc' : 'Cały czas', d = cur || P.m3;
    return `${dh('Wybierz okres')}<div class="chips okc">${act('okset', none, { 'data-f': f, 'data-k': '', 'aria-pressed': String(!cur) })}${Object.entries(P).filter(([k]) => k !== 'all' || f === 'pr').map(([k, p]) => act('okset', p.n, { 'data-f': f, 'data-k': k, 'aria-pressed': String(!!cur && cur.a === p.a && cur.b === p.b && cur.n === p.n) })).join('')}</div>
    <section class="f"><h3>Własny</h3><div class="form">${F('Od', DATE('ok-a', d.a, 'Od'))}${F('Do', DATE('ok-b', d.b, 'Do'))}</div><div class="row">${act('okown', 'Pokaż', { 'data-f': f }, 'pri')}</div></section>`;
  },
  siec() {
    const P = OKP(), k = P[ui.sr] ? ui.sr : 'y', q = netSum(P[k]), pc = (z, a) => a > 0 ? Math.round(z / a * 100) : 0, row = (n, o, w) => `<div class="li nrow"><span><b>${esc(n)}</b><small>${o.z > .5 ? `oddane ${zl(o.z)}, ${pc(o.z, o.a)}%` : 'nic nie oddane'}${w ? `, ${o.n} ${plur(o.n, 'zakup', 'zakupy', 'zakupów')}` : ''}</small></span><span class="r nw"><b>${zl(o.a - o.z)}</b><small>z ${zl(o.a)}</small></span></div>`;
    return `${dh('Zakupy w internecie')}<div class="chips okc">${Object.entries(P).map(([i, p]) => act('srset', p.n, { 'data-v': i, 'aria-pressed': String(i === k) })).join('')}</div>
    ${q.n ? `<div><p class="mut">Zostało po zwrotach</p><p class="wbig nw">${zl(q.left)}</p><p class="mut">Zapłacone ${zl(q.t)}, wróciło ${zl(q.z)}${q.z > .5 ? `, czyli ${pc(q.z, q.t)}%` : ''}.${q.w ? ` Czekasz jeszcze na ${zl(q.w)}.` : ''}</p></div>
    <section class="f"><h3>Sklepy</h3><div class="list">${q.by.slice(0, ui.sra ? 99 : 8).map(o => row(o.k, o, 1)).join('')}</div>${q.by.length > 8 ? `<div>${act('sra', ui.sra ? 'Pokaż mniej' : `Pokaż wszystkie (${q.by.length})`, {}, 'gh')}</div>` : ''}</section>
    <section class="f"><h3>Co kupujesz i co oddajesz</h3><div class="list">${q.kd.map(o => row(cap(o.k), o)).join('')}</div></section><p class="sm mut">Allegro, Amazon i sklepy z faktur na mailu. Bez rachunków, np. za prąd.</p>` : '<p class="mut">W tym okresie nie ma zakupów z internetu.</p>'}`;
  },
  zter() {
    const L = zTerm(), A0 = L.filter(g => !g.ok), B = L.filter(g => g.ok), nx = g => [...g.it].sort((p, q) => q.a - p.a), row = g => `<div class="li zli zt"><span class="ln"><span class="nt">${esc(nx(g)[0].n)}${g.it.length > 1 ? ` i ${g.it.length - 1} ${plur(g.it.length - 1, 'inna rzecz', 'inne rzeczy', 'innych rzeczy')}` : ''}</span><small class="mut">${esc(g.shop)}, ${zl(g.a)}, kupione ${dg(g.d)}</small><small class="${g.left < 4 ? 'bad' : 'mut'}">do ${dg(g.end)}, ${leftSay(g.left)}</small></span><div class="row">${g.ok ? act('ztk', 'Cofnij', { 'data-k': g.k }, 'gh') : act('ztk', 'Zostaje', { 'data-k': g.k }) + act('zwopen', 'Oddaję', { 'data-k': g.k })}</div></div>`;
    return `${dh('Do kiedy możesz oddać')}${A0.length ? `<div class="list">${A0.map(row).join('')}</div>` : '<p class="mut">Nic nie czeka na decyzję.</p>'}${B.length ? `<section class="f"><h3>Zostają</h3><div class="list">${B.map(row).join('')}</div></section>` : ''}<p class="sm mut">Liczę od daty zamówienia, prawo daje 14 dni od odbioru. Część rzeczy (np. bieliznę bez metki) sklep może odrzucić.</p><div>${act('ztset', 'Terminy sklepów', {}, 'gh')}</div>`;
  },
  sm() {
    const L = samePairs(), off = ui.smx; return `${dh('Czy to ten sam sklep?')}${L.length ? `<p>Odznacz pary, które się nie zgadzają. Więcej o nie nie zapytam.</p><div class="list">${L.map((q, i) => `<div class="li smp"><label class="sw"><input type="checkbox" data-a="smt" data-v="${esc(q.id)}" id="sm-${i}"${off.has(q.id) ? '' : ' checked'}><span><b>${esc(q.a.n)}</b><small>${esc(q.b.n)}, ${q.b.c} ${plur(q.b.c, 'wpis', 'wpisy', 'wpisów')}</small></span></label></div>`).join('')}</div><div class="row">${act('smsave', 'Połącz', {}, 'pri')}</div>` : `<p>Nie widzę już podwójnych nazw.</p><div class="row">${act('close', 'Gotowe', {}, 'pri')}</div>`}`;
  },
  nn() {
    const L = nnL(), Q = ui.nn, n = L.filter(x => Q[x.id]?.c || Q[x.id]?.n?.trim()).length; if (!L.length) return `${dh('Płatności bez nazwy')}<p>Wszystkie mają już nazwę.</p><div class="row">${act('close', 'Gotowe', {}, 'pri')}</div>`;
    const cs = [['', 'później'], ...rcCats().map(c => [c.id, c.name]), ...MVO, ['poza', 'Poza planem'], ...newCs()];
    return `${dh('Płatności bez nazwy')}<p>Bank nie podał sklepu. Uzupełnij te, które pamiętasz, reszta poczeka.</p>${L.map(x => { const q = Q[x.id] || {}, H = nnHit(x); return `<div class="bk nnr"><span>${dg(x.d)} ${x.d.slice(0, 4)}</span><b class="nw">${nf2.format(gross(x))}</b><div class="nnf"><input id="nn-n-${x.id}" data-nn="${x.id}" data-k="n" value="${esc(q.n || '')}" placeholder="Nazwa, np. sklep" maxlength="40" autocomplete="off" aria-label="Nazwa, ${dg(x.d)}"><select id="nn-c-${x.id}" data-nn="${x.id}" data-k="c" data-v="${esc(q.c || '')}" aria-label="Kategoria, ${dg(x.d)}">${cs.map(([a, t]) => opt(a, t, q.c || '')).join('')}</select></div>${H.map(g => `<div class="row sp nnh"><span>Może to ${esc(shn(g.P[0].shop) || g.P[0].note || 'zakup')}, ${nf2.format(g.a)} zł, ${dg(g.P[0].d)}</span>${act('nnm', 'Tak, to to', { 'data-v': x.id, 'data-k': g.k })}</div>`).join('')}</div>`; }).join('')}
    <div class="row skb">${act('nnsave', n ? `Zapisz ${n}` : 'Zapisz', { disabled: !n }, 'pri')}</div>`;
  },
  ppl() {
    const L = S.settings.ppl || [], G = pplSug();
    return `${dh('Osoby')}<p>Przelewy z tymi osobami, także na telefon, to rozliczenia. Nie liczę ich ani jako wydatków, ani jako przychodów.</p>
    ${L.length ? `<div class="list">${L.map((p, i) => `<div class="li pplr"><span>${esc(p.n)}</span><select id="ppl-${i}" data-ppl="${i}" data-v="${esc(p.r || '')}" aria-label="Kto to: ${esc(p.n)}">${opt('', 'bez opisu', p.r || '')}${ROLE.map(r => opt(r, r, p.r || '')).join('')}</select>${act('ppldel', '✕', { 'data-v': i, 'aria-label': 'Usuń: ' + p.n }, 'ic')}</div>`).join('')}</div>` : ''}
    ${F('Dodaj jedną albo kilka po przecinku', '<input id="ppl-in" autocomplete="off" placeholder="np. Jan Nowak kolega, Anna Nowak mama">')}<div class="row">${act('ppladd', 'Dodaj', {}, 'pri')}</div>
    ${G.length ? `<section class="f"><h3>Z Twoich przelewów</h3><div class="chips">${G.map(q => act('pplsug', '+ ' + esc(q.n), { 'data-v': q.n })).join('')}</div></section>` : ''}`;
  },
  cln() {
    const g = clnG(), N = L => sum(L, q => q.L.length), A1 = L => zl(sum(L, q => q.a)), q = ui.sp || {}, L = spOpts(), on = o => q['on' + o.n] ?? spOn(o), v = o => q[o.n] ?? String(o.avg), W = catName(webOther()), T = sum(L.filter(on), o => num(v(o)) || 0), have = planRow(M.add(today(), 1)).v[webOther()] || 0, n = N(g.ok) + N(g.own) + (ui.cln.low ? N(g.low) : 0), P = (n, a, b, c) => `${n} ${plur(n, a, b, c)}`;
    return `${dh('Posprzątaj historię')}${L.length ? `<section class="f"><h3>Nowe kategorie</h3><p class="mut">Zapisane zakupy przejdą do nich same. Kwota to plan na miesiąc, możesz ją zmienić.</p><div class="list">${L.map((o, i) => `<div class="li spr"><label class="sw"><input type="checkbox" data-a="spon" data-v="${i}" id="sp-on${i}"${on(o) ? ' checked' : ''}>${esc(o.n)}</label><input class="n" id="sp-a${i}" data-spa="${esc(o.n)}" inputmode="decimal" autocomplete="off" value="${esc(v(o))}" aria-label="Kwota na miesiąc: ${esc(o.n)}"${on(o) ? '' : ' disabled'}></div>`).join('')}</div><p>Razem <b class="nw">${zl(T)}</b> na miesiąc.${T - have >= 1 ? ` „${esc(W)}” ma w planie ${zl(have)}, więc plan wydatków wzrośnie o ${zl(T - have)}. I tak tyle wydajesz, tylko plan tego nie widział.` : ''}</p></section>` : ''}
    <section class="f"><h3>Płatności z banku</h3><ul class="pl">${g.ok.length ? `<li><b>${P(N(g.ok), 'płatność', 'płatności', 'płatności')}</b> z rozpoznanych sklepów dostanie czystą nazwę i kategorię.</li>` : ''}${g.own.length ? `<li><b>${P(N(g.own), 'operacja', 'operacje', 'operacji')}</b> na ${A1(g.own)} ${plur(N(g.own), 'zniknie', 'znikną', 'zniknie')} z wydatków i przychodów: gotówka z bankomatu, rozliczenia z ludźmi i przelewy między Twoimi kontami.</li>` : ''}</ul>
    ${g.low.length ? `<label class="sw"><input type="checkbox" data-a="clnlow"${ui.cln.low ? ' checked' : ''} id="cln-low">Drobne do 50 zł, których nie znam, zapisz jako „${esc(W)}”: ${N(g.low)} na ${A1(g.low)}</label>` : ''}</section>
    ${g.big.length || g.mix.length || g.back.length ? `<p class="mut">Do ręcznego sprawdzenia zostanie: ${[N(g.big) + N(g.mix) && P(N(g.big) + N(g.mix), 'większa płatność', 'większe płatności', 'większych płatności'), N(g.back) && P(N(g.back), 'wpływ', 'wpływy', 'wpływów')].filter(Boolean).join(' i ')}.</p>` : ''}
    <div class="row skb">${act('clngo', 'Posprzątaj', { disabled: !n && !L.some(on) }, 'pri')}<span class="mut">Całość cofniesz jednym kliknięciem.</span></div>`;
  },
  spl() {
    const L = spOpts(), W = catName(webOther()), q = ui.sp || {}, on = o => q['on' + o.n] ?? spOn(o), v = o => q[o.n] ?? String(o.avg), T = sum(L.filter(on), o => num(v(o)) || 0), n = L.filter(on).length, have = planRow(M.add(today(), 1)).v[webOther()] || 0, up = T - Math.min(T, have), oz = L.some(o => o.K[0] === HEAL && on(o)) && OZE();
    return `${dh(`Podziel „${esc(W)}”`)}<p class="mut">Każda zaznaczona rzecz dostanie własny budżet, a zapisane zakupy przejdą do niego same. Kwoty to średnia z ${L.n} mies., bez rzeczy droższych niż ${SPBIG} zł.</p>
    <div class="list">${L.map((o, i) => `<div class="li spr"><label class="sw"><input type="checkbox" data-a="spon" data-v="${i}" id="sp-on${i}"${on(o) ? ' checked' : ''}>${esc(o.n)}</label><input class="n" id="sp-a${i}" data-spa="${esc(o.n)}" inputmode="decimal" autocomplete="off" value="${esc(v(o))}" aria-label="Kwota na miesiąc: ${esc(o.n)}"${on(o) ? '' : ' disabled'}></div>`).join('')}</div>
    <p>Razem <b class="nw">${zl(T)}</b> na miesiąc.</p><p class="mut">${up >= 1 ? `W planie na przyszły miesiąc „${esc(W)}” ma ${zl(have)}, więc wydatki w planie wzrosną o ${zl(up)}. Te pieniądze i tak wydajesz, tylko plan ich nie widział.` : `Tyle samo odejmę od „${esc(W)}”, więc cały plan się nie zmieni.`}</p>${oz ? `<section class="f"><h3>${esc(oz.name)}</h3>${F('Płatność w aptece od tej kwoty zapisuj jako ' + esc(oz.name), `<input class="n" id="sp-oz" data-spa="oz" inputmode="decimal" autocomplete="off" value="${esc(q.oz ?? ozMin())}">`)}</section>` : ''}<div class="row">${act('splgo', n ? `Utwórz ${n} ${plur(n, 'budżet', 'budżety', 'budżetów')}` : 'Zaznacz coś', { disabled: !n }, 'pri')}</div>`;
  },
  eat() {
    const q = eatAvg(), e = ui.eat, n = catName(rcDef());
    return `${dh(`Rozdziel „${esc(n)}”`)}<p>„${esc(n)}” zostanie na zakupy do domu. Bary, restauracje i dowozy przejdą do „Jedzenie na mieście”, także te już zapisane.</p>
    <div class="form">${F(`${esc(n)}, plan na miesiąc`, `<input class="n" id="eat-h" inputmode="decimal" autocomplete="off" data-eat="h" value="${esc(e.h)}">`)}${F('Jedzenie na mieście, plan na miesiąc', `<input class="n" id="eat-e" inputmode="decimal" autocomplete="off" data-eat="e" value="${esc(e.e)}">`)}</div>
    <p>${q.n ? `Kwoty to średnia z ${q.n} mies. Teraz w planie masz ${zl(planRow(M.add(today(), 1)).v[rcDef()] || 0)}.` : ''}${q.top.length ? ` Najwięcej na mieście: ${q.top.map(t => `${esc(t[0])} ${zl(t[1])}`).join(', ')}.` : ''}</p>
    <div class="row skb">${act('eatgo', 'Rozdziel', {}, 'pri')}${act('eatno', 'Zostaw razem', {}, 'gh')}</div>`;
  },
  dep(d) {
    const a = S.accounts.find(q => q.id === d.i); if (!a) return dh('Lokata'); const p = `accounts.#${a.id}`, n = depNet(a);
    return `${dh(esc(a.name))}<div class="form">${F('Kwota', inp(p + '.amt', { l: 'Kwota' }))}${F('Oprocentowanie roczne (%)', inp(p + '.rate', { t: 'opt', ph: 'np. 5', l: 'Oprocentowanie roczne' }))}${F('Początek lokaty', DATE('depf-' + a.id, a.from, 'Początek lokaty', { 'data-d': p + '.from' }))}${F('Koniec lokaty', DATE('lok-' + a.id, a.until, 'Koniec lokaty', { 'data-d': p + '.until' }))}</div>
    <p>${n ? n.all != null ? `Zysk za ${n.days} ${plur(n.days, 'dzień', 'dni', 'dni')}: ok. <b class="nw">${zl(n.all)}</b> na rękę, po 19% podatku.` : `Zysk: ok. <b class="nw">${zl(n.mon)}</b> miesięcznie na rękę, po 19% podatku.${a.until ? ' Wpisz początek, a policzę cały okres.' : ''}` : 'Dla zwykłego konta oszczędnościowego daty zostaw puste.'}</p>
    <div class="row skb">${act('close', 'Gotowe', {}, 'pri')}${a.until || +a.rate ? act('nountil', 'Usuń z listy', { 'data-v': a.id }, 'gh') : ''}</div>`;
  },
  kont(d) {
    const V = kontChk(), ms = d.m ? [d.m] : Object.keys(V.m).filter(m => Object.values(V.m[m]).some(q => q.no.length || q.sal === 0)).sort().reverse(), B = V.bad.filter(g => !d.m || g.d.startsWith(d.m)), row = o => `<div class="rc"><div class="row sp"><span>${esc(o.n || 'Przelew')}<small class="mut" style="display:block">${dg(o.d)}, ${esc(kontNm(S.kont[o.k].n))}</small></span><b class="nw">${o.a > 0 ? '+' : '−'}${nf2.format(Math.abs(o.a))}</b></div>${(t => t ? `<p class="mut">Taka kwota już jest: ${esc(t.shop)}, ${dg(t.d)}.</p><div class="row">${act('kontok', 'To ta sama', { 'data-v': o.id, 'data-k': 'x' }, 'pri')}</div>` : '')(kontTwin(o))}<div class="row">${o.a < 0 ? act('kontok', 'To wydatek', { 'data-v': o.id, 'data-k': 'w' }, kontTwin(o) ? 'gh' : 'pri') : act('kontok', 'Ktoś oddał albo zwrot', { 'data-v': o.id, 'data-k': 'r' }, 'pri') + act('kontok', 'Przychód', { 'data-v': o.id, 'data-k': 'p' }, 'gh')}${act('kontok', 'Między moimi kontami', { 'data-v': o.id, 'data-k': 't' }, 'gh')}</div></div>`;
    const acc = q => { const c = esc(q.cur || 'zł'), f = v => `${v < 0 ? '−' : ''}${nf2.format(Math.abs(v))} ${c}`; return `<section class="f"><h3>${esc(kontNm(q.n))}</h3><p class="${q.sal === 0 ? 'bad' : 'mut'}">${q.sal === 0 ? `Saldo różni się o ${f(Math.abs(q.diff))}. Brakuje części operacji z tego miesiąca, pobierz je jeszcze raz.` : q.sal ? 'Saldo zgadza się co do grosza.' : 'Nie mam sald z całego miesiąca, więc sprawdzam tylko operacje.'}${q.part ? ` Mam dane ${q.part}.` : ''}</p>${d.m ? `<div class="list">${[['Wpłynęło', q.in], ['Wyszło', -q.out]].map(([t, v]) => `<div class="kzr"><span>${t}</span><b class="nw">${f(v)}</b></div>`).join('')}${Object.entries(KP1).filter(([t]) => q.by[t] != null).map(([t, n]) => `<div class="kzr"><span class="mut">${n}</span><span class="nw mut">${f(q.by[t])}</span></div>`).join('')}</div>` : ''}${q.no.length ? `<p><b>Bez miejsca: ${q.no.length}</b></p>${q.no.map(row).join('')}` : ''}</section>`; };
    return `${dh(d.m ? `${cap(mn(d.m))}: zgodność z bankiem` : 'Zgodność z bankiem')}${ms.map(m => `${d.m ? '' : `<h3>${cap(mn(m))}</h3>`}${Object.values(V.m[m] || {}).filter(q => d.m ? q.c || q.sal === 0 : q.no.length || q.sal === 0).map(acc).join('')}`).join('')}${B.length ? `<section class="f"><h3>Inna kwota niż w banku</h3>${B.map(g => `<div class="rc"><div class="row sp"><span>${esc(g.n)}<small class="mut" style="display:block">${dg(g.d)}, zapisane ${nf2.format(g.a)} zł, w banku ${nf2.format(g.b)} zł</small></span></div></div>`).join('')}</section>` : ''}${ms.length || B.length ? '' : '<p>Wszystko się zgadza.</p>'}`;
  },
  konty() {
    const L = Object.entries(S.kont || {}).sort(([, a], [, b]) => b.o.length - a.o.length), E = L.filter(([, K]) => !K.o.length).length;
    return `${dh('Konta z banku')}<p class="mut">Usuwasz tylko salda i listę operacji do sprawdzania zgodności. Zapisane wydatki i przychody zostają.</p>${E ? `<div>${act('kontdel', `Usuń puste (${E})`, { 'data-v': '*' }, 'pri')}</div>` : ''}<div>${L.map(([k, K]) => { const n = K.o.length, sure = ui.kdel === k; return `<div class="ib"><span><b>${esc(kontNm(K.n))}</b><small>${n ? `${n0(n)} ${plur(n, 'operacja', 'operacje', 'operacji')}, od ${dg(K.o[0].d)} ${K.o[0].d.slice(0, 4)} do ${dg(K.o.at(-1).d)} ${K.o.at(-1).d.slice(0, 4)}` : 'puste, bez operacji'}${sure ? '. Wróci, gdy znowu wczytasz wyciąg z tego konta.' : ''}</small></span>${act('kontdel', sure ? 'Na pewno usuń' : 'Usuń', { 'data-v': k }, sure ? 'pri' : 'gh')}</div>`; }).join('') || '<p>Nie ma tu żadnego konta.</p>'}</div>`;
  },
  popr() {
    const q = ui.popr; if (!q) return ''; const n = q.L.filter((g, i) => !q.off[i]).length;
    return `${dh('Poprawki do Twoich danych')}<p>Najpierw zapiszę kopię, a wszystko cofniesz jednym kliknięciem. Wyłącz to, czego nie chcesz.</p><div class="list">${q.L.map((g, i) => `<label class="li popr"><input type="checkbox" data-popr="${i}"${q.off[i] ? '' : ' checked'}><span>${esc(g.t)}${g.s ? `<small class="mut">${esc(g.s)}</small>` : ''}</span></label>`).join('')}</div><div class="row skb">${act('poprgo', `Zastosuj (${n})`, { disabled: !n }, 'pri')}${act('close', 'Anuluj', {}, 'gh')}</div>`;
  },
  orph() {
    setTimeout(orFind, 0); const L = orph(), kn = L.filter(g => orF[g.id]), cs = [...rcCats().map(c => [c.id, c.name]), ['poza', 'Poza planem']];
    return `${dh('Zakupy bez kategorii')}${!L.length ? '<p>Wszystkie zakupy mają kategorię.</p>' : `<p>Kategoria zniknęła z planu, ale zakupy zostały. Przywróć ją albo przenieś zakupy do innej.</p>${orB ? '<p role="status">Szukam jej w kopiach z ostatnich dni…</p>' : ''}${kn.length > 1 ? `<div>${act('orall', `Przywróć wszystkie z kopii (${kn.length})`, {}, 'pri')}</div>` : ''}${L.map(g => `<section class="f"><h3>${g.n} ${plur(g.n, 'zakup', 'zakupy', 'zakupów')}, ${zl(g.a)}</h3><p>${g.top.map(([n, a]) => `${esc(n)} ${n0(a)}`).join(', ')}</p>
    <div class="form">${F('Nazwa kategorii', `<input id="orn-${esc(g.id)}" data-orn="${esc(g.id)}" autocomplete="off" value="${esc(ui.orn?.[g.id] ?? orF[g.id]?.name ?? g.nm)}">`)}${F('Albo przenieś do', `<select id="orm-${esc(g.id)}" data-orm="${esc(g.id)}">${opt('', 'wybierz', '')}${cs.map(([v, t]) => opt(v, t, '')).join('')}</select>`)}</div><p>${orF[g.id] ? 'Nazwę i kwoty w planie mam z kopii.' : `W planie wpiszę ${zl(g.avg)} na miesiąc, tyle zwykle wychodzi. Zmienisz to w Budżecie.`}</p><div>${act('orback', 'Przywróć kategorię', { 'data-v': g.id }, 'pri')}</div></section>`).join('')}`}`;
  },
  delst({ i, p }) {
    const x = S.streams.find(q => q.id === i); if (!x) return ''; const L = allTx().filter(t => t.cat === i), W = webOther(), cs = [...rcCats().filter(c => c.id !== i).map(c => [c.id, c.name]), ['poza', 'Poza planem']];
    return `${dh(`Usuń „${esc(x.name)}”`)}<p>Jest tu ${L.length} ${plur(L.length, 'zapisany zakup', 'zapisane zakupy', 'zapisanych zakupów')} na ${zl(sum(L, t => t.amt))}. Gdzie je przenieść?</p><div class="form">${F('Przenieś do', `<select id="delto">${cs.map(([v, t]) => opt(v, t, W === i ? 'poza' : W)).join('')}</select>`)}</div><div class="row skb">${act('delgo', 'Przenieś i usuń', { 'data-v': i, 'data-p': p }, 'pri')}${act('close', 'Anuluj', {}, 'gh')}</div>`;
  },
  zwr() { return dh('Zwroty') + zwrBody(); },
  zrp() {
    const q = Insights.fold(ui.zrq || '').trim(), L = retL().filter(g => !q || Insights.fold([shn(g.shop), g.shop, ...g.it.map(l => l.n)].join(' ')).includes(q)), n = ui.zrm ? 200 : 15;
    return `${dh('Co oddajesz?')}<input id="zrq" type="search" data-ui="zrq" data-live="1" value="${esc(ui.zrq || '')}" placeholder="Szukaj sklepu albo rzeczy" aria-label="Szukaj zakupu">${L.length ? `<div class="list">${L.slice(0, n).map(g => `<button type="button" class="li zli" data-a="zwopen" data-k="${esc(g.k)}"><span><b>${esc(shn(g.shop) || 'Zakup')}</b><small class="mut" style="display:block">${esc([dg(g.d), zTop(g)].filter(Boolean).join(', '))}</small></span><b class="nw">${nf2.format(g.sum)}</b></button>`).join('')}</div>${L.length > n ? `<div>${act('zrm', `Pokaż więcej (${L.length - n})`, {}, 'gh')}</div>` : ''}` : '<p>Nie ma takiego zakupu z ostatnich 60 dni.</p>'}`;
  },
  zw() {
    const z = ui.zw, g = z && zGroup(z.k); if (!g) return ''; const v = num(z.a) || 0;
    const zr = z.r && S.receivables.find(q => q.id === z.r), rest = zr ? R.r2((+zr.amt || 0) - v) : 0;
    return `${dh('Zwrot')}<p class="mut">${esc(g.shop)}, ${dg(g.d)}, zapłacone ${zl(g.sum)}</p>${zr ? `<p>Łączysz z wpisem <b>„${esc(zr.name)}”</b>, ${zl(+zr.amt || 0)}.${v > 0 && rest > Math.max(5, zr.amt * .05) ? ` Reszta, ${zl(rest)}, zostanie osobno.` : ''}</p>` : ''}
    ${g.it.length > 1 ? `<div><h3>Co oddajesz?</h3>${g.it.map((l, i) => l.a > 0 && !(zr && l.z) ? `<label class="ml"><input type="checkbox" data-zwp="${i}"${z.p.includes(i) ? ' checked' : ''}><span class="row sp"><b>${esc(l.n)}</b><span class="nw">${nf2.format(l.a)}</span></span></label>` : '').join('')}</div>` : ''}
    ${F('Kwota zwrotu', `<input class="n amt" id="zw-a" data-zwa="1" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(z.a)}" aria-label="Kwota zwrotu">`)}
    <div class="row">${act('zwall', 'Cały zakup')}</div><p class="mut">${v ? `Wydatek zmaleje do ${nf2.format(Math.max(0, R.r2(g.sum - v - (zr ? g.zw : 0))))} zł, a reszta będzie zamrożona, dopóki nie wróci albo nie zdecydujesz, że rzecz zostaje.` : 'Kwota do oddania nie liczy się jako wydatek.'}</p>${F('Do kiedy możesz oddać', DATE('zw-t', z.t, 'Do kiedy możesz oddać', { 'data-zwt': '1' }))}
    <div class="row">${act('zwsave', 'Zamierzam oddać', { 'data-v': 'plan' }, zr || g.z?.w && !g.z.t ? '' : 'pri')}${act('zwsave', 'Odesłane, czekam', { 'data-v': 'wait' }, zr || g.z?.w && !g.z.t ? 'pri' : '')}${act('zwsave', 'Pieniądze przyszły')}${!zr && (g.zw || g.z?.w) ? act('zwsave', 'Usuń zwrot', { 'data-v': 'del' }, 'gh') : ''}</div>`;
  },
  rc() {
    const L = ui.rc, dup = rcDups(), ok = rcOks(), big = ok.length > 6, wait = ui.recv ? `<div class="note" role="status"><span><b>Rozpoznaję produkty z ${ui.recv.n} ${plur(ui.recv.n, 'paragonu', 'paragonów', 'paragonów')}: ${ui.recv.p}%</b><br>Może potrwać kilka minut. Nic nie zginie, nawet jeśli zamkniesz stronę.</span></div>` : ''; if (!L.length && !ui.rz.length) return wait && dh('Paragony') + wait;
    const cs = [...rcCats(), { id: 'poza', name: 'Poza planem' }].map(q => [q.id, q.name]), nm = Object.fromEntries(cs);
    const by = {}; if (big) ok.forEach(q => { const g = by[q.shop] ||= [0, 0]; g[0]++; g[1] += q.total; }); const ds = ok.map(q => q.d).sort(), rz = ui.rz.filter(z => z.k), save = !ok.length && ui.rz.length ? act('rcsave', rz.length > 1 ? `Zapisz ${rz.length} ${plur(rz.length, 'zwrot', 'zwroty', 'zwrotów')}` : rz.length ? 'Zapisz zwrot' : 'Pomiń zwroty', {}, 'pri') : ok.length ? act('rcsave', ok.length > 1 ? `Zapisz ${ok.length} ${plur(ok.length, 'paragon', 'paragony', 'paragonów')}` : 'Zapisz', {}, 'pri') : '', max = ui.rcAll ? 1e9 : 5;
    const er = L.filter(q => q.st === 'err').length;
    return `${dh(L.length ? 'Paragony' : 'Zwroty')}${wait}${ui.rz.length ? `<section class="f">${L.length ? '<h3>Zwroty</h3>' : ''}<p class="sm mut">Wydatek zmaleje o oddaną kwotę.</p>${ui.rz.map(z => { const v = z.a || z.w, G = z.src === 'm' ? zBuys(z.d, v) : []; return `<div class="bk"><span>${esc(z.shop)}<small>${z.src === 'm' ? `mail ${dg(z.d)}` : `zakup ${dg(z.d)}`}${z.w ? z.a ? `, czeka jeszcze ${nf2.format(z.w)}` : ', pieniądze w drodze' : ''}${z.q ? ', sklep nie podał kwoty' : ''}</small></span><b class="nw">${v ? '+' + nf2.format(v) : '?'}</b>${z.src === 'm' ? `<select id="rz-${z.id}" data-rz="${z.id}" data-v="${esc(z.k)}" aria-label="Zwrot za">${opt('', 'pomiń', z.k)}${G.sort((a, b) => zNear(b, z.shop) - zNear(a, z.shop)).slice(0, 60).map(g => opt(g.k, zLab(g), z.k)).join('')}</select>` : z.q ? act('zwopen', 'Wskaż produkty', { 'data-k': z.k }) : act('rzdel', 'Pomiń', { 'data-v': z.id }, 'gh')}</div>`; }).join('')}</section>` : ''}${er > 1 ? `<div>${act('rcclean', `Usuń nieodczytane (${er})`)}</div>` : ''}${big ? `<p>Z okresu od ${dg(ds[0])} ${ds[0].slice(0, 4)} do ${dg(ds.at(-1))} ${ds.at(-1).slice(0, 4)}, razem <b>${zl(sum(ok, q => q.total))}</b></p><div>${Object.entries(by).map(([s, [n, v]]) => `<div class="row sp"><span>${esc(s)}: <b>${n}</b></span><span class="nw">${zl(v)}</span></div>`).join('')}</div><div class="row">${save}</div>${ai ? '<p class="mut">Możesz zapisać od razu. Nazwy i kategorie produktów rozpoznam potem w tle.</p>' : ''}` : ''}${(big ? L.slice(0, max) : L).map(q => {
      if (q.st === 'wait' || q.st === 'work') return `<div class="rc"><b>${esc(q.name)}</b><p class="mut">${q.st === 'work' ? 'Czytam… zwykle do minuty.' : 'Czeka w kolejce.'}</p></div>`;
      if (q.st === 'err') return `<div class="rc"><b>${esc(q.name)}</b><p class="bad">${esc(q.msg)}</p><div class="row">${act('rcagain', 'Spróbuj ponownie', { 'data-v': q.id })}${act('rcdel', 'Usuń', { 'data-v': q.id }, 'gh')}</div></div>`;
      const g = {}; q.lines.forEach(l => g[l.c] = R.r2((g[l.c] || 0) + l.a)); const op = ui.rcOpen === q.id;
      return `<div class="rc"><div class="row sp"><b>${esc(q.shop)}</b><b class="nw">${nf2.format(q.total)} zł</b></div>${q.fx ? `<p class="mut">${fxSay(q.fx)}</p>` : ''}${q.ref ? `<p class="mut">${[q.ref.a ? `Zwrot ${nf2.format(q.ref.a)} zł${q.ref.a >= q.total - .005 ? ', czyli całość' : ''}.` : '', q.ref.w ? `Czekasz na ${nf2.format(q.ref.w)} zł.` : '', q.ref.q ? 'Jest zwrot, ale sklep nie podał kwoty. Po zapisie wskażesz produkty w Zakupach.' : ''].filter(Boolean).join(' ')}</p>` : ''}
        <div class="form">${F('Sklep', `<input id="rs-${q.id}" data-rq="${q.id}" data-k="shop" value="${esc(q.shop)}" aria-label="Sklep">`)}${F(q.nod ? 'Data (nie było jej na paragonie)' : 'Data', DATE('rd-' + q.id, q.d, 'Data', { 'data-rq': q.id, 'data-k': 'd' }))}</div>
        ${dup.has(q) ? '<p class="bad">Ten paragon już jest. Nie zapiszę go drugi raz.</p>' : ''}${q.rest >= .01 ? `<p class="bad">Pozycje nie sumują się do kwoty. Różnica: ${nf2.format(q.rest)} zł.</p>` : ''}
        ${!dup.has(q) ? (t => t ? `<p class="bad">Taka sama kwota już jest: ${esc(t.shop)}, ${dg(t.d)}. ${q.sure ? 'Zapiszę mimo to.' : 'Nie zapiszę drugi raz.'}</p>${q.sure ? '' : `<div>${act('rcsure', 'To osobny zakup', { 'data-v': q.id })}</div>`}` : (b => b ? `<p class="mut">Połączę z płatnością z banku: ${esc(b[2].shop || b[2].note || 'przelew')}, ${dg(b[2].d)}${b[3] ? ` i ${b[3].length} ${plur(b[3].length, 'kolejną', 'kolejnymi', 'kolejnymi')}` : ''}.</p>` : '')(q.gm || q.on || q.fx ? mailBank(S, q) : null))(rcTwin(q)) : ''}
        <p>${Object.entries(g).map(([c, v]) => `${esc(nm[c] || 'Poza planem')} <b>${nf2.format(v)}</b>`).join(', ')}</p>
        <div class="row">${act('rcopen', op ? 'Schowaj pozycje' : `Pokaż pozycje (${q.lines.length})`, { 'data-v': q.id, 'aria-expanded': String(op) })}${act('rcdel', 'Usuń', { 'data-v': q.id }, 'gh')}</div>
        ${op ? `<div>${q.lines.map((l, i) => `<div class="rl"><span>${esc(l.n)}</span><span class="r nw">${nf2.format(l.a)}</span><select id="rl-${q.id}-${i}" data-rq="${q.id}" data-i="${i}" data-v="${esc(l.c)}" aria-label="Kategoria: ${esc(l.n)}">${cs.map(([v, t]) => opt(v, t, l.c)).join('')}</select></div>`).join('')}</div>` : ''}</div>`;
    }).join('')}<div class="row">${big && L.length > max ? act('rcall', `Przejrzyj wszystkie (${L.length})`) : big && ui.rcAll || !big ? save : ''}${rcBtns()}</div>`;
  },
  group({ id }) {
    const g = S.groups.find(q => q.id === id); if (!g) return ''; const p = `groups.#${id}`, used = S.streams.some(x => x.grp === id) || S.loans.some(l => l.grp === id);
    return `${dh(esc(g.name))}<div class="form">${F('Nazwa', txt(p + '.name'))}${F('Rodzaj', sel(p + '.type', [['in', 'przychód'], ['out', 'wydatek'], ['ret', 'odkładanie na emeryturę']], 'Rodzaj'))}</div><div class="row">${UP(p, S.groups.indexOf(g)).replace('>↑<', ' style="width:auto;padding:0 14px">Przesuń wyżej<')}${act('del', 'Usuń grupę', { 'data-p': p, disabled: used }, 'gh')}</div>${used ? '<p class="sm mut">Usuniesz ją, gdy będzie pusta.</p>' : ''}`;
  },
  tx() {
    const t = ui.tx, c = calc(), use = {}; if (!t) return '';
    for (const m in S.tx) for (const x of S.tx[m]) use[x.cat] = (use[x.cat] || 0) + 1;
    const cats = c.items.filter(i => i.type !== 'in' && i.part !== 'buy').sort((a, b) => (use[b.id] || 0) - (use[a.id] || 0) || daily(b) - daily(a));
    const top = t.all || cats.length < 8 ? cats : cats.filter((i, k) => k < 5 || i.id === t.cat);
    const m = (t.d || iso()).slice(0, 7), it = t.cat && item(t.cat), p = it ? planRow(m).v[t.cat] || 0 : 0, was = it ? spent(m, t.cat) - (t.id && t.om === m ? t.oa : 0) : 0;
    const quick = t.id || !ai || !FIN ? '' : `<div class="qr">${area('add', 'np. wczoraj taxi 45 i kawa 12', 'Wydatki jednym zdaniem', 'aiadd')}<div class="row">${act('aiadd', ui.adding ? 'Czytam…' : 'Rozpisz', { disabled: !!ui.adding })}<span class="mut">Możesz też podyktować z klawiatury.</span></div></div>`;
    return `${dh(t.id ? 'Popraw wpis' : 'Dodaj wydatek')}${t.shop ? `<div class="row sp shl"><span><b>${esc(shn(t.shop))}</b>${shn(t.shop) !== t.shop ? `<small class="mut">w banku: ${esc(t.shop)}</small>` : ''}</span>${Bank.shop(t.shop) !== Bank.NONAME ? act('sh', 'Nazwa i zasada', { 'data-v': t.shop }) : ''}</div>` : ''}<div class="amtr">${F('Kwota', `<input class="n amt" id="tx-amt" data-tx="amt" inputmode="decimal" autocomplete="off" autofocus placeholder="0" value="${esc(t.amt)}" aria-label="Kwota">`)}${t.id ? '' : F('Waluta', `<select id="tx-cur" data-tx="cur" data-v="${esc(t.cur || 'PLN')}" aria-label="Waluta">${opt('PLN', 'zł', t.cur || 'PLN')}${CURS.map(c => opt(c, c, t.cur)).join('')}</select>`)}</div>${t.fx ? `<p class="mut">${fxSay(t.fx)}</p>` : t.cur && t.cur !== 'PLN' ? '<p class="mut">Przeliczę po średnim kursie NBP z dnia zakupu.</p>' : ''}${t.id ? '' : `<div class="row wact">${wAdd()}</div>`}${quick}
    <div class="f"><span>Na co</span><div class="chips">${top.map(i => act('txcat', esc(i.name), { 'data-v': i.id, 'aria-pressed': String(t.cat === i.id) })).join('')}${act('txcat', 'Poza planem', { 'data-v': '', 'aria-pressed': String(t.cat === '') })}${cats.length > top.length || t.all ? act('txall1', t.all ? 'Mniej ▴' : 'Więcej ▾', { 'aria-expanded': String(!!t.all) }) : ''}</div></div>
    ${it?.jar ? `<p class="mut">W skarbonce ${n0(jarBal(it.jar) + (t.id && isJar(t.ocat) && t.ocat === t.cat ? t.oa : 0))} zł. Ten wydatek nie obciąży budżetu.</p>` : it && jarCat(t.cat, m) ? `<p class="mut">Zejdzie ze skarbonki. Jest w niej ${zl(jarBal(S.jars.find(j => j.id === it.x.jar)))}.</p>` : it ? `<p class="mut">W ${ml(m)}: wydane ${n0(was)} z ${n0(p)}, zostało ${n0(p - was)}.</p>` : ''}
    <div class="form">${F('Kiedy', DATE('tx-d', t.d || iso(), 'Data', { 'data-tx': 'd' }))}${F('Notatka', `<input id="tx-note" data-tx="note" autocomplete="off" value="${esc(t.note)}" placeholder="np. Biedronka" aria-label="Notatka">`)}</div>
    <label class="sw"><input type="checkbox" id="tx-split" data-tx="split"${t.split ? ' checked' : ''}>Płaciłem też za znajomych</label>
    ${t.split ? `<div class="rc"><div class="row">${shares('txshare', {}).replace(/<button[^>]*data-k="1".*?<\/button>/, '')}</div><div class="form">${F('Moja część', `<input class="n" id="tx-my" data-tx="my" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(t.my || '')}">`)}${F('Kto oddaje', `<input id="tx-who" data-tx="who" autocomplete="off" value="${esc(t.who || '')}" placeholder="np. Michał">`)}${F('Już oddali', `<input class="n" id="tx-back" data-tx="back" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(t.back || '')}">`)}</div><p class="mut">Do budżetu liczy się tylko Twoja część.${num(t.amt) && num(t.my) != null && t.my ? ` Znajomi mają oddać ${nf2.format(Math.max(0, R.r2(num(t.amt) - num(t.my) - (num(t.back) || 0))))} zł.` : ''}</p></div>` : ''}
    ${t.it ? `<div><h3>Z paragonu</h3>${rcL(t.it)}${rcRaw(t.it)}</div>` : ''}
    <div class="row skb">${act('txsave', 'Zapisz', {}, 'pri')}${t.id ? act('zwopen', 'Zwrot', { 'data-k': t.k }) + act('propen', 'Prezent', { 'data-k': t.k }) + act('txdel', 'Usuń', {}, 'gh') : act('txsave', 'Zapisz i dodaj kolejny', { 'data-v': 'more' })}</div>`;
  },
  jar({ id }) {
    const j = S.jars.find(q => q.id === id); if (!j) return ''; const p = `jars.#${id}`, b = jarBal(j), pl = jarPlan(j), H = [...(j.log || []).map(q => ({ d: q.d, a: q.amt, n: q.o ? (q.amt > 0 ? 'Przełożone z: ' : 'Przełożone do: ') + (S.jars.find(z => z.id === q.o)?.name || 'usuniętej skarbonki') : q.amt > 0 ? 'Dołożone' : 'Wyjęte' })), ...allTx().filter(x => jarTx(x) === id).map(x => ({ d: x.d, a: -x.amt, n: x.shop || x.note || 'Wydatek' }))].sort((x, y) => x.d < y.d ? 1 : -1).slice(0, 12);
    return `${dh(esc(j.name))}<p class="mut">W środku: <b class="nw">${zl(b)}</b>${pl.say ? '. ' + pl.say : ''}</p>
    <div class="form">${F('Nazwa', txt(p + '.name'))}${F('Odkładaj co miesiąc', `<input class="n" id="jm-${esc(id)}" data-jmon="${esc(id)}" inputmode="decimal" autocomplete="off" value="${nfi.format(jarMon(j))}" aria-label="Odkładaj co miesiąc">`)}${F('Było na początku', inp(p + '.amt'))}${Engine.jarLoan(S, j) ? '' : F('Cel (niekonieczny)', inp(p + '.goal', { t: 'opt', ph: 'bez celu' })) + F('Na kiedy', mf(p + '.by', 'Na kiedy', 'bez terminu'))}${F('Gdzie leżą pieniądze', sel(p + '.acc', [['', 'na zwykłych kontach'], ...S.accounts.filter(a => !a.link).map(a => [a.id, a.name])], 'Gdzie leżą pieniądze'))}</div>
    ${Engine.jarLoan(S, j) ? `<div class="row sp"><span>Idzie na mieszkanie, ${mn(jarBy(j))}.</span>${act('go', 'Mieszkanie', { 'data-v': 'kredyt' }, 'gh')}</div>` : ''}${j.steps.at(-1)?.from > today() ? `<p class="sm mut">Nowa kwota działa od ${mn(j.steps.at(-1).from).replace(/^./, q => q.toLowerCase())}.</p>` : ''}${pl.need ? act('jarset', `Odkładaj ${n0(pl.need)} zł, żeby zdążyć`, { 'data-v': id, 'data-i': pl.need }) : ''}
    <label class="sw">${sw(p + '.stop', 'Przestań po osiągnięciu celu')}Przestań odkładać po osiągnięciu celu</label>
    <div class="f"><span>Kolor</span><div class="chips dots">${JARC.map((k, i) => `<button type="button" data-a="jarcol" data-v="${esc(id)}" data-i="${k}" aria-pressed="${jc(j) === k}" aria-label="Kolor ${i + 1}"><i style="--c:var(--${k})"></i></button>`).join('')}</div></div>
    <div class="row">${act('jarmv', 'Dołóż lub wyjmij', { 'data-v': id }, 'pri')}${Engine.jarLoan(S, j) ? '' : act('tx', 'Wydaj', { 'data-c': jarSp(id) })}</div>${Engine.jarLoan(S, j) ? '' : `<div class="f"><span>Zakupy z tych kategorii schodzą ze skarbonki</span><div class="chips">${[...S.streams.filter(x => x.jar === id), ...noAmt().map(i => i.x)].map(x => act('jarcat', esc(x.name), { 'data-v': id, 'data-i': x.id, 'aria-pressed': String(x.jar === id) })).join('')}</div>${S.streams.some(x => x.jar === id && x.jf > today()) ? `<small class="mut">Liczę od ${GEN[M.mon(M.add(today(), 1)) - 1]}, bo w tym miesiącu wydałeś już więcej, niż jest w skarbonce.</small>` : ''}</div>`}
    ${H.length ? `<div><h3>Ostatnie ruchy</h3>${H.map(q => `<div class="row sp" style="min-height:36px"><span>${esc(q.n)} <span class="mut sm">${dg(q.d)}</span></span><span class="nw">${q.a > 0 ? '+' : '−'}${nf2.format(Math.abs(q.a))}</span></div>`).join('')}</div>` : ''}
    <div class="row">${act('jardel', 'Usuń skarbonkę', { 'data-v': id }, 'gh')}</div>`;
  },
  jarmv({ id }) {
    const j = S.jars.find(q => q.id === id), t = ui.jm; if (!j || !t) return ''; const o = S.jars.filter(q => q !== j), out = t.k === 'out';
    return `${dh(esc(j.name) + ': ' + zl(jarBal(j)))}${seg('jarmk', [['in', 'Dołóż'], ['out', 'Wyjmij']], t.k)}${F('Kwota', `<input class="n amt" id="jm-amt" data-jm="amt" inputmode="decimal" autocomplete="off" autofocus placeholder="0" value="${esc(t.amt)}" aria-label="Kwota">`)}${o.length ? F(out ? 'Dokąd' : 'Skąd', `<select id="jm-o" data-jm="o" data-v="${esc(t.o)}" aria-label="${out ? 'Dokąd' : 'Skąd'}">${opt('', 'wolne pieniądze', t.o)}${o.map(q => opt(q.id, `${q.name}, ${n0(jarBal(q))} zł`, t.o)).join('')}</select>`) : ''}<p class="sm mut">Wolne teraz: ${zl(calc().now)}. Zakup ze skarbonki zapisz przez „Wydaj”.</p><div class="row">${act('jarok', out ? 'Wyjmij' : 'Dołóż', {}, 'pri')}</div>`;
  },
  buy({ id }) {
    const b = buyL().find(q => q.id === id); if (!b) return ''; const p = `lista.buy.#${id}`, q = buyPlan()[id], j = S.jars.find(z => z.id === b.jar);
    return `${dh('Do kupienia')}${F('Co', txt(p + '.n', 'Co'))}${F('Cena (niekonieczna)', inp(p + '.a', { v: +b.a ? nfi.format(b.a) : '', l: 'Cena', ph: 'nie wiem' }))}${buyJars().length ? F('Skarbonka (niekonieczna)', sel(p + '.jar', [['', 'żadna'], ...buyJars().map(z => [z.id, z.name])], 'Skarbonka', b.jar || '')) : ''}${b.ok || !q ? '' : `<p>${q.ok ? `W skarbonce ${esc(j.name)} są już na to pieniądze.` : `W skarbonce ${esc(j.name)} brakuje jeszcze ${zl(q.miss)}${q.m ? `. Przy obecnych wpłatach uzbierasz w ${buyM(q.m)}` : ''}.`}</p>`}<div class="row">${act('close', 'Gotowe', {}, 'pri')}${act('buydel', 'Usuń', { 'data-v': id }, 'gh')}</div>`;
  },
  task({ id }) {
    const t = S.todo.tasks.find(q => q.id === id); if (!t) return ''; const p = `todo.tasks.#${id}`;
    return `${dh('Przypomnienie')}<div class="form">${F('Co', txt(p + '.name', 'Co'))}${F('Powtarzaj', sel(p + '.every', [[0, 'tylko raz'], [1, 'co miesiąc'], [3, 'co kwartał'], [6, 'co pół roku'], [12, 'co rok']], 'Powtarzaj'))}${F(+t.every ? 'Pierwszy raz' : 'Miesiąc', mf(p + '.m', 'Miesiąc'))}${F('Dzień (niekonieczny)', inp(p + '.day', { v: +t.day ? t.day : '', l: 'Dzień' }))}</div><div class="row">${act('close', 'Gotowe', {}, 'pri')}${act('del', 'Usuń', { 'data-p': p }, 'gh')}</div>`;
  },
  back({ id }) {
    const r = S.receivables.find(q => q.id === id); if (!r) return '';
    return `${dh((r.kind === 'Zwroty' ? 'Wróciło: ' : 'Na konto: ') + zl(r.amt))}<p class="mut">${esc(r.name)} – na które konto?</p><div class="list">${S.accounts.filter(a => !a.link).map(a => act('back', `<span>${esc(a.name)}</span><span class="r mut">${n0(a.amt)} → ${n0(a.amt + r.amt)}</span>`, { 'data-v': id, 'data-i': a.id, style: 'grid-template-columns:1fr auto;min-height:52px' }, 'li item')).join('')}</div>${r.kind === 'Zwroty' ? `<div>${act('backno', 'Już jest w saldzie', { 'data-v': id }, 'gh')}</div>` : ''}`;
  },
  paid({ id, m }) {
    const p = paidPlan(id, m); if (!p) return `${dh('Zapłata')}<p>Ta zapłata jest już rozliczona.</p><div class="row">${act('close', 'Gotowe', {}, 'pri')}</div>`;
    return `${dh(`${esc(p.k.name)}: zapłata za ${monN(m)}`)}${p.L.length ? `<p>${p.L.map(o => `Wpłynęło ${nf2.format(o.amt)} zł, ${dg(o.d)}.`).join(' ')}</p>` : ''}
    <div class="form">${F('Twoja część, po VAT, ZUS i podatku', `<input class="n" inputmode="decimal" autocomplete="off" id="paid-v" data-ui="paid" data-live="1" value="${esc(ui.paid ?? '')}" placeholder="${nfi.format(p.def)}" aria-label="Twoja część">`)}</div>
    <p class="mut">${esc(p.a.name)}: ${zl(p.a.amt)} → ${zl(p.rest)}${p.last ? '. To ostatnia zapłata za ten miesiąc' : ''}.</p><h3>Na które konto dopisać ${zl(p.v)}?</h3>
    <div class="list">${S.accounts.filter(a => !a.link && !Engine.isPay(a)).map(a => act('paidto', `<span>${esc(a.name)}</span><span class="r mut">${n0(a.amt)} → ${n0(a.amt + p.v)}</span>`, { 'data-i': a.id, style: 'grid-template-columns:1fr auto;min-height:52px' }, 'li item')).join('')}</div>
    <div class="row">${act('paidto', 'Już jest w saldzie konta', {}, 'gh')}${act('paidto', 'Pomiń, nic nie zmieniaj', { 'data-v': 'skip' }, 'gh')}</div>`;
  },
  fv({ id }) {
    const o = S.firm.ops.find(q => q.id === id); if (!o) return ''; const k = S.contracts.find(q => Firm.regular({ ops: [{ ...o, one: false }] }, S.contracts, q, o.per).length), one = k && Firm.isOne(k, o), d = o.d.slice(0, 7), L = [...new Set([0, -1, -2, -3, -4].map(n => M.add(d, n)).concat(o.per))].sort().reverse();
    return `${dh(esc(o.nm))}<p>${o.no ? esc(o.no) + ', w' : 'W'}płynęło ${nf2.format(o.amt)} zł, ${dg(o.d)}.</p><h3>Za który miesiąc?</h3><div class="chips">${L.map(m => act('fvper', cap(mn(m)), { 'data-i': id, 'data-m': m, 'aria-pressed': String(m === o.per) })).join('')}</div>
    ${k ? `<p class="mut">${one ? 'Liczę ją jako jednorazową: nie zastępuje godzin z tego miesiąca.' : 'Liczę ją jako zwykłą zapłatę za ten miesiąc.'}</p><div class="row">${act('fvone', one ? 'To zwykła faktura' : 'To jednorazowa faktura', { 'data-i': id, 'data-v': one ? '' : '1' }, 'gh')}${act('close', 'Gotowe', {}, 'pri')}</div>` : `<div class="row">${act('close', 'Gotowe', {}, 'pri')}</div>`}`;
  },
  close(_, c) {
    const nx = payNext(c), add = nx?.v || 0, r = c.rows[0], e = planEnd(c), d = c.nowEnd + add - e, w = closeEarly(c.start);
    return `${dh('Zamknij: ' + mn(c.start))}<p class="mut">Wpisz, ile masz na kontach na koniec miesiąca. Plan ruszy dalej od tej kwoty, a ten miesiąc trafi do historii na wykresie.</p>
    ${payNotes()}<div>${S.accounts.filter(a => !nx || a.id !== nx.old).map(a => `<div class="mi" style="grid-template-columns:minmax(0,1fr) 140px"><label for="i-accounts.#${esc(a.id)}.amt">${esc(a.name)}</label>${a.link ? `<span class="r" style="padding-right:12px">${n0(Engine.accAmt(S, a))}</span>` : inp(`accounts.#${a.id}.amt`, { l: a.name })}</div>`).join('')}${nx ? `<div class="mi" style="grid-template-columns:minmax(0,1fr) 140px"><label for="cpay">${esc(nx.name)}</label><input class="n" inputmode="decimal" autocomplete="off" id="cpay" data-ui="cpay" data-live="1" value="${esc(ui.cpay ?? '')}" placeholder="${nfi.format(nx.def)}"></div>` : ''}</div>${nx ? `<p class="mut">„${esc(nx.name)}” to nowe konto na pieniądze, które za ten miesiąc dopiero przyjdą, już po ZUS i podatku. Wpisz 0, jeśli go nie chcesz.</p>` : ''}${S.oki.accounts.length ? `<h3>OKI</h3><div>${S.oki.accounts.map(a => `<div class="mi" style="grid-template-columns:minmax(0,1fr) 140px"><label for="i-oki.accounts.#${esc(a.id)}.amt">${esc(a.name)}</label>${inp(`oki.accounts.#${a.id}.amt`, { l: a.name })}</div>`).join('')}</div>` : ''}<h3>Emerytalne</h3><div>${S.retirement.accounts.map(a => `<div class="mi" style="grid-template-columns:minmax(0,1fr) 140px"><label for="i-retirement.accounts.#${esc(a.id)}.amt">${esc(a.name)}</label>${inp(`retirement.accounts.#${a.id}.amt`, { l: a.name })}</div>`).join('')}</div>
    <div class="figs">${fig('Obecnie', zl(c.nowEnd + add), S.jars.length ? 'z kont, bez skarbonek' : 'z kont')}${e == null ? '' : fig('Miało być', zl(e), 'według planu') + fig('Różnica', sg(d), '', d < 0)}${txs(c.start).length ? fig('Wydane', zl(sum(txs(c.start), x => x.amt)), 'w planie ' + zl(r.out + r.ret - jarIn(r))) : ''}</div>${w === 2 ? `<p class="bad">${cap(mn(c.start))} jeszcze się nie zaczął. Zamkniesz go, gdy minie.</p>` : `${w ? `<p class="bad">${cap(mn(c.start))} jeszcze trwa. Po zamknięciu plan ruszy od następnego miesiąca.</p>` : ''}${act('closeMonth', w && ui.clok ? 'Tak, zamknij przed końcem miesiąca' : 'Zamknij i przejdź do: ' + mn(M.add(c.start, 1)), {}, 'pri')}`}`;
  }
};
// 2: miesiąc jeszcze się nie zaczął, 1: trwa, 0: można zamykać (także w jego ostatnim dniu)
const closeEarly = m => m > today() ? 2 : m === today() && iso() < lastOf(m) ? 1 : 0;
function open(d) { if (ui.dlg?.t !== d.t) ui.clok = 0, ui.kdel = '', ui.cpay = null; if (d.t === 'paid') ui.paid = null; ui.sprb = d.t !== 'spr' && (ui.dlg?.t === 'spr' || !!ui.dlg && ui.sprb); const same = ui.dlg?.t === d.t; ui.dlg = d; render(); if (!same) $('dlg').scrollTop = 0; }

// ---------- rysowanie: poprawiamy istniejące elementy, żeby nie gubić kursora ani kliknięć ----------
function morph(a, b) {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'open') a.removeAttribute(name);
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.hasAttribute('data-skip')) return;
  const A = [...a.childNodes], B = [...b.childNodes];
  B.forEach((y, i) => {
    const x = A[i];
    if (!x) a.append(y);
    else if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.id || '') !== (y.id || '') || x.type !== y.type) x.replaceWith(y);
    else if (x.nodeType === 3) { if (x.data !== y.data) x.data = y.data; }
    else morph(x, y);
  });
  A.slice(B.length).forEach(x => x.remove());
  if (a.nodeName === 'INPUT') {
    if (a.type === 'checkbox') a.checked = b.hasAttribute('checked');
    else if (a.type !== 'file' && (a !== document.activeElement || a._done)) { const v = b.getAttribute('value') ?? ''; if (a.value !== v) a.value = v; a._done = false; }
  } else if (a.nodeName === 'SELECT' && a.dataset.v != null) a.value = a.dataset.v;
}
function fill(el, html) { const t = el.cloneNode(false); t.innerHTML = html; morph(el, t); }
let hidden = false; try { hidden = localStorage.getItem('fin-hide') === '1'; } catch (e) {}
function top() {
  const eye = hidden ? 'M4 12c4-6 12-6 16 0-4 6-12 6-16 0M4 4l16 16' : 'M4 12c4-6 12-6 16 0-4 6-12 6-16 0M12 10v4M10 12h4', st = status();
  fill($('top'), ready && !empty ? `<span class="st" role="status">${st === 'Zapisane' ? '<span class="vh">Zapisane</span>' : st}</span>${past.length ? act('undo', '↶', { 'aria-label': 'Cofnij', title: 'Cofnij (Ctrl+Z)' }, 'gh ic') : ''}${next.length ? act('redo', '↷', { 'aria-label': 'Ponów', title: 'Ponów (Ctrl+Shift+Z)' }, 'gh ic') : ''}${ai && FIN ? act('go', ico('zapytaj'), { 'data-v': 'zapytaj', 'aria-label': 'Zapytaj o swoje pieniądze', title: 'Zapytaj' }, 'gh ic') : ''}${act('hide', `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${eye}"/></svg>`, { 'aria-label': hidden ? 'Pokaż kwoty' : 'Ukryj kwoty', title: hidden ? 'Pokaż kwoty' : 'Ukryj kwoty', 'aria-pressed': String(hidden) }, 'gh ic')}${act('help', '?', { 'aria-label': 'Podpowiedzi', title: 'Podpowiedzi', 'aria-pressed': String(help) }, 'gh ic')}${act('tx', 'Dodaj wydatek', {}, 'pri')}` : '');
}
// Odczytane, a jeszcze niezapisane paragony przetrwają odświeżenie strony (tylko na tym urządzeniu)
let rcWas = null;
function rcStash() {
  if (!FIN) return; const j = JSON.stringify(ui.rc.filter(q => q.st === 'ok'));
  try { if (rcWas === null) { const L = JSON.parse(localStorage.getItem('fin-rc') || '[]'); if (Array.isArray(L)) ui.rc.unshift(...L.filter(q => q?.id && Array.isArray(q.lines) && !ui.rc.some(z => z.id === q.id))); rcWas = ''; return rcStash(); } if (j !== rcWas) { rcWas = j; if (j === '[]') localStorage.removeItem('fin-rc'); else localStorage.setItem('fin-rc', j); } } catch (e) { rcWas ??= ''; }
}
const tidyNote = () => ui.tidy ? `<div class="note" role="status"><span><b>${ui.tidy.t || 'Rozpoznaję produkty'} w tle: ${ui.tidy.p}%</b>${ui.tidy.w ? '<br>Gemini kazało chwilę poczekać, zaraz ruszam dalej.' : ''}</span></div>` : '';
const rcWait = () => { if (ui.tidy) return tidyNote(); if (ui.recv) return `<div class="note" role="status"><span><b>Rozpoznaję produkty z nowych paragonów: ${ui.recv.p}%</b></span></div>`; const n = rcOks().length; return n ? `<div class="note"><span><b>${n} ${plur(n, 'paragon czeka', 'paragony czekają', 'paragonów czeka')} na zapisanie.</b></span>${act('dlg', 'Sprawdź i zapisz', { 'data-v': 'rc' }, 'pri')}</div>` : ''; };
// w zakupach z internetu rodzaj jest pewny, więc typ ze słownika paragonów musi się z nim zgadzać
const MU = {}, muteSet = () => {
  if (MU.a === S.tx && MU.b === S.prod) return; MU.a = S.tx; MU.b = S.prod; const q = new Set(), T = MU.t ||= new Map();
  for (const m in S.tx) for (const x of S.tx[m]) for (const l of x.it || []) if (l.w && l.k && l.k !== 'inne') { let t = T.get(l.n); if (t === undefined) T.set(l.n, t = Slownik.type0(l.n)); t ||= S.prod[Insights.pkey(l.n)]?.t || ''; const k = Slownik.kindT(t); if (t && k && k !== l.k && t !== 'wafle ryżowe') q.add(l.n); }
  Slownik.mute(q);
};
function render() {
  if (!ready) return; rcStash(); muteSet();
  const sk = skinOf(), lt = LIGHT.includes(sk); document.body.dataset.skin = sk; document.documentElement.style.colorScheme = lt ? 'light' : 'dark'; document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', SKINS.find(q => q[0] === sk)[4])); document.body.dataset.fs = S.settings.fs; document.body.dataset.den = S.settings.den;
  const ac = S.settings.accent, acOk = /^#[0-9a-f]{6}$/i.test(ac) && (parseInt(ac.slice(1, 3), 16) * .3 + parseInt(ac.slice(3, 5), 16) * .59 + parseInt(ac.slice(5), 16) * .11 < 130 === lt); document.body.style.cssText = acOk ? `--acc:${ac};--on:${lt ? '#ffffff' : '#081226'}` : '';
  document.body.classList.toggle('hid', hidden);
  document.body.classList.toggle('help', help);
  const v = view(), g = navOf(v), link = (k, on) => `<a href="#${k}"${on ? ' aria-current="page"' : ''}>${ico(k)}<span>${VIEWS[k]}</span></a>`;
  fill($('side'), `<div class="brand">${esc(S.settings.name || 'Finanse')}</div>${['start', 'wydatki', 'plan', 'majatek'].map(k => link(k, k === g)).join('')}<div class="gap"></div>${NAV.wiecej[1].filter(shown(v)).map(k => link(k, k === v)).join('')}`);
  fill($('tabs'), Object.keys(NAV).map(k => link(k, k === g)).join(''));
  top(); charts = {}; $('fab').hidden = empty || !['wydatki', 'plan'].includes(v); if (v === 'wydatki' ? scrollY < 300 : scrollY < 120) $('fab').classList.toggle('off', v === 'wydatki');
  if (empty) { fill($('main'), `<section class="panel" style="margin-top:8vh"><h1>Pusto tu jeszcze</h1><p class="mut">Zacznij od zera albo wczytaj kopię zapisaną w Ustawieniach.</p><div class="row">${act('fresh', 'Zacznij od zera', {}, 'pri')}</div>${F('Wczytaj kopię (.json)', '<input type="file" id="file" accept=".json,application/json">')}</section>`); return; }
  const c = calc();
  fill($('main'), subnav(v) + V[v](c));
  const d = $('dlg'), h = ui.dlg && D[ui.dlg.t] ? D[ui.dlg.t](ui.dlg, c) : '';
  if (h) { fill(d, `<div class="dl">${h}</div>`); if (!d.open && !FIN?.locked?.()) d.showModal(); } else { ui.dlg = null; if (d.open) d.close(); }
  for (const id in charts) draw(id);
}
let help = false; try { help = !!localStorage.getItem('fin-help'); } catch (e) { /* bez pamięci */ }
let tt; const TOAST = $('toast');
function toast(t, un) {
  const el = TOAST; el.innerHTML = `<span>${esc(t)}</span>${un ? act('undo', 'Cofnij') : ''}`;
  // okno modalne zasłania resztę strony, więc komunikat idzie do niego
  ($('dlg').open ? $('dlg') : document.body).append(el);
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 5000);
}

// ---------- działania ----------
function setCell(id, m, val) {
  edit(s => {
    const c = calc(), it = c.items.find(i => i.id === id), L = it.loan && s.loans.find(l => l.id === it.loan.L.id);
    const x = L ? L.over : s.streams.find(q => q.id === id), first = L ? L.first : x.loan ? s.loans.find(l => l.id === x.loan)?.first : '';
    x.ov ||= {};
    if (val == null) { delete x.ov[m]; return; }
    if (!ui.fwd || x.link || (first && m < first) || (x.months?.length && !x.months.includes(M.mon(m)))) { x.ov[m] = val; return; }
    for (const k in x.ov) if (k >= m) delete x.ov[k];
    if (x.to && x.to < m) x.to = '';
    const g = L ? 0 : it.type === 'in' ? +s.settings.raise : it.type === 'out' ? +s.settings.infl : 0, y = Math.max(0, M.year(m) - M.year(c.base));
    x.steps = [...x.steps.filter(q => !q.from || q.from < m), { from: m, amt: Math.round(val / (1 + g / 100) ** y * 100) / 100 }];
  });
}
const split = k => [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
const csvq = t => { t = String(t); if (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(t) && !/^[+-][\d\s.,%]*$/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
// usuwa wpisy; cofa też datę zakupu, jeśli wpis pochodził z odhaczenia „Kup”
function dropTx(s, m, f) {
  const out = (s.tx[m] || []).filter(f); for (const x of out) if (x.chk?.startsWith('sup:')) { const u = s.supplements.find(q => q.id === x.chk.slice(4)); if (u) { if (x.prev) u.bought = x.prev; else delete u.bought; if (x.prevE) u.end = x.prevE; else delete u.end; if (x.prevL) u.log = x.prevL; } }
  s.tx[m] = (s.tx[m] || []).filter(x => !out.includes(x));
  // zwrot zapisany przy usuniętej części przechodzi na resztę zakupu
  for (const k of new Set(out.map(gKey))) { const Z = out.find(x => gKey(x) === k && x.zs), P = zParts(s, k); if (!P.length) { zDrop(s, k, out.find(x => gKey(x) === k).shop); continue; } if (Z && !P.some(x => x.zs)) P[0].zs = Z.zs; if (P.some(x => x.zs)) zApply(s, k); }
}
const NEW = {
  zd: s => { (s.settings.zd ||= []).push({ id: uid(), t: '', n: 14 }); },
  own: s => { (s.settings.own ||= []).push({ id: uid(), t: '', k: '', c: '' }); },
  jar: (s, n) => { const id = uid(); s.jars.push({ id, name: n || 'Nowa skarbonka', amt: 0, goal: null, by: '', acc: '', stop: true, col: JARC[s.jars.length % JARC.length], steps: [{ from: today(), amt: 0 }], log: [] }); ui.dlg = { t: 'jar', id }; },
  okiacc: s => { s.oki.accounts.push({ id: uid(), name: 'OKI', kind: 'inv', amt: 0 }); },
  okistream: s => { let g = s.groups.find(q => q.type === 'out'); if (!g) s.groups.push(g = { id: uid(), name: 'Wydatki', type: 'out' }); const id = uid(); s.streams.push({ id, name: 'Wpłaty na OKI', grp: g.id, steps: [{ from: today() < '2027-01' ? '2027-01' : M.add(today(), 1), amt: +s.oki.mon || 0 }], to: '', months: [], ov: {}, oki: true, todo: true }); ui.dlg = { t: 'stream', id }; },
  sub: s => { s.subs.push({ id: uid(), n: 'Nowa opłata', amt: 0, per: 1 }); },
  contract: s => { const id = uid(); s.contracts.push({ id, name: 'Umowa ' + (s.contracts.length + 1), mode: 'godz', steps: [{ from: '', amt: 0 }], hours: null, off: 0, from: s.firm.start.slice(0, 7) || s.settings.start, to: '', lag: 0, vat: 23, ry: 12, ex: false }); ui.dlg = { t: 'contract', id }; },
  task: (s, m) => { const id = uid(); s.todo.tasks.push({ id, name: 'Nowe przypomnienie', m, every: 0, day: 0 }); ui.dlg = { t: 'task', id }; },
  goal: s => s.goals.push({ id: uid(), name: 'Nowy cel', amt: 10000 }),
  account: s => s.accounts.push({ id: uid(), name: 'Nowe konto', amt: 0, now: true }),
  ret: s => s.retirement.accounts.push({ id: uid(), name: 'Nowe', amt: 0 }),
  rec: (s, g) => s.receivables.push({ id: uid(), name: 'Nowe', amt: 0, kind: g }),
  sup: (s, g) => s.supplements.push({ id: uid(), firm: '', name: 'Nowy', pack: 30, dose: 1, price: 0, who: g, off: false }),
  group: s => { const id = uid(); s.groups.push({ id, name: 'Nowa grupa', type: 'out' }); ui.dlg = { t: 'group', id }; },
  stream: (s, g) => { const id = uid(), t = today(); s.streams.push({ id, name: 'Nowa pozycja', grp: g, steps: [{ from: t > s.settings.start ? t : s.settings.start, amt: 0 }], to: '', months: [], ov: {} }); ui.dlg = { t: 'stream', id }; },
  loan: s => {
    let g = s.groups.find(q => q.type === 'out'); if (!g) s.groups.push(g = { id: uid(), name: 'Wydatki', type: 'out' });
    const f = M.add(s.settings.start, 1); s.loans.push({ id: uid(), name: 'Nowy kredyt', grp: g.id, amount: 50000, rates: [{ from: '', amt: 8 }], term: 60, first: f, down: 0, costs: 0, buy: f, mode: 'okres', over: { steps: [{ from: '', amt: 0 }], to: '', months: [], ov: {} } }); ui.loan = s.loans.length - 1;
  }
};
const A = {
  hide: () => { hidden = !hidden; try { localStorage.setItem('fin-hide', hidden ? '1' : '0'); } catch (e) {} render(); },
  stab: d => { ui.st = d.v; render(); if (!WIDE.matches) scrollTo(0, 0); },
  panel: d => edit(s => { const t = panels(); s.settings.panels = t.includes(d.v) ? t.filter(k => k !== d.v) : [...t, d.v]; }),
  panelup: d => edit(s => { const t = [...panels()], i = t.indexOf(d.v); if (i > 0) t.splice(i - 1, 0, ...t.splice(i, 1)); s.settings.panels = t; }),
  accent0: () => edit(s => { s.settings.accent = ''; }),
  rules0: () => edit(s => { s.rules = []; }, 'Zapomniane.'),
  unb2b: d => edit(s => { s.streams.find(q => q.id === d.v).link = ''; }, 'Wróciły kwoty wpisane ręcznie.'),
  ikzefirm: () => edit(s => { for (const [y, v] of [[2026, 11304], [2027, 12039.6]]) (s.retirement.limits[y] ||= {}).ikze = v; s.settings.ikzeFirm = true; }, 'Limity IKZE ustawione.'),
  taxpaid: d => edit(s => { const k = 'firm:' + d.v, a = s.todo.done[d.m] || []; s.todo.done[d.m] = a.includes(k) ? a.filter(z => z !== k) : [...a, k]; }),
  aiset: () => { ui.st = 'wydatki'; A.go({ v: 'ustawienia' }); },
  aimoney: () => edit(s => { s.settings.aiMoney = true; }),
  ask0: () => { ui.chat = []; render(); },
  ask: async d => {
    const q = (d.q || keep('ask')).trim().slice(0, 400); if (!q || ui.asking || !S.settings.aiMoney) return; if (!d.q) drop('ask');
    const c = askCtx(), z = { q }; ui.chat = (ui.chat || []).filter(x => !(d.q && x.err && x.q === q)); ui.chat.push(z); ui.asking = true; render(); chatEnd();
    try {
      const rows = allTx().map(x => ({ d: x.d, amt: x.amt, shop: x.shop ? anon(x.shop) : '', cat: catName(txCat(x)), note: anon(x.note || ''), it: x.it?.map(l => ({ ...l, t: pinfo(l.n).t || undefined })) }));
      const res = Ai.queries(await aiDo(Ai.plan(q, c), { modelTier: 'quick' })).map(k => ({ q: k, r: Ai.run(k, rows) }));
      const a = Ai.reply(await aiDo(Ai.answer(q, c, res), { deep: true })); if (!a) throw {}; Object.assign(z, a, { res, odd: Ai.odd(a, [c.base, res, q]) });
    } catch (e) { z.err = aiErr(e); }
    ui.asking = false; ui.chat = ui.chat.slice(-12); render(); chatEnd();
  },
  aiadd: async () => {
    const t = keep('add').trim().slice(0, 1000); if (!t || ui.adding) return; ui.adding = true; render(); let L = [];
    const c = { cats: rcCats(), today: iso(), day: new Date().toLocaleDateString('pl-PL', { weekday: 'long' }) };
    try { L = Ai.added(await aiDo(Ai.add(t, c), { modelTier: 'quick' }), c); ui.adding = false; if (!L.length) { render(); return toast('Nie widzę tu żadnej kwoty.'); } for (const x of L) if (isCur(x.cur)) { const r = await fxRate(x.cur, x.d); x.fx = { c: x.cur, a: x.amt, r, e: 1 }; x.amt = R.r2(x.amt * r); if (x.my != null) x.my = R.r2(x.my * r); } drop('add'); ui.qa = L; open({ t: 'qa' }); } catch (e) { ui.adding = false; render(); toast(e?.say || aiErr(e)); }
  },
  qadel: d => { ui.qa.splice(+d.v, 1); if (!ui.qa.length) ui.dlg = null; render(); },
  qasave: () => {
    const L = ui.qa; ui.dlg = null; ui.pr = null, ui.wm = L.map(x => x.d.slice(0, 7)).sort().at(-1);
    edit(s => { for (const x of L) (s.tx[x.d.slice(0, 7)] ||= []).push({ id: uid(), d: x.d, amt: x.my ?? x.amt, cat: x.c === 'poza' ? '' : x.c, note: x.n, ...(x.fx ? { fx: { ...x.fx, r: x.amt / x.fx.a } } : {}), ...(x.my != null ? { full: x.amt, who: x.who || '', back: 0 } : {}) }); }, `Zapisane: ${L.length} ${plur(L.length, 'wydatek', 'wydatki', 'wydatków')}.`); ui.qa = null;
  },
  fromfv: d => {
    const L = S.firm.ops.filter(o => o.t === 'inv' && Firm.same(o.nm, d.v)), id = uid(), ry = bookNow().rate[d.v] || 12, lag = Math.max(0, Math.min(2, Math.round(sum(L, o => M.diff(o.per, o.d.slice(0, 7))) / L.length)));
    edit(s => s.contracts.push({ id, name: d.v, mode: 'godz', steps: [{ from: '', amt: 0 }], hours: null, off: 0, from: L.map(o => o.per).sort()[0], to: '', lag, vat: 23, ry, ex: false })); open({ t: 'contract', id });
  },
  setrate: d => edit(s => { const k = s.contracts.find(q => q.id === d.v), i = k.steps.findLastIndex(q => !q.from || q.from <= today()); if (i < 0) k.steps.unshift({ from: '', amt: +d.r }); else k.steps[i].amt = +d.r; }, 'Stawka ustawiona.'),
  sethours: d => edit(s => { s.contracts.find(q => q.id === d.v).hours = +d.h; }, 'Zapisane.'),
  hb: () => { ui.hb = !ui.hb; render(); }, hn: () => { ui.hn = !ui.hn; render(); },
  hrs: d => { ui.hrs = null; open({ t: 'hrs', id: d.v, m: d.m }); },
  hrs0: () => { ui.hrs = null; render(); },
  hrread: () => hrRead({ text: keep('hrs').trim().slice(0, 6000) }),
  hrsave: () => { const { id, m } = ui.dlg, L = ui.hrs, h = R.r2(sum(L, x => x.h)); ui.dlg = null; ui.hrs = null; drop('hrs'); edit(s => { const k = s.contracts.find(q => q.id === id); (k.hw ||= {})[m] = { h, d: m < today() ? lastOf(m) : L.at(-1).d > iso() ? L.at(-1).d : iso() }; }, `Zapisane: ${nfi.format(h)} h.`); },
  payman: d => { if (payAccs().some(q => q[1] === d.m)) return open({ t: 'paid', id: d.v, m: d.m }); edit(s => { (s.firm.got ||= {})[d.v + ':' + d.m] = ['man']; }, 'Zapisane.'); },
  paidto: d => {
    const { id, m } = ui.dlg || {}, p = paidPlan(id, m); ui.dlg = null; if (!p) return render(); ui.paid = null;
    edit(s => {
      (s.firm.got ||= {})[id + ':' + m] = p.L.length ? [...(payGot(p.k, m) || []), ...p.L.map(o => o.id)] : ['man']; if (d.v === 'skip') return;
      const a = d.i && s.accounts.find(q => q.id === d.i), w = s.accounts.find(q => q.id === p.a.id); if (a) a.amt = R.r2((+a.amt || 0) + p.v);
      w.amt = p.rest; if (!(w.amt > .5)) { w.amt = 0; w.pz = m; }
    }, d.v === 'skip' ? 'Pominięte.' : 'Rozliczone.');
  },
  payzero: d => edit(s => { const a = s.accounts.find(q => q.id === d.i); if (a) { a.amt = 0; a.pz = d.m; } }, 'Wyzerowane.'),
  fvper: d => edit(s => { s.firm.ops.find(q => q.id === d.i).per = d.m; }, `Faktura zapisana za ${monN(d.m)}.`),
  fvone: d => edit(s => { s.firm.ops.find(q => q.id === d.i).one = !!d.v; }),
  bookall: () => { ui.bookAll = !ui.bookAll; render(); },
  rcext: () => postMessage({ t: 'fin-ext-open' }, location.origin),
  rcopen: d => { ui.rcOpen = ui.rcOpen === d.v ? null : d.v; render(); },
  rcsure: d => { const q = ui.rc.find(z => z.id === d.v); if (q) q.sure = true; render(); },
  mail: () => { ui.mail = ui.mail?.L && FIN.mail.ready() ? ui.mail : { st: 'ask', days: ui.mail?.days || 90, err: FIN.mail.bad() }; open({ t: 'mail' }); if (ui.mail.st === 'ask' && ai && FIN.mail.ready()) mailList(); },
  mailgo: () => { if (!ui.rc.some(z => z.st === 'wait' || z.st === 'work')) FIN.mail.connect(); }, mailre: () => mailList(),
  maildays: d => { ui.mail.days = +d.v; mailList(); },
  mailon: d => { const m = ui.mail.L.find(q => q.id === d.v); if (m) m.on = !m.on; render(); },
  mailall: d => { const L = ui.mail.L.filter(m => m.kind === d.v && m.buy && !m.seen), on = L.some(m => !m.on); L.forEach(m => { m.on = on; }); render(); },
  mailoth: d => { ui.mail.oth = ui.mail.oth === d.v ? '' : d.v; render(); },
  rzdel: d => { ui.rz = ui.rz.filter(z => z.id !== d.v); if (!ui.rc.length && !ui.rz.length) ui.dlg = null; render(); },
  okres: d => open({ t: 'okres', f: d.f }), okset: d => { ui[d.f] = d.k ? OKP()[d.k] : null; ui.dlg = null; ui.wc = ui.wk = null; ui.rn = 0; ui.txAll = false; ui.zo = null; ui.zn = ui.pn = 0; render(); },
  okown: d => { let a = $('ok-a')?.value, b = $('ok-b')?.value; if (!a || !b) return toast('Wybierz obie daty.'); if (a > b) [a, b] = [b, a]; ui[d.f] = { a, b }; ui.dlg = null; ui.wc = ui.wk = null; ui.rn = 0; ui.txAll = false; ui.zo = null; render(); },
  rmore: () => { ui.rn = (ui.rn || 60) + 90; render(); }, smg: d => { ui.sm = ui.sm === d.v ? null : d.v; render(); }, srset: d => { ui.sr = d.v; render(); }, sra: () => { ui.sra = !ui.sra; render(); },
  ztk: d => { const g = zTerm().find(q => q.k === d.k); if (!g) return; const k = 'zt:' + d.k; edit(s => { if (g.ok) for (const m in s.todo.done) s.todo.done[m] = s.todo.done[m].filter(z => z !== k); else (s.todo.done[today()] ||= []).push(k); }, g.ok ? '' : 'Zapisane, nie będę przypominać.'); },
  ztset: () => { ui.dlg = null; ui.st = 'wydatki'; jump('ustawienia', 'zdp'); },
  sh: d => { const n = Bank.shop(d.v), L = (S.settings.own || []).filter(r => !r.k && ownN(r).length > 1 && Insights.fold(n).includes(ownN(r))), a = L.find(r => !(+r.min > 0)), b = L.find(r => +r.min > 0); ui.sh = { shop: d.v, nm: shn(n), w: (a || b)?.t || (/aptek/i.test(n) ? 'apteka' : n), c: a?.c || '', min: b ? nfi.format(+b.min) : '', c2: b?.c || '', w0: (a || b)?.t, back: d.b }; open({ t: 'sh' }); },
  shsave: () => {
    const q = ui.sh, min = num(q.min) || 0, nm = q.nm.trim(), base = Bank.shop(q.shop), w = q.w.trim(); if ((q.c || q.c2) && Insights.fold(w).trim().length < 2) return toast('Wpisz słowo z nazwy sklepu.'); if (q.c2 && !(min > 0)) return toast('Wpisz, od jakiej kwoty.'); const ids = new Set(shHits(w).map(x => x.id)); let n = 0; ui.dlg = null; const sk = q.back === 'sk' && ui.sk;
    edit(s => {
      const k = shKey(q.shop), nz = s.settings.nz ||= {}; if (k !== '@') { if (nm && nm !== base) nz[k] = nm; else delete nz[k]; }
      if (q.w0) { putOwn(s, q.w0, ''); putOwn(s, q.w0, '', 1); } if (w) { putOwn(s, w, q.c); putOwn(s, w, q.c2, min || 1); }
      for (const m in s.tx) for (const x of s.tx[m]) if (ids.has(x.id)) { const c = q.c2 && gross(x) >= min ? q.c2 : q.c; if (c && setCat(s, x, c)) n++; }
    }); toast(`Zapisane.${n ? ` Przestawione: ${n} ${plur(n, 'płatność', 'płatności', 'płatności')}.` : ''}`, true); if (sk) { ui.sk = sk; open({ t: 'sk' }); }
  },
  zdro: () => { const L = zdHits(), ms = new Set(L.map(x => x.d.slice(0, 7))), ks = Object.keys(S.tx).filter(m => txs(m).length && m >= [...ms].sort()[0]).length || 1, o = OZE(); ui.zd1 = { a: String(Math.round(sum(L, healA) / ks / 10) * 10 || 50), o: !!o, m: ozMin() }; open({ t: 'zdro' }); },
  zdgo: () => {
    const q = ui.zd1, a = num(q.a), o = q.o && OZE(), min = num(q.m), W = webOther(); if (a == null || a < 0) return toast('Wpisz kwotę budżetu.'); if (o && !(min > 0)) return toast('Wpisz, od jakiej kwoty.'); const ids = new Set(zdHits().filter(x => !x.it?.length).map(x => x.id)), id = uid(); ui.dlg = null; let n = 0;
    edit(s => {
      n = newBud(s, W, [{ id, n: 'Zdrowie', K: [HEAL], a }]); if (o) putOwn(s, 'apteka', o.id, min);
      for (const m in s.tx) for (const x of s.tx[m]) if (ids.has(x.id)) { const c = o && gross(x) >= min && /aptek/.test(Insights.fold(Bank.shop(x.shop))) ? o.id : id; if (x.cat !== c) n++; x.cat = c; x.u = 1; }
      s.rules = s.rules.map(r => r.n[0] === '@' && (!r.c || r.c === W) && mshopK(r.n) === HEAL ? { ...r, c: id } : r);
    }); toast(`Masz kategorię Zdrowie. Przeniesione: ${n} ${plur(n, 'pozycja', 'pozycje', 'pozycji')}.`, true);
  },
  smo: () => { ui.smx = new Set(); open({ t: 'sm' }); }, smt: d => { ui.smx.has(d.v) ? ui.smx.delete(d.v) : ui.smx.add(d.v); render(); },
  smsave: () => {
    const L = samePairs(), off = ui.smx, Y = L.filter(q => !off.has(q.id)), X = L.filter(q => off.has(q.id)), W = webOther(); ui.dlg = null;
    edit(s => { const nz = s.settings.nz ||= {}; for (const q of Y) { const ta = allTx().filter(x => q.a.k.has(shKey(x.shop)) && x.cat && x.cat !== W), c = ta.length && ta.every(x => x.cat === ta[0].cat) ? ta[0].cat : ''; for (const k of q.b.k) nz[k] = q.a.n; if (c) for (const m in s.tx) for (const x of s.tx[m]) if (!x.u && !x.it?.length && (!x.cat || x.cat === W) && x.shop && q.b.k.has(shKey(x.shop))) x.cat = c; } if (X.length) s.settings.nzno = [...new Set([...(s.settings.nzno || []), ...X.map(q => q.id)])].slice(-300); }, Y.length ? `Połączone sklepy: ${Y.length}.` : 'Zapamiętane, że to różne sklepy.');
  },
  nno: () => { ui.nn = {}; open({ t: 'nn' }); },
  nnm: d => { edit(s => { const x = Object.values(s.tx).flat().find(q => q.id === d.v), P = zParts(s, d.k); if (!x || !P.length) return; for (const p of P) p.bid = x.bid; for (const m in s.tx) s.tx[m] = s.tx[m].filter(q => q.id !== x.id); }, 'Połączone z zakupem.'); },
  nnsave: () => {
    const Q = ui.nn, L = nnL().filter(x => Q[x.id]?.c || Q[x.id]?.n?.trim()), I = new Map(L.map(x => [x.id, Q[x.id]])); ui.dlg = null;
    edit(s => { for (const m in s.tx) s.tx[m] = s.tx[m].filter(x => { const q = I.get(x.id); if (!q) return true; const n = q.n?.trim(); if (MVN[q.c]) { putMv(s, { id: x.bid || x.id, d: x.d, nm: n || MVN[q.c], note: x.note }, gross(x), q.c); return false; } if (n) x.shop = n; if (q.c === 'gift') x.pr = 1; x.cat = q.c ? q.c === 'poza' || q.c === 'gift' ? '' : q.c : bkSug(n) || x.cat; x.u = x.nn = 1; return true; }); }, `Uzupełnione: ${L.length}.`);
  },
  ppl: () => open({ t: 'ppl' }), mvo: d => { ui.mv = ui.mv === d.v ? null : d.v; render(); },
  ppladd: () => { const e = document.getElementById('ppl-in'), L = pplRead(e?.value || '').filter(p => !(S.settings.ppl || []).some(q => Bank.fold(q.n) === Bank.fold(p.n))); if (!L.length) return toast('Wpisz imię i nazwisko.'); if (L.some(p => p.n.split(' ').length < 2)) return toast('Podaj imię i nazwisko, żebym nie pomylił osób.'); e.value = ''; edit(s => { (s.settings.ppl ||= []).push(...L); }, `Dodane osoby: ${L.length}.`); },
  pplsug: d => edit(s => { (s.settings.ppl ||= []).push({ n: d.v, r: '' }); }, 'Dodane.'), ppldel: d => edit(s => { s.settings.ppl.splice(+d.v, 1); }, 'Usunięte z listy osób.'),
  mvzw: d => {
    const q = (S.todo.mv || []).find(z => z.id === d.v), x0 = d.k && allTx().find(z => z.id === d.k), k = d.g || x0 && gKey(x0); if (!q || !k) return; let left = -q.a;
    edit(s => { for (const x of zParts(s, k).sort((a, b) => b.amt - a.amt)) { const t = Math.min(left, R.r2(x.amt + owed(x))); if (!(t > 0)) continue; repay(x, t); left = R.r2(left - t); if (!(x.rb ||= []).includes(q.id)) x.rb.push(q.id); x.who ||= whoMv(q); } s.todo.mv = s.todo.mv.filter(z => z.id !== q.id); }, `Odjęte od wydatków: ${nf2.format(-q.a)} zł.`);
  },
  mvok: d => edit(s => { s.todo.mv = s.todo.mv.map(q => q.id === d.v ? { ...q, ok: 1 } : q); }, 'Zostaje jako zwykłe rozliczenie.'), bsall: () => { ui.bsAll = !ui.bsAll; render(); },
  mvown: d => { const I = new Set(d.v ? [d.v] : mineSug().map(q => q.id)); edit(s => { s.todo.mv = s.todo.mv.filter(q => !I.has(q.id)); s.rules = s.rules.filter(r => !I.has(r.n.slice(1)) || r.n[0] !== '#'); for (const i of I) s.rules.push({ n: '#' + i, c: '-', e: 1 }); }, 'Zapisane jako przelew między swoimi kontami.'); },
  karn: d => { const c = clubAll().find(q => q.n === d.v); if (!c?.k || clubSt(c.n)) return; const m = +c.k.d.slice(5, 7), a = Math.ceil(c.k.amt / 10) * 10, H = item(c.k.cat); edit(s => { const g = s.streams.find(x => x.id === (H?.id || rcDef()))?.grp || s.groups.find(x => x.type === 'out')?.id; s.streams.push({ id: uid(), name: `Karnet ${c.n}`, grp: g, steps: [{ from: today(), amt: a }], to: '', months: [m], ov: {} }); }, `Karnet w planie: ${zl(a)}, co roku w miesiącu ${mn('2026-' + String(m).padStart(2, '0')).split(' ')[0]}.`); },
  jkgo: () => { ui.pr = null; ui.wm = today(); jump('podsumowanie', 'junk'); },
  jk: d => { ui.jk = ui.jk === +d.v ? null : +d.v; ui.jkm = 0; render(); }, jkm: () => { ui.jkm = !ui.jkm; render(); },
  jkno: d => edit(s => { s.settings.jno = [...new Set([...(s.settings.jno || []), d.v])].slice(-400); }, 'Już nie liczę tego jako zbędne.'), jkall: () => edit(s => { delete s.settings.jno; }, 'Liczę znowu wszystko.'),
  eat: () => { const q = eatAvg(); ui.eat = { h: String(q.h), e: String(q.e) }; open({ t: 'eat' }); },
  eatno: () => { ui.dlg = null; edit(s => { s.settings.eatno = 1; }, 'Jedzenie zostaje razem.'); },
  eatgo: () => {
    const h = num(ui.eat.h), e = num(ui.eat.e), W = rcDef(), id = uid(), t = today(); if (eatC()) return; if (!(h >= 0) || !(e >= 0)) return toast('Wpisz obie kwoty.'); let n = 0; const I = new Set(allTx().filter(x => x.cat === W && isEat(x.shop)).map(x => x.id)), RU = new Set(S.rules.filter(r => r.n[0] === '@' && r.c === W && isEat(r.n.slice(1))).map(r => r.n)); ui.dlg = null;
    edit(s => {
      const i = s.streams.findIndex(x => x.id === W), w = s.streams[i]; if (i < 0) return; const less = v => Math.max(0, R.r2((+v || 0) - e));
      w.steps = [...(w.steps || []).filter(q => (q.from || '') < t), { from: t, amt: h }, ...(w.steps || []).filter(q => q.from > t).map(q => ({ ...q, amt: less(q.amt) }))]; for (const m in w.ov || {}) if (m >= t) w.ov[m] = less(w.ov[m]);
      s.streams.splice(i + 1, 0, { id, name: 'Jedzenie na mieście', grp: w.grp, steps: [{ from: t, amt: e }], to: '', months: [], ov: {}, todo: false }); s.settings.rcCat = W;
      for (const m in s.tx) for (const x of s.tx[m]) if (I.has(x.id)) { x.cat = id; n++; } s.rules = s.rules.map(r => RU.has(r.n) ? { ...r, c: id } : r);
    }); toast(`Rozdzielone. Na mieście: ${n} ${plur(n, 'zakup', 'zakupy', 'zakupów')}.`, true);
  },
  mvnot: () => { const I = new Set(mineSug().map(q => q.id)); edit(s => { s.todo.mv = s.todo.mv.map(q => I.has(q.id) ? { ...q, ok: 1 } : q); }, 'Zostają w rozliczeniach.'); },
  mvtx: d => { const q = (S.todo.mv || []).find(z => z.id === d.v), id = uid(); if (!q) return; edit(s => { s.todo.mv = s.todo.mv.filter(z => z.id !== q.id); s.rules = s.rules.filter(r => r.n !== '#' + q.id); (s.tx[q.d.slice(0, 7)] ||= []).push({ id, d: q.d, amt: q.a, cat: '', shop: q.w, note: q.nt || '', bid: q.id, u: 1 }); }, 'Przeniesione do wydatków.'); A.txedit({ v: id, m: q.d.slice(0, 7) }); },
  cln: () => { ui.sp = {}; ui.cln = { low: true }; open({ t: 'cln' }); }, clnlow: () => { ui.cln.low = !ui.cln.low; render(); },
  clngo: () => {
    const low = ui.cln.low, was = past.length, n0 = S.streams.length; if (spOpts().some(o => ui.sp['on' + o.n] ?? spOn(o))) A.splgo(); const nb = S.streams.length - n0;
    const g = clnG(), c = {}; for (const q of [...g.back, ...g.mix, ...g.big]) c[q.k] = ''; for (const q of g.low) c[q.k] = low ? webOther() : ''; const n = sum([...g.ok, ...g.own, ...(low ? g.low : [])], q => q.L.length);
    ui.sk = { c, ai: new Set(), m: {}, o: null, busy: false }; if (n) A.sksave({}); ui.sk = null; ui.dlg = null; if (past.length > was + 1) past.splice(was + 1); render();
    toast(`Posprzątane: ${n} ${plur(n, 'operacja', 'operacje', 'operacji')}${nb ? `, nowe kategorie: ${nb}` : ''}.`, true);
  },
  spl: () => { ui.sp = {}; open({ t: 'spl' }); }, spon: d => { const o = spOpts()[+d.v]; ui.sp['on' + o.n] = !(ui.sp['on' + o.n] ?? spOn(o)); render(); },
  splgo: () => {
    const W = webOther(), L = spOpts().filter(o => ui.sp['on' + o.n] ?? spOn(o)).map(o => ({ ...o, id: uid(), a: Math.max(0, num(ui.sp[o.n] ?? o.avg) || 0) })), t = today(), T = sum(L, o => o.a); if (!L.length) return; let n = 0; ui.dlg = null;
    const o = L.some(q => q.K[0] === HEAL) && OZE(), min = o && num(ui.sp.oz ?? ozMin());
    edit(s => { if (min > 0) { putOwn(s, 'apteka', o.id, min); for (const m in s.tx) for (const x of s.tx[m]) if ((!x.cat || x.cat === W) && !x.it?.length && gross(x) >= min && /aptek/.test(Insights.fold(Bank.shop(x.shop || '')))) { x.cat = o.id; x.u = 1; } } n = newBud(s, W, L); }); toast(`Gotowe, nowe budżety: ${L.length}. ${n ? `Przeniesione: ${n} ${plur(n, 'pozycja', 'pozycje', 'pozycji')}.` : ''}`, true);
  },
  zwopen: d => { ui.zb = /^(zwr|zrp)$/.test(ui.dlg?.t); const g = zGroup(d.k); if (!g) return toast('Nie widzę już tego zakupu.'); ui.zw = { k: d.k, a: g.zw || g.z?.w ? nfi.format(g.zw || g.z.w) : '', p: g.it.map((l, i) => l.z ? i : -1).filter(i => i >= 0), t: g.z?.t || zwT(g) }; if (!ui.zw.a && g.it.length < 2) ui.zw.a = nfi.format(g.sum); open({ t: 'zw' }); },
  zwpick: d => { const z = ui.zw, i = +d.v, g = zGroup(z.k); z.p = z.p.includes(i) ? z.p.filter(q => q !== i) : [...z.p, i]; const v = R.r2(sum(z.p, i => g.it[i]?.a || 0)); z.a = v ? nfi.format(v) : ''; render(); },
  zwall: () => { const z = ui.zw, g = zGroup(z.k); z.p = g.it.map((_, i) => i); z.a = nfi.format(g.sum); render(); },
  zfind: d => { ui.zpq = ''; open({ t: 'zfind', id: d.i }); },
  zpgo: d => { const r = S.receivables.find(q => q.id === d.i), g = zGroup(d.k); if (!r || !g) return; ui.zb = 1; ui.zw = { k: d.k, a: nfi.format(Math.min(+r.amt || 0, R.r2(g.sum - g.zw))), p: [], r: r.id, t: zwT(g) }; open({ t: 'zw' }); },
  zlink: d => { const r = S.receivables.find(q => q.id === d.i), p = r && zPair(r); if (!p || p.g.k !== d.k || p.t === 'done') return; edit(s => { if (p.t === 'link') { zPut(s, d.k, 'w', p.a); const h = zParts(s, d.k).find(x => x.zs), t = zwT(p.g); if (h?.zs && t >= iso()) h.zs.t = t; } zBind(s, d.i, d.k, p.a); }, `Połączone. ${nf2.format(p.a)} zł z ${p.g.shop} jest zamrożone, a nie wydane.`); },
  backno: d => { ui.dlg = zHome(); edit(s => { s.receivables = s.receivables.filter(q => q.id !== d.v); }, 'Gotowe, saldo konta bez zmian.'); },
  zrp: () => { ui.zrq = ''; ui.zrm = 0; open({ t: 'zrp' }); }, zrm: () => { ui.zrm = 1; render(); },
  zwkeep: d => { const g = zGroup(d.k); if (!g?.z?.w) return; edit(s => { const h = zParts(s, d.k).find(x => x.zs); delete h.zs.w; delete h.zs.t; zApply(s, d.k); s.receivables = s.receivables.filter(q => q.k !== d.k || q.kind !== 'Zwroty'); (s.todo.done[today()] ||= []).push('zt:' + d.k); }, `Zostaje. ${nf2.format(g.z.w)} zł wraca do wydatków.`); },
  zwsent: d => edit(s => { const h = zParts(s, d.k).find(x => x.zs); if (h) delete h.zs.t; }, 'Zapisane, czekasz na pieniądze.'),
  zwsave: d0 => {
    const plan = d0.v === 'plan', d = plan ? { ...d0, v: 'wait' } : d0, z = ui.zw, g = zGroup(z.k); if (!g) return; const v = d.v === 'del' ? 0 : num(z.a), max = z.r || d.v === 'wait' ? R.r2(g.sum - g.zw) : g.sum; if (d.v !== 'del' && !(v > 0)) return toast('Wpisz kwotę albo zaznacz produkty.'); if (v > max + .005) return toast((z.r || d.v === 'wait') && g.zw ? `Z tego zakupu do zwrotu zostało ${nf2.format(max)} zł.` : `Zakup kosztował ${nf2.format(g.sum)} zł, zwrot nie może być większy.`);
    const lk = z.r || g.z?.w && zRec(z.k)?.id || '', got = d.v !== 'del' && d.v !== 'wait', add = z.r ? v : R.r2(v - g.zw); let rest = 0; ui.dlg = zHome(); ui.rz = ui.rz.filter(q => q.k !== z.k || q.src !== 'o');
    edit(s => {
      if (lk && d.v === 'del') zDrop(s, z.k, g.shop); else if (lk) rest = zBind(s, lk, z.k, Math.max(0, d.v === 'wait' ? v : add)); if (d.v === 'wait') { zPut(s, z.k, 'w', v); const h = zParts(s, z.k).find(x => x.zs); if (h?.zs) { if (plan && z.t) h.zs.t = z.t; else delete h.zs.t; } if (!lk) s.receivables.push({ id: uid(), name: `${g.shop}: ${(zTop(g) || 'zwrot').slice(0, 40)}`, amt: v, kind: 'Zwroty', k: z.k }); return; }
      const P = zParts(s, z.k), L = P.flatMap(x => x.it || []); L.forEach((l, i) => { if (v && z.p.includes(i)) l.z = 1; else if (!z.r) delete l.z; }); if (d.v === 'del' || lk) { const h = P.find(x => x.zs); if (h) delete h.zs.w; } zPut(s, z.k, 'r', z.r ? R.r2(g.zw + v) : v);
    }, d.v === 'del' ? 'Zwrot usunięty.' : (plan ? `Zamrożone: ${nf2.format(v)} zł, nie liczę do wydatków.` : d.v === 'wait' ? `Czekasz na ${nf2.format(v)} zł.` : `Zwrot ${nf2.format(v)} zł zapisany.`) + (rest ? ` Reszta, ${zl(rest)}, zostaje osobno.` : ''));
    if (lk && got && add > 0) { ui.zb = 1; open({ t: 'back', id: lk }); }
  },
  zwmore: () => { ui.zall = !ui.zall; render(); }, zwold: () => { const L = zOld(zGrps()); edit(s => { for (const q of L) { const g = zGroup(q.k); zPut(s, q.k, 'r', R.r2(Math.min(g.sum, g.zw + g.z.w))); s.receivables = s.receivables.filter(x => x.k !== q.k || x.kind !== 'Zwroty'); } }, `Zwroty zapisane: ${L.length}.`); },
  webfix: () => { let n = 0; const was = S; edit(s => { n = webFix(s) + ordFix(s); }); toast(S === was ? 'Wszystko już uporządkowane.' : n ? `Gotowe. Inną kategorię dostało: ${n} ${plur(n, 'pozycja', 'pozycje', 'pozycji')}.` : 'Gotowe. Rodzaje zakupów poprawione.', S !== was); },
  zwgot: d => { const g = zGroup(d.k); if (!g?.z?.w) return; const v = R.r2(Math.min(g.sum - g.zw, g.z.w)), q = zRec(d.k); edit(s => { zPut(s, d.k, 'r', R.r2(g.zw + v)); if (q) s.receivables.find(x => x.id === q.id).amt = v; }, 'Zwrot zapisany.'); if (q) { ui.zb = 1; open({ t: 'back', id: q.id }); } },
  rcp: d => open({ t: 'rcp', id: d.v }), techo: d => { ui.to = ui.to === d.k ? null : d.k; render(); }, techs: () => { ui.ts = !ui.ts; render(); },
  ubt: d => { ui.ub = d.v; ui.un = 10; render(); }, ubmore: () => { ui.un = (ui.un || 10) + 20; render(); },
  techmore: () => { ui.tn = (ui.tn || 8) + 20; render(); },
  propen: d => { const g = zGroup(d.k); if (!g) return toast('Nie widzę już tego zakupu.'); const P = zParts(S, d.k), on = g.it.map((l, i) => l.pr ? i : -1).filter(i => i >= 0), w = P.find(x => x.pr)?.pr || g.it.find(l => l.pr)?.pr; ui.pz = { k: d.k, was: !!w, who: w && w !== 1 ? String(w) : '', p: on.length ? on : +d.i >= 0 ? [+d.i] : g.it.length === 1 ? [0] : [] }; open({ t: 'pz' }); },
  prpick: d => { const z = ui.pz, i = +d.v; z.p = z.p.includes(i) ? z.p.filter(q => q !== i) : [...z.p, i]; render(); },
  prsave: d => {
    const z = ui.pz, g = zGroup(z.k), del = d.v === 'del', who = z.who.trim().slice(0, 40) || 1; if (!g) return; if (!del && g.it.length && !z.p.length) return toast('Zaznacz, co jest prezentem.'); ui.dlg = null;
    edit(s => { const P = zParts(s, z.k), L = P.flatMap(x => x.it || []); L.forEach((l, i) => { if (!del && z.p.includes(i)) l.pr = who; else delete l.pr; }); for (const x of P) if (!del && !L.length) x.pr = who; else delete x.pr; }, del ? 'To już nie prezent.' : 'Zapisane jako prezent.');
  },
  dupdel: d => { const q = dupPairs().find(z => z.id === d.i); if (!q) return; const bad = d.v === 'a' ? q.a : q.b, ok = d.v === 'a' ? q.b : q.a; edit(s => { const O = zParts(s, bad.k), P = zParts(s, ok.k), ids = [...new Set(O.flatMap(x => [x.bid, ...(x.bx || [])]).filter(Boolean))]; if (ids.length) for (const x of P) { if (!x.bid) x.bid = ids[0]; x.bx = [...new Set([...(x.bx || []), ...ids])].filter(i => i !== x.bid); if (!x.bx.length) delete x.bx; } const xid = O.find(x => x.xid)?.xid; if (xid) for (const x of P) x.xid ||= xid; const zs = O.find(x => x.zs)?.zs; if (zs && !P.some(x => x.zs)) zMove(s, bad.k, ok.k); for (const m in s.tx) if (s.tx[m].some(x => gKey(x) === bad.k)) dropTx(s, m, x => gKey(x) === bad.k); if (zs && !P.some(x => x.zs)) { P[0].zs = zs; zApply(s, ok.k); } }, 'Powtórka usunięta.'); if (!dupPairs().length) { ui.dlg = null; render(); } },
  dupone: d => {
    const q = dupPairs().find(z => z.id === d.i && z.pay); if (!q) return; edit(s => { let x; for (const m in s.tx) { x ||= s.tx[m].find(t => t.id === q.b.k); s.tx[m] = s.tx[m].filter(t => t.id !== q.b.k); } joinPay(s, q.a.k, x, q.a.sum); }, 'Połączone w jeden zakup.'); if (!dupPairs().length) { ui.dlg = null; render(); }
  },
  dupno: d => { edit(s => { s.settings.nodup = [...new Set([...(s.settings.nodup || []), d.i])].slice(-300); }, 'Zostają oba.'); if (!dupPairs().length) { ui.dlg = null; render(); } },
  bkmay: d => { const o = ui.bk.ops.find(q => q.id === d.v); if (o) { delete o.st; o.sure = 1; } render(); },
  bignew: d => { ui.big = { n: d.v || '', m: `${+today().slice(0, 4) + 1}-06`, a: '', b: '', bn: '', use: 'a' }; open({ t: 'big' }); },
  bigedit: d => { const x = S.streams.find(q => q.id === d.v), b = x?.big; if (!b) return; ui.big = { id: x.id, n: x.name, m: b.m, a: nfi.format(b.a), b: b.b ? nfi.format(b.b) : '', bn: b.bn || '', use: b.use }; open({ t: 'big' }); },
  biguse: d => edit(s => { const x = s.streams.find(q => q.id === d.v); x.big.use = d.k; bigFix(x); }),
  bigmove: d => edit(s => { const x = s.streams.find(q => q.id === d.v); x.big.m = M.add(today(), 1); bigFix(x); }, 'Przesunięte na następny miesiąc.'),
  bigpick: d => { ui.big.use = d.v; render(); },
  bigsave: () => {
    const z = ui.big, a = num(z.a), b = num(z.b), n = z.n.trim(); if (!n) return toast('Wpisz, co to za wydatek.'); if (!(a > 0)) return toast('Wpisz kwotę.'); if (z.b.trim() && !(b > 0)) return toast('Druga kwota jest nieczytelna.'); if (!/^\d{4}-\d\d$/.test(z.m || '')) return toast('Wybierz miesiąc.');
    ui.dlg = null; edit(s => { let x = z.id && s.streams.find(q => q.id === z.id); if (!x) { let g = s.groups.find(q => q.type === 'out'); if (!g) s.groups.push(g = { id: uid(), name: 'Wydatki', type: 'out' }); s.streams.push(x = { id: uid(), grp: g.id, months: [], todo: true }); } x.name = n.slice(0, 60); x.big = { a: R.r2(a), b: b > 0 ? R.r2(b) : 0, bn: z.bn.trim().slice(0, 40), m: z.m, use: b > 0 ? z.use : 'a' }; bigFix(x); }, 'Zapisane w planie.');
  },
  bigdel: d => { const used = Object.values(S.tx).flat().some(x => x.cat === d.v); if (used) return toast('Masz już zapisany wydatek w tej pozycji. Najpierw zmień mu kategorię.'); ui.dlg = null; edit(s => { s.streams = s.streams.filter(q => q.id !== d.v); }, 'Usunięte z planu.'); },
  bigjar: d => { const x = S.streams.find(q => q.id === d.v), v = bigAmt(x), n = Math.max(1, M.diff(today(), x.big.m)); ui.dlg = null; edit(s => { s.streams = s.streams.filter(q => q.id !== d.v); s.jars.push({ id: uid(), name: x.name, amt: 0, goal: v, by: x.big.m, acc: '', stop: true, col: JARC[s.jars.length % JARC.length], steps: [{ from: today(), amt: Math.ceil(v / n) }], log: [] }); }, `Skarbonka gotowa: ${zl(Math.ceil(v / n))} na miesiąc.`); },
  rcclean: () => { ui.rc = ui.rc.filter(q => { if (q.st === 'err') delete RF[q.id]; return q.st !== 'err'; }); if (!ui.rc.length && !ui.rz.length) ui.dlg = null; render(); },
  mailread: () => {
    const L = ui.mail.L.filter(m => m.on && !ui.rc.some(q => q.gm === m.id)).slice(0, 40); if (!L.length) return; for (const m of L) { const id = uid(); RF[id] = { mail: m }; ui.rc.push({ id, name: m.s, st: 'wait', gm: m.id }); m.on = false; m.seen = true; } open({ t: 'rc' }); rcRead();
  },
  rcall: () => { ui.rcAll = true; render(); },
  rcdel: d => { ui.rc = ui.rc.filter(q => q.id !== d.v); delete RF[d.v]; render(); },
  rcagain: d => { const q = ui.rc.find(z => z.id === d.v); q.st = RF[d.v] ? 'wait' : 'err'; if (!RF[d.v]) q.msg = 'Strona się odświeżyła. Wybierz plik jeszcze raz.'; render(); rcRead(); },
  txall: () => { ui.txAll = !ui.txAll; render(); },
  mjed: () => { ui.ed = !ui.ed; render(); },
  zk: d => { ui.zk = d.v; render(); scrollTo(0, 0); },
  zpay: d => { ui.zpay = d.v; ui.zo = null; render(); },
  zo: d => { ui.zo = ui.zo === d.v ? null : d.v; render(); },
  zmore: () => { ui.zn = (ui.zn || 60) + 100; render(); },
  pmore: () => { ui.pn = (ui.pn || 30) + 50; render(); },
  buy: d => open({ t: 'buy', id: d.v }),
  buyadd: () => {
    const n = keep('want').trim().slice(0, 80), a = Math.max(0, num(keep('wantp')) || 0); if (!n) return $('k-want')?.focus();
    if (buyL().some(b => !b.ok && Insights.fold(b.n) === Insights.fold(n))) return toast('To już jest na liście.');
    const jar = buyJar(n), j = S.jars.find(q => q.id === jar); drop('want'); drop('wantp'); edit(s => { (s.lista.buy ||= []).push({ id: uid(), n, a: R.r2(a), jar, d: iso() }); }, j ? `Na liście: ${n}, ze skarbonki ${j.name}.` : `Na liście: ${n}.`); $('k-want')?.focus();
  },
  buyok: d => { const b = buyL().find(q => q.id === d.v), j = S.jars.find(q => q.id === b?.jar); if (!b) return; edit(s => { const q = s.lista.buy.find(z => z.id === d.v); if (q.ok) delete q.ok; else q.ok = 1; }, b.ok ? 'Wraca na listę.' : !j ? 'Kupione.' : S.streams.some(x => x.jar === j.id) ? `Kupione. Zakup zejdzie ze skarbonki ${j.name}, gdy zapiszesz go w wydatkach.` : `Kupione. W wydatkach wybierz przy tym zakupie skarbonkę ${j.name}.`); },
  buydel: d => { ui.dlg = null; edit(s => { s.lista.buy = s.lista.buy.filter(q => q.id !== d.v); }, 'Usunięte z listy.'); },
  buyclr: () => { ui.buyD = false; edit(s => { s.lista.buy = s.lista.buy.filter(q => !q.ok); }, 'Kupione usunięte z listy.'); },
  buydone: () => { ui.buyD = !ui.buyD; render(); }, buyall: () => { ui.buyAll = true; render(); },
  lsown: d => {
    const n = (d.n || keep('buy')).trim().slice(0, 80); if (!n) return; if (!d.n) drop('buy');
    if (S.lista.own.some(o => !o.ok && Insights.fold(o.n) === Insights.fold(n))) return toast('To już jest na liście.');
    edit(s => { s.lista.own = s.lista.own.filter(o => Insights.fold(o.n) !== Insights.fold(n)); s.lista.own.push({ id: uid(), n }); }, `Na liście: ${n}.`);
  },
  lsok: d => edit(s => { const o = s.lista.own.find(q => q.id === d.v); if (o.ok) delete o.ok; else o.ok = 1; }),
  lsdel: d => edit(s => { s.lista.own = s.lista.own.filter(q => q.id !== d.v); }, 'Usunięte z listy.'),
  lsclear: () => edit(s => { s.lista.own = s.lista.own.filter(q => !q.ok); }, 'Kupione usunięte z listy.'),
  lssug: d => edit(s => { if (s.lista.ok[d.v] === iso()) delete s.lista.ok[d.v]; else s.lista.ok[d.v] = iso(); }),
  lsskip: d => { const p = listSug().find(q => q.k === d.v); edit(s => { s.lista.skip[d.v] = addD(iso(), p?.every || 7); }, 'Przypomnę następnym razem.'); },
  lsnever: d => edit(s => { s.lista.skip[d.v] = '9999'; }, 'Nie będę tego podpowiadać.'),
  lsback: d => edit(s => { delete s.lista.skip[d.v]; }, 'Znów będę to podpowiadać.'),
  lsshare: async () => {
    const t = [...S.lista.own.filter(o => !o.ok).map(o => [o.n, cheapAt(o.n)]), ...listSug().filter(p => !p.ok).map(p => [p.n, cheapAt(p.n, p)])].map(([n, c]) => '- ' + n + (c?.shop ? ` (taniej: ${c.shop})` : '')).join('\n'); if (!t) return toast('Wszystko już kupione.');
    try { if (navigator.share) await navigator.share({ title: 'Lista zakupów', text: t }); else { await navigator.clipboard.writeText(t); toast('Lista skopiowana.'); } } catch (e) { if (e?.name !== 'AbortError') toast('Nie udało się wysłać listy.'); }
  },
  gwadd: d => {
    const g = d.k && zGroup(d.k), one = g && (+d.i >= 0 ? g.it[+d.i] : g.it.length === 1 ? g.it[0] : null), id = uid();
    edit(s => s.gwar.push({ id, n: one?.n || (g ? 'Zakup: ' + g.shop : 'Nowa rzecz'), shop: g?.shop || '', d: g?.d || iso(), amt: R.r2(one?.a ?? g?.sum ?? 0), mies: 24, dni: 0, note: '', ...(g ? { k: g.k } : {}) })); open({ t: 'gwar', id });
  },
  gwdel: d => { ui.dlg = null; edit(s => { s.gwar = s.gwar.filter(q => q.id !== d.v); }, 'Usunięte.'); if (FIN) setTimeout(() => { if (!S.gwar.some(q => q.id === d.v)) FIN.photo.del(d.v); }, 60000); }, // minuta na „Cofnij”
  sumtab: d => A.go({ v: d.v === 'oplaty' ? 'oplaty' : 'podsumowanie' }),
  help: () => { help = !help; try { localStorage.setItem('fin-help', help ? '1' : ''); } catch (e) { } render(); },
  spall: () => { ui.spAll = !ui.spAll; render(); }, tdall: () => { ui.tdAll = !ui.tdAll; render(); },
  nextm: d => { ui.pr = null, ui.wm = d.v; A.go({ v: 'wydatki' }); },
  sumgo: d => { if (d.v) ui.pr = null, ui.wm = d.v; A.go({ v: d.v ? 'podsumowanie' : 'oplaty' }); },
  prow: d => { ui.prow = ui.prow === d.v ? null : d.v; ui.phis = false; render(); },
  suboff: d => edit(s => { s.subs.push({ id: uid(), key: d.v, off: true }); }, 'Ukryte.'),
  subshow: () => edit(s => { s.subs = s.subs.filter(q => !q.off); }),
  subplan: d => {
    const q = fixedAll().auto.find(z => z.key === d.v), g = S.groups.find(z => z.type === 'out'); if (!q || !g) return;
    edit(s => {
      const id = uid(), nx = M.add(today(), 1), a = M.mon(q.next.slice(0, 7));
      s.streams.push({ id, name: q.name, grp: g.id, steps: [{ from: nx > s.settings.start ? nx : s.settings.start, amt: q.amt }], to: '', months: q.per === 1 ? [] : Array.from({ length: 12 / q.per }, (_, i) => (a - 1 + i * q.per) % 12 + 1).sort((x, y) => x - y), ov: {}, todo: true });
      for (const m in s.tx) for (const x of s.tx[m]) if (!x.cat && x.shop && '@' + R.norm(x.shop) === q.key) x.cat = id;
      s.rules = s.rules.filter(z => z.n !== q.key); s.rules.push({ n: q.key, c: id });
    }, `${q.name}: jest w planie od następnego miesiąca.`);
  },
  tidy: async d => {
    if (ui.tidy) return; if (!rcTodo()) return d?.auto || toast('Wszystko jest już uporządkowane.');
    ui.tidy = { p: 0 }; let n = 0, moved = 0, err = null, tries = 0; const tried = new Set(), all = rcTodo(); render();
    // po 100 nazw, każda porcja od razu trafia do zapisu; przy limicie zapytań chwila przerwy i dalej
    for (;;) {
      const un = [...new Set(Object.values(tidyG()).flat().flatMap(x => x.it.filter(tidyL).map(l => l.n)))].filter(q => !tried.has(q)).slice(0, 100); if (!un.length || !ai) break;
      const got = await aiSort(un), k = Object.keys(got).length - 1;
      if (got.$err) { err = got.$err; if (err.code === 'rate_limited' && FIN && !err.day && all > 100 && tries++ < 4) { ui.tidy.w = true; render(); await new Promise(r => setTimeout(r, 40000)); ui.tidy.w = false; continue; } break; }
      err = null; tries = 0; un.forEach(q => tried.add(q)); if (k > 0) { n += k; moved += tidyIn(got); } ui.tidy.p = Math.min(99, Math.round(tried.size / Math.max(all, tried.size) * 100)); render();
    }
    ui.tidy = null; aiLim(err); render(); if (!n) return d?.auto || toast(RCERR[err?.code] || 'Nie udało się. Spróbuj jeszcze raz.');
    toast(`Rozpoznane produkty: ${n}. Do innych kategorii przeszło: ${moved}.${err ? ' Skończył się limit, resztę dokończę sam później.' : ''}`);
    if (!err && FIN && prodTodo().length) A.sorts({ auto: 1 });
  },
  pv: d => { ui.pv = d.v; ui.pt = null; if (d.v === 'rodzaje' && ui.ps === 'ceny') ui.ps = 'kwota'; ui.prow = null; ui.pn = 0; render(); },
  pdz: d => { ui.pd = d.v || null; ui.prow = null; ui.pn = 0; render(); },
  krow: d => { ui.kr = ui.kr === d.v ? null : d.v; render(); }, kweak: () => { ui.kw = !ui.kw; render(); },
  knot: d => { ui.kr = null; edit(s => { const o = s.lista.nocmp ||= {}; if (o[d.v]) delete o[d.v]; else o[d.v] = 1; }, S.lista.nocmp?.[d.v] ? 'Wraca do porównania.' : 'Pominięte w porównaniu.'); },
  pfix: () => { ui.pfix = !ui.pfix; render(); }, phis: () => { ui.phis = !ui.phis; render(); },
  pone: d => { ui.pfix = !!d.fix; ui.pt = d.t; ui.pv = 'osobno'; ui.pq = ''; if (ui.ps === 'ceny') ui.ps = 'kwota'; ui.prow = d.v; ui.pn = 300; ui.phis = false; render(); document.querySelector('.pp.on')?.scrollIntoView({ block: 'nearest' }); },
  ptype: d => { ui.pt = d.v || null; ui.pv = d.v ? 'osobno' : 'rodzaje'; if (ui.ps === 'ceny') ui.ps = 'kwota'; ui.prow = null; ui.pn = 0; render(); },
  psplit: d => { const p = prodAll().IT.find(q => q.k === d.v); if (p) edit(s => { for (const k of p.names) s.same[k] = '=' + k; }, 'Rozdzielone.'); },
  sorts: async d => {
    if (ui.tidy) return; const all = prodTodo().length; if (!all) return toast('Wszystkie produkty są uporządkowane.');
    ui.tidy = { p: 0, t: 'Porządkuję produkty' }; let n = 0, err = null, tries = 0; const tried = new Set(); render();
    for (;;) {
      const un = prodTodo().filter(q => !tried.has(q)).slice(0, 80); if (!un.length || !ai) break;
      try {
        const got = Insights.described(await ai.json(Insights.describe(un, ptypes()), {}), un), k = Object.keys(got); err = null; tries = 0; un.forEach(q => tried.add(q));
        if (k.length) { n += k.length; const s = clone(S); Object.assign(s.prod, got); put(s); }
      } catch (e) { err = e; if (e?.code === 'rate_limited' && FIN && !e.day && tries++ < 4) { ui.tidy.w = true; render(); await new Promise(r => setTimeout(r, 40000)); ui.tidy.w = false; continue; } break; }
      ui.tidy.p = Math.min(99, Math.round(tried.size / all * 100)); render();
    }
    ui.tidy = null; aiLim(err); render(); if (!n) return d.auto || toast(RCERR[err?.code] || 'Nie udało się. Spróbuj jeszcze raz.');
    if (!d.auto) toast(`Uporządkowane produkty: ${n}.${err ? ' Skończył się limit, resztę dokończę sam później.' : ''}`);
  },
  vhide: d => edit(s => { const h = s.settings.hide; s.settings.hide = h.includes(d.v) ? h.filter(k => k !== d.v) : [...h, d.v]; }),
  jar: d => open({ t: 'jar', id: d.v }),
  jarcat: d => edit(s => { const x = s.streams.find(q => q.id === d.i); if (x.jar === d.v) { x.jar = ''; delete x.jf; } else jarLink(s, d.i, d.v); }, S.streams.find(q => q.id === d.i)?.jar === d.v ? 'Odłączone od skarbonki.' : 'Zakupy będą schodzić ze skarbonki.'),
  jarnew: d => { const x = S.streams.find(q => q.id === d.v), id = uid(), a = Math.max(0, +d.i || 0); if (!x) return; edit(s => { s.jars.push({ id, name: x.name, amt: 0, goal: null, by: '', acc: '', stop: true, col: JARC[s.jars.length % JARC.length], steps: [{ from: M.add(today(), 1), amt: a }], log: [] }); const q = s.streams.find(z => z.id === d.v); q.jar = id; q.jf = M.add(today(), 1); }, `Skarbonka ${x.name}: ${n0(a)} zł na miesiąc od ${GEN[M.mon(M.add(today(), 1)) - 1]}.`); open({ t: 'jar', id }); },
  tipall: () => edit(s => { s.settings.tipno = []; }),
  tipno: d => edit(s => { s.settings.tipno = [...new Set([...(s.settings.tipno || []), d.v])]; }, 'Ukryte.'),
  jarset: d => edit(s => jarMonSet(s, d.v, +d.i), 'Zapisane. Nowa kwota działa od następnej wpłaty.'),
  jarcol: d => edit(s => { s.jars.find(q => q.id === d.v).col = d.i; }),
  jarmv: d => { ui.jm = { amt: '', k: 'in', o: '' }; open({ t: 'jarmv', id: d.v }); $('jm-amt')?.focus(); },
  jarmk: d => { ui.jm.k = d.v; render(); },
  jarok: () => {
    const t = ui.jm, v = num(t.amt), id = ui.dlg.id, k = t.k === 'out' ? -1 : 1; if (!(v > 0)) return toast('Wpisz kwotę.'), $('jm-amt').focus();
    const src = k < 0 ? S.jars.find(q => q.id === id) : S.jars.find(q => q.id === t.o);
    if (src && jarBal(src) < v) return toast(`W skarbonce ${src.name} jest tylko ${nf2.format(jarBal(src))} zł.`);
    ui.dlg = null;
    edit(s => { const a = s.jars.find(q => q.id === id), b = s.jars.find(q => q.id === t.o); a.log.push({ id: uid(), d: iso(), amt: k * v, ...(b ? { o: b.id } : {}) }); if (b) b.log.push({ id: uid(), d: iso(), amt: -k * v, o: a.id }); }, `${k > 0 ? 'Dołożone' : 'Wyjęte'}: ${nf2.format(v)} zł.`);
  },
  jardel: d => { ui.dlg = null; edit(s => { for (const l of [...s.loans, ...s.streams, ...(s.lista.buy || [])]) if (l.jar === d.v) { l.jar = ''; delete l.jf; } s.jars = s.jars.filter(q => q.id !== d.v); for (const m in s.tx) for (const x of s.tx[m]) if (x.cat === 'jar:' + d.v) x.cat = ''; s.rules = s.rules.filter(q => q.c !== 'jar:' + d.v); if (s.settings.own) s.settings.own = s.settings.own.map(r => r.c === 'jar:' + d.v ? { ...r, c: '' } : r).filter(r => r.c || r.k); }, 'Skarbonka usunięta. Pieniądze wróciły do wolnych.'); },
  repaid: d => edit(s => { const x = s.tx[d.m].find(q => q.id === d.v); x.back = R.r2(x.full - x.amt); }, 'Oddane.'),
  bkgrp: d => { ui.bk.open = ui.bk.open === d.v ? null : d.v; ui.bk.one = null; render(); },
  bkold: d => { const lim = addD(iso(), -60); for (const o of ui.bk.ops) if (!o.st && o.d < lim) { if (d.v === 'ask' && o.kind === 'ask' && !o.c) o.c = 'skip'; if (d.v === 'fr' && o.kind === 'friend' && !o.ret && !o.tgt) o.tgt = 'no'; } render(); },
  bkone: d => { ui.bk.one = ui.bk.one === d.v ? null : d.v; render(); },
  bkshare: d => { const o = ui.bk.ops.find(q => q.id === d.v); if (+d.k === 1) delete o.my; else o.my = R.r2(o.amt / d.k); render(); },
  sk: () => { ui.sk = { c: {}, ai: new Set(), m: {}, o: null, busy: false }; open({ t: 'sk' }); skAi(); }, sko: d => { ui.sk.o = ui.sk.o === d.v ? null : d.v; render(); }, skm: d => { ui.sk.m[d.v] = !ui.sk.m[d.v]; render(); }, bkkn: () => { ui.bk.kn = !ui.bk.kn; render(); },
  sksave: () => {
    const P = skPick().map(g => [g, skVal(g)]), n = sum(P, q => q[0].L.length), left = skG().no.filter(g => !skVal(g)).length; ui.dlg = null; ui.sk = null;
    edit(s => {
      const ch = {}, inc = {}; for (const [g, v] of P) for (const x of g.L) (g.inc ? inc : ch)[x.id] = [g, v, x]; const drop = [], rule = (k, c) => { s.rules = s.rules.filter(r => r.n !== k); s.rules.push({ n: k, c }); };
      for (const m in s.tx) s.tx[m] = s.tx[m].filter(x => { const q = ch[x.id]; if (!q) return true; if (q[1] === 'own' || MVN[q[1]]) { drop.push(x.bid, ...(x.bx || [])); if (MVN[q[1]]) putMv(s, { id: x.bid, d: x.d, nm: q[0].n, note: x.note }, gross(x), q[1]); return false; } x.shop = q[0].n; x.cat = q[1] === 'poza' || q[1] === 'gift' ? '' : q[1]; if (q[1] === 'gift') x.pr = 1; x.u = 1; return true; });
      for (const [g, v] of P) if (g.inc) { if (v === 'own' && g.k !== 'i:me' && !s.settings.me && person(g.n)) s.settings.me = Bank.fold(g.n).split(' ').slice(0, 2).join(' '); } else if (v === 'p2p') learnP(s, g.n); else if (v !== 'cash' && v !== 'gift' && g.n !== Bank.NONAME && s.settings.rcLearn && !isMe(g.n)) rule(g.k, v === 'own' ? '-' : v === 'poza' ? '' : v);
      for (const m in s.inc) s.inc[m] = s.inc[m].filter(x => { const q = inc[x.id]; if (!q) return true; if (q[1] === 'in') { x.u = 1; return true; } if (q[1] === 'zw' && q[2].z) { const t = Object.values(s.tx).flat().find(y => y.id === q[2].z.id); if (t) zPut(s, gKey(t), 'b', { id: x.bid, a: x.amt }); } if (q[1] === 'no' && !isMe(x.nm) && (whoP(q[0].n) || person(q[0].n) || shopIn(x.nm))) putMv(s, { id: x.bid, d: x.d, nm: inName(q[0].n) || q[0].n }, -x.amt, 'p2p'); drop.push(x.bid); return false; });
      const D = new Set(drop.map(i => '#' + i)); s.rules = s.rules.filter(r => !D.has(r.n) && !/^@(transakcja .*wykonana|https$)/.test(r.n)); for (const k of D) s.rules.push({ n: k, c: '-' }); s.rules = s.rules.slice(-4000);
    }, `Ułożone: ${n} ${plur(n, 'operacja', 'operacje', 'operacji')}.${left ? ` Na później: ${left} ${plur(left, 'sklep', 'sklepy', 'sklepów')}.` : ''}`);
  },
  bklate: () => bkRead([], null, late()),
  bqgo: () => bkRead([], BQ().list), bqext: () => postMessage({ t: 'fin-ext-open' }, location.origin),
  bksave: () => {
    setTimeout(() => { lateTop(); twinFix(); }, 2500); const B = ui.bk, L = bkSave(), biz = B.ops.filter(o => o.kind === 'firm' && !o.st).length, done = B.ops.filter(o => !o.st && (o.kind === 'ask' && o.c === 'skip' || MVN[o.c] || o.kind === 'friend' && o.tgt)).length; ui.bk = null; ui.dlg = null; const nil = B.api && B.ops.every(o => o.st === 'dup' || o.st === 'wait' || o.kind === 'own'), wt = B.ops.filter(isLate), here = new Set(B.ops.filter(o => o.st !== 'wait').map(o => o.id));
    if (B.api) { const doneIds = new Set(B.ops.map(o => o.id)); bqDone(new Set(BQ().list.flatMap(a => a.tx.map(t => t.id)).filter(id => !doneIds.has(id)))); }
    if (L.length) ui.pr = null, ui.wm = L.map(o => o.d.slice(0, 7)).sort().at(-1);
    if (nil && B.led?.length) { quiet(s => kontPut(s, B.led)); B.led = []; }
    edit(s => {
      if (B.led?.length) kontPut(s, B.led);
      const made = {}, all = () => Object.values(s.tx).flat();
      for (const o of B.ops) if (o.ref && (o.st === 'have' || o.st === 'maybe')) for (const x of all()) if (o.ref.includes(x.id)) { if (!x.shop && !x.rid && !x.bid && o.st === 'have') { x.shop = o.nm; if (x.d.slice(0, 7) === o.d.slice(0, 7)) x.d = o.d; } if (x.bid && x.bid !== o.id) (x.bx ||= []).push(o.id); else x.bid = o.id; }
      // ta sama operacja pobrana jeszcze raz: poprawiam nazwę uciętą wcześniej i usuwam własne przelewy
      const DU = new Map(B.ops.filter(o => o.st === 'dup').map(o => [o.id, o])); if (DU.size) {
        for (const m in s.tx) s.tx[m] = s.tx[m].filter(x => { const o = !x.rid && DU.get(x.bid); if (!o) return true; if (o.kind === 'own') return !!(x.u || x.zs || x.full); if (/^(Opłaty bankowe|Podatek od odsetek)$/.test(o.nm) && x.shop === 'Opłaty bankowe') { x.shop = o.nm; x.note ||= o.note || ''; return true; } if (o.nm !== x.shop && (Bank.shop(x.shop) !== x.shop || x.shop === Bank.NONAME || x.shop.length > 3 && Bank.fold(o.nm).startsWith(Bank.fold(x.shop))) && o.nm !== Bank.NONAME && (o.kind === 'out' || o.kind === 'ask')) { x.shop = o.nm; if (!x.u && !x.cat) x.cat = bkSug(o.nm, o); } return true; });
        for (const m in s.inc) s.inc[m] = s.inc[m].filter(x => x.u || DU.get(x.bid)?.kind !== 'own');
        s.firm.ops = s.firm.ops.filter(x => DU.get(x.id)?.kind !== 'own');
      }
      for (const o of B.ops) if (o.fix && o.st === 'have') fxSet(s, o.fix, o.amt); // prawdziwa kwota zamiast kursu
      for (const o of L) {
        const m = o.d.slice(0, 7), cat = o.c === 'poza' || o.c === 'gift' ? '' : o.c, T = s.tx[m] ||= [], it = cat && item(cat), bill = it && !daily(it) ? 'pay:' + cat : '';
        // rachunek odhaczony wcześniej z kwotą z planu dostaje prawdziwą kwotę
        let x = bill && T.find(q => q.chk === bill && !q.bid); const nw = !x;
        if (nw) { x = { id: uid(), note: '' }; if (bill && !T.some(q => q.chk === bill)) x.chk = bill; T.push(x); }
        Object.assign(x, { d: o.d, amt: bkMy(o), cat, shop: o.nm, bid: o.id, ...(o.fx ? { fx: { ...o.fx, r: o.amt / o.fx.a } } : {}) }); if (o.note) x.note = o.note; if (o.hand && !cat) x.u = 1; if (o.c === 'gift') x.pr = x.u = 1;
        if (o.my != null && o.my < o.amt) Object.assign(x, { full: o.amt, who: (o.who || '').trim() });
        made[o.id] = x;
      }
      for (const o of B.ops) if (o.kind === 'friend' && o.tgt && o.tgt !== 'no' && !o.st) { const x = o.tgt[0] === 'b' ? made[o.tgt.slice(2)] : all().find(q => q.id === o.tgt.slice(2)); if (x && o.ret) zPut(s, gKey(x), 'b', { id: o.id, a: o.amt }); else if (x) { repay(x, o.amt); (x.rb ||= []).push(o.id); x.who ||= /^Przelew/.test(o.nm) ? '' : o.nm; } }
      for (const o of B.ops) if (!o.st) { if (MVN[o.c] && (o.kind === 'out' || o.kind === 'ask')) { putMv(s, o, o.amt, o.c); if (o.c === 'p2p' && o.hand) learnP(s, o.nm); } else if (o.kind === 'friend' && o.tgt === 'p2p' || o.kind === 'in' && o.inc === 'no' && whoP(o.nm)) { putMv(s, o, -o.amt, 'p2p'); } }
      for (const o of B.ops) if (o.kind === 'in' && !o.st && o.inc !== 'no') (s.inc[o.d.slice(0, 7)] ||= []).push({ id: uid(), d: o.d, amt: o.amt, nm: o.nm, bid: o.id });
      for (const o of B.ops) if (o.kind === 'firm' && !o.st) s.firm.ops.push({ id: o.id, t: o.t, d: o.d, amt: o.amt, per: o.pg ? Firm.perOf(s.firm, s.contracts, o) : o.per || M.add(o.d.slice(0, 7), -1), nm: o.nm, ...(o.t === 'inv' ? { vat: o.vat, no: o.no, ...(o.split ? {} : { est: 1 }) } : {}) });
      if (B.api) for (const n of new Set(B.files.filter(f => f.per).map(f => f.n))) { if (!s.settings.bapi?.[n]) (s.settings.bapi ||= {})[n] = s.banks[n] || []; const P = [...(s.banks[n] || []), ...B.files.filter(f => f.n === n && f.per).map(f => f.per)].sort((a, b) => a[0] < b[0] ? -1 : 1), M1 = []; for (const p of P) { const l = M1.at(-1); if (l && p[0] <= addD(l[1], 1)) { if (p[1] > l[1]) l[1] = p[1]; } else M1.push([...p]); } s.banks[n] = M1; }
      else for (const f of B.files) if (f.per) { const a = s.banks[f.n] ||= []; if (!a.some(q => q[0] <= f.per[0] && q[1] >= f.per[1])) a.push(f.per); }
      const put = (n, c, e) => { s.rules = s.rules.filter(q => q.n !== n); s.rules.push({ n, c, ...(e ? { e } : {}) }); };
      if (B.own?.length) { s.todo.mv = (s.todo.mv || []).filter(q => !B.own.includes(q.id)); for (const i of B.own) put('#' + i, '-'); }
      for (const o of B.ops) if (o.st === 'cancel') put('#' + o.id, '-');
      for (const o of B.ops) if (!o.st) { if (o.kind === 'out' && s.settings.rcLearn && !MVN[o.c] && o.c !== 'gift') put(o.key, o.c === 'skip' ? '-' : o.c === 'poza' ? '' : o.c); if (o.kind === 'ask' && o.c === 'skip' || o.tgt === 'no' || o.inc === 'no') put('#' + o.id, '-', 1); }
      s.rules = s.rules.slice(-4000);
      const Q = [...(s.todo.bk || []).filter(o => !here.has(o.id)), ...wt.map(({ c, mv, hand, cur, my, who, inc, tgt, ...o }) => o)]; if (Q.length) s.todo.bk = Q.slice(-600); else delete s.todo.bk;
    }, nil ? 'Bank sprawdzony, nie ma nic nowego.' : `Zapisane: ${L.length} ${plur(L.length, 'wydatek', 'wydatki', 'wydatków')}, ${nf2.format(sum(L, bkMy))} zł.${biz ? ` W zakładce Firma: ${biz} ${plur(biz, 'pozycja', 'pozycje', 'pozycji')}.` : ''}${done && B.late ? ` Załatwione: ${done}.` : ''}${wt.length ? ` Na później: ${wt.length}, ${plur(wt.length, 'czeka', 'czekają', 'czeka')} w „Do sprawdzenia”.` : ''}`);
  },
  txshare: d => { const v = num(ui.tx.amt); if (!v) return toast('Najpierw wpisz całą kwotę.'); ui.tx.my = nfi.format(R.r2(v / d.k)); render(); },
  rcsave: () => {
    const L = rcOks(), ready1 = L, twin = ui.rc.filter(q => (q.gm || q.on) && q.st === 'ok' && !L.includes(q)), RZ = ui.rz; ui.rz = [];
    ui.rc = ui.rc.filter(q => !L.includes(q) && !twin.includes(q)); L.forEach(q => delete RF[q.id]); if (!ui.rc.length && !ui.rz.length) ui.dlg = null;
    edit(s => {
      const free = Object.values(s.tx).flat().filter(x => x.bid && !x.rid), PP = nearPairs(ready1, free, (q, x) => Math.abs(gross(x) - q.total) < .005 && Bank.fold(x.shop || '') === Bank.fold(q.shop) ? lagFit(q, x.d) : null), took = new Set(PP.values());
      if (twin.length) s.settings.gm = [...new Set([...(s.settings.gm || []), ...twin.map(q => q.gm).filter(Boolean)])].slice(-500); // drugi mail o tym samym zakupie
      for (const q of ready1) {
        const pay = q.fx?.e ? mailBank(s, q, took) : null; if (pay && !pay[3]) fxScale(q, gross(pay[2]));
        const g = {}; q.lines.forEach(l => (g[l.c] ||= []).push(l));
        { const T = c => sum(g[c], l => l.a), big = Object.keys(g).sort((a, b) => T(b) - T(a))[0]; for (const c of Object.keys(g)) if (c !== big && T(c) <= 0) { g[big].push(...g[c]); delete g[c]; } }
        let fl = q.fx?.a, fn = Object.keys(g).length;
        const rid = q.x && Object.values(s.tx).some(a => a.some(x => x.rid === rcKey(q))) ? rcKey(q) + '|' + q.x : rcKey(q);
        // ta sama płatność z wyciągu ustępuje paragonowi, podział ze znajomymi zostaje
        let old = PP.get(q) || null; if (old) for (const m in s.tx) { const i = s.tx[m].indexOf(old); if (i >= 0) { s.tx[m].splice(i, 1); break; } }
        if (!old && (q.gm || q.on || pay)) { const b = pay || mailBank(s, q, took); if (b) { old = b[2]; if (b[3]) old = { ...old, bx: [...(old.bx || []), ...b[3].map(z => z[2].bid)] }; const no = [b[2], ...(b[3] || []).map(z => z[2])]; for (const m of new Set([b[0], ...(b[3] || []).map(z => z[0])])) s.tx[m] = s.tx[m].filter(x => !no.includes(x)); } }
        const k = old?.full ? (old.za ?? old.amt) / old.full : 1, ex = a => !old ? {} : { bid: old.bid, ...(old.bx ? { bx: old.bx } : {}), ...(old.rb ? { rb: old.rb } : {}), ...(old.full ? { full: a, amt: R.r2(a * k), who: old.who, back: R.r2((old.back || 0) * a / old.full) } : {}) };
        for (const c in g) { const amt = R.r2(sum(g[c], l => l.a)), fa = q.fx && (--fn ? R.r2(amt / q.fx.r) : R.r2(fl)); if (fa) fl -= fa; if (amt) (s.tx[q.d.slice(0, 7)] ||= []).push({ id: uid(), d: q.d, amt, cat: c === 'poza' ? '' : c, note: '', shop: q.shop.trim() || 'Sklep', rid, ...(q.x ? { xid: q.x } : {}), ...(q.gm || q.on ? { gm: 1 } : {}), it: g[c].map(l => ({ n: l.n, a: l.a, k: l.k, q: l.q || 1, ...(l.s ? { s: 1 } : {}), ...(l.w ? { w: 1 } : {}) })), ...(q.fx ? { fx: { ...q.fx, a: fa } } : {}), ...ex(amt), u: 1 }); }
        if (old?.zs) zMove(s, gKey(old), rid); if (old?.zs || q.ref) { const h = zParts(s, rid)[0]; if (h && old?.zs) { h.zs = old.zs; zApply(s, rid); } if (h && q.ref && (q.ref.a || q.ref.w)) zPut(s, rid, 'o', q.ref); }
        if (q.gm) s.settings.gm = [...new Set([...(s.settings.gm || []), q.gm])].slice(-500);
        else if (s.settings.rcLearn) for (const l of q.lines) { const n = R.norm(l.r || l.n); if (l.rest || !n) continue; const o = s.rules.find(z => z.n === n), ps = { ...o?.ps, ...(l.r ? { [Insights.fold(l.r)]: l.n } : {}) }; s.rules = s.rules.filter(z => z !== o); s.rules.push({ n, c: l.c === 'poza' ? '' : l.c, k: l.k, ...(l.s || o?.s ? { s: 1 } : {}), ...(Object.keys(ps).length ? { ps } : {}) }); }
      }
      // to samo zamówienie znane już z maila albo wpisane ręcznie: dopisuję numer, żeby późniejszy zwrot trafił do niego
      for (const q of twin) if (q.on) { const g = {}; for (const m in s.tx) for (const x of s.tx[m]) if (!(x.bid && !x.rid) && !x.xid?.startsWith(q.x.split(':')[0] + ':') && dd(x.d, q.d) <= 14 && (x.gm || !x.shop || zNear({ shop: q.shop }, x.shop))) (g[gKey(x)] ||= []).push(x); const k = Object.keys(g).find(k => Math.abs(sum(g[k], gross) - q.total) < .005 && sameBuy(g[k].flatMap(x => x.it || []), q.lines)); if (k) { g[k].forEach(x => { x.xid = q.x; }); if (q.ref && (q.ref.a || q.ref.w)) zPut(s, k, 'o', q.ref); } }
      for (const z of RZ) { if (z.k) { if (z.src === 'o') zPut(s, z.k, 'o', z); else if (z.a) zPut(s, z.k, 'm', { a: z.a }); else zPut(s, z.k, 'w', z.w); } if (z.gm) s.settings.gm = [...new Set([...(s.settings.gm || []), z.gm])].slice(-500); }
      s.rules = s.rules.slice(-4000);
    }, !ready1.length ? (RZ.some(z => z.k) ? 'Zwroty zapisane.' : 'Gotowe.') : ready1.length > 3 ? `Zapisane: ${ready1.length} ${plur(ready1.length, 'paragon', 'paragony', 'paragonów')}, razem ${nf2.format(sum(ready1, q => q.total))} zł.` : `Zapisane: ${ready1.map(q => `${q.shop} ${nf2.format(q.total)} zł`).join(', ')}.`);
    if (FIN && ai && ready1.some(q => q.lines.some(tidyL))) setTimeout(() => A.tidy({}), 400); else if (FIN && ai && prodTodo().length) setTimeout(() => A.sorts({ auto: 1 }), 400);
  },
  wm: d => { ui.pr = null, ui.wm = d.v; ui.wc = ui.wk = null; render(); }, kmn: d => { ui.kmn = +d.v; render(); },
  kmopen: () => { jump('podsumowanie', 'kmonths'); },
  kmgo: d => { ui.pr = null, ui.wm = d.m; ui.wc = d.c; ui.wk = d.g || null; ui.wq = ''; ui.txAll = true; A.go({ v: 'wydatki' }); if (!WIDE.matches) setTimeout(() => document.querySelector('.w2')?.scrollIntoView({ block: 'start' }), 80); },
  wall: () => { ui.wc = ui.wk = null; render(); }, wopen: () => { ui.wo = !ui.wo; render(); },
  wcat: d => { ui.wc = ui.wc === d.v && !ui.wk ? null : d.v; ui.wk = null; ui.wq = ''; render(); if (ui.wc != null && !WIDE.matches) document.querySelector('.w2')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); },
  gdz: d => { ui.gdz = d.v === '1'; if (ui.wk) ui.wc = ui.wk = null; render(); },
  wkind: d => { const on = ui.wk === d.v && ui.wc === d.c; ui.wk = on ? null : d.v; ui.wc = on ? null : d.c; ui.wq = ''; render(); if (ui.wc != null && !WIDE.matches) document.querySelector('.w2')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); },
  txall1: () => { ui.tx.all = !ui.tx.all; render(); },
  misno: () => { ui.zmiss = false; edit(s => { s.settings.misno = iso(); }, 'Pominięte. Powiem dopiero o nowych.'); },
  zmiss: () => { ui.zmiss = !ui.zmiss; render(); },
  tx: d => { const m = d.m && d.m !== today() ? d.m : null; ui.tx = { amt: '', cat: d.c ?? null, note: '', d: m ? lastDay(m) : null }; open({ t: 'tx' }); $('tx-amt')?.focus(); },
  txedit: d => { const x = txs(d.m).find(q => q.id === d.v); if (!x) return; ui.tx = { id: x.id, amt: nfi.format(gross(x)), split: !!x.full, k: gKey(x), my: x.full ? nfi.format(x.za ?? x.amt) : '', who: x.who || '', back: x.back ? nfi.format(x.back) : '', cat: item(x.cat) ? x.cat : '', note: x.note || '', d: x.d, fx: x.fx, om: d.m, oa: x.amt, ocat: x.cat, it: x.it, shop: x.it?.length ? '' : x.shop || '' }; open({ t: 'tx' }); },
  txcat: d => { ui.tx.cat = d.v; render(); },
  txsave: async d => {
    const t = ui.tx; let v = num(t.amt), fx = null;
    if (!(v > 0)) return toast('Wpisz kwotę.'), $('tx-amt').focus();
    if (t.cat == null) return toast('Wybierz, na co poszło.');
    let my = t.split ? num(t.my) : v, back = t.split ? Math.max(0, num(t.back) || 0) : 0;
    if (t.split && (!t.my || my == null || my < 0 || my > v)) return toast('Wpisz swoją część, najwyżej tyle, co cała kwota.'), $('tx-my').focus();
    const day = t.d || iso(), m = day.slice(0, 7), name = catName(t.cat);
    if (!t.id && isCur(t.cur)) { if (t.busy) return; t.busy = true; let r; try { r = await fxRate(t.cur, day); } catch (e) { return toast(e.say); } finally { t.busy = false; } if (ui.tx !== t) return; fx = { c: t.cur, a: v, r, e: 1 }; v = R.r2(v * r); my = R.r2(my * r); back = R.r2(back * r); }
    else if (t.fx) { const { e, ...f } = t.fx; fx = Math.abs(f.a * f.r - v) < .02 ? t.fx : { ...f, r: v / f.a }; }
    if (d.v === 'more') ui.tx = { amt: '', cat: null, note: '', d: t.d, cur: t.cur }; else ui.dlg = null;
    edit(s => {
      const old = t.id && s.tx[t.om].find(x => x.id === t.id), x = { ...old, id: t.id || uid(), d: day, amt: my, cat: t.cat, note: t.note.trim() }; if (old && old.cat !== t.cat) x.u = 1; if (fx) x.fx = fx;
      if (t.split) Object.assign(x, { full: v, who: (t.who || '').trim(), back }); else for (const k of ['full', 'who', 'back']) delete x[k];
      if (old && old.cat !== t.cat) { delete x.chk; const k = shopKey(x); if (k && s.settings.rcLearn) shopRule(s, k, t.cat); }
      if (old && t.om === m) s.tx[m][s.tx[m].indexOf(old)] = x;
      else { if (old) s.tx[t.om] = s.tx[t.om].filter(q => q !== old); (s.tx[m] ||= []).push(x); }
      if (old?.zw || old?.zf || old?.zs) { delete x.za; delete x.zw; delete x.zf; zApply(s, gKey(x)); }
    }, `${name}: ${nfi.format(my)} zł zapisane.`);
    if (d.v === 'more') $('tx-amt').focus();
  },
  txdel: () => { const t = ui.tx; ui.dlg = null; edit(s => dropTx(s, t.om, x => x.id === t.id), 'Usunięte.'); },
  todo: d => {
    const [k, id] = split(d.v), q = todos(d.m).find(z => z.k === d.v); if (!q) return; if (k === 'zt') return A.ztk({ k: id });
    if (k === 'pay' || k === 'sup') {
      if (q.ok) { const man = txs(d.m).some(x => x.cat === id && x.chk !== d.v); edit(s => dropTx(s, d.m, x => x.chk === d.v)); if (man && k === 'pay') toast('Jest też wpis dodany ręcznie. Usuniesz go w Wydatkach.'); return; }
      return edit(s => {
        const x = { id: uid(), d: lastDay(d.m), amt: Math.round(q.amt * 100) / 100, cat: id, note: '', chk: d.v };
        if (k === 'sup') { const u = s.supplements.find(z => z.id === id), e = supEnd(u); x.cat = s.streams.find(z => z.link === 'supl')?.id || ''; x.note = u.name; x.prev = u.bought; x.day = q.day; if (u.end) x.prevE = u.end; if (u.pen) { x.prevL = u.log || []; u.log = []; } u.bought = e > iso() ? e : iso(); delete u.end; }
        if (x.amt || k === 'sup') (s.tx[d.m] ||= []).push(x);
      }, `${q.n}: zapisane w wydatkach.`);
    }
    const t = k === 'task' && S.todo.tasks.find(z => z.id === id), m = t && !+t.every ? t.m : d.m;
    edit(s => { const a = s.todo.done[m] || []; s.todo.done[m] = a.includes(d.v) ? a.filter(z => z !== d.v) : [...a, d.v]; });
  },
  todoopen: d => {
    const [k, id] = split(d.v); if (k === 'zt') return open({ t: 'zter' }); const x = txs(d.m).find(q => k === 'pay' ? q.cat === id : q.chk === d.v);
    if (x) return A.txedit({ v: x.id, m: d.m });
    if (k === 'pay') { A.tx({ m: d.m, c: id }); ui.tx.amt = nfi.format(Math.round(planRow(d.m).v[id] * 100) / 100); return render(); }
    if (k === 'task') return open({ t: 'task', id });
    if (k === 'sup') return A.go({ v: 'suplementy' });
    A.go({ v: k === 'lok' ? 'majatek' : k === 'firm' ? 'firma' : 'emerytura' });
  },
  todoflag: d => edit(s => { const x = s.streams.find(q => q.id === d.v); x.todo = daily({ type: 'out', x }); }),
  supnow: d => edit(s => { const u = s.supplements.find(q => q.id === d.v); u.bought = iso(); delete u.end; if (u.pen) u.log = []; }),
  penset: d => edit(s => { s.supplements.find(q => q.id === d.v)[d.k] = +d.n; }),
  pendose: d => edit(s => { const u = s.supplements.find(q => q.id === d.v); (u.log ||= []).push({ id: uid(), d: iso(), mg: u.mg }); u.bought ||= iso(); }, 'Dawka zapisana.'),
  penadd: () => { const o = ozStr(), L = allTx().filter(x => /aptek/.test(Insights.fold(Bank.shop(x.shop || ''))) && gross(x) >= +ozMin()).sort((a, b) => a.d < b.d ? 1 : -1)[0], a = L ? gross(L) : o ? planRow(M.add(today(), 2)).v[o.id] || planRow(today()).v[o.id] : 0; ui.pn = { pen: 0, mg: '', price: a ? nfi.format(a) : '', d: '' }; open({ t: 'pen' }); },
  pnset: d => { if (d.k === 'pen') ui.pn.pen = +d.v; else ui.pn.mg = nfi.format(+d.v); render(); },
  pengo: () => {
    const q = ui.pn, mg = num(q.mg), o = ozStr(), t = supStr(), min = +ozMin(), W = webOther(); if (!(mg > 0) || !q.pen) return; if (mg > q.pen * 4) return toast('W tym penie nie ma tyle leku.'); ui.dlg = null; ui.pn = null; let n = 0; const id = uid(); ui.sop[id] = 1;
    edit(s => {
      s.supplements.push({ id, firm: '', name: o ? o.name : 'Pen', pack: q.pen * 4, dose: mg / 7, price: num(q.price) || 0, who: s.supplements[0]?.who || 'Moje', off: false, pen: q.pen, mg, int: 7, log: [], ...(q.d ? { bought: q.d } : {}) }); if (!o || !t) return;
      const T = s.streams.find(x => x.id === t.id); for (const m in o.ov || {}) if (T.ov?.[m] != null) T.ov[m] += +o.ov[m] || 0;
      for (const m in s.tx) for (const x of s.tx[m]) { const ap = (!x.cat || x.cat === W) && !x.it?.length && gross(x) >= min && /aptek/.test(Insights.fold(Bank.shop(x.shop || ''))); if (x.cat !== o.id && !ap) continue; x.cat = t.id; x.u = 1; if (x.chk === 'pay:' + o.id) delete x.chk; n++; }
      for (const r of [...s.rules, ...(s.settings.own || [])]) if (r.c === o.id) r.c = t.id; if (!(s.settings.own || []).some(r => ownN(r) === 'apteka' && +r.min > 0)) putOwn(s, 'apteka', t.id, min); s.streams = s.streams.filter(x => x.id !== o.id);
    }, o && t ? `Przeniesione do Suplementów.` : 'Dodane.'); if (n) toast(`Przeniesione do Suplementów, razem z ${n} ${plur(n, 'zakupem', 'zakupami', 'zakupami')}.`, true);
  },
  supcalc: d => edit(s => { delete s.supplements.find(q => q.id === d.v).end; }),
  dep: d => open({ t: 'dep', i: d.v }),
  nountil: d => { ui.dlg = null; edit(s => { const a = s.accounts.find(q => q.id === d.v); delete a.until; delete a.from; delete a.rate; }, 'Usunięte z listy lokat. Konto zostaje.'); },
  tip: d => { const f = ui.fwd; ui.fwd = true; setCell(d.v, M.add(today(), 1), +d.i); ui.fwd = f; toast('Plan poprawiony.', true); },
  csvtx: () => { const q = csvq; save('wydatki-' + stamp() + '.csv', '\ufeff' + [['Data', 'Pozycja', 'Kwota', 'Sklep', 'Notatka', 'Zapłacone razem', 'Znajomi oddadzą', 'Zwrócone', 'Zamrożony zwrot'].map(q).join(';'), ...Object.keys(S.tx).sort().flatMap(m => txs(m)).sort((a, b) => a.d < b.d ? -1 : 1).map(x => [x.d, q(catName(x.cat)), String(x.amt).replace('.', ','), q(x.shop || ''), q(x.note || ''), x.full ? String(x.full).replace('.', ',') : '', ...[owed(x), x.zw, x.zf].map(v => v ? String(v).replace('.', ',') : '')].join(';'))].join('\r\n')); },
  fin: async d => { await FIN?.act(d.v); if (d.v.startsWith('lk-')) render(); },
  aion: async () => { const k = $('ai-key').value.trim(); if (k.length < 20) { ui.aiMsg = 'To nie wygląda na klucz. Skopiuj go w całości.'; return render(); } ui.aiMsg = ''; ui.aiBusy = true; render(); try { await FIN.aiKey(k); toast('Gemini włączone.'); } catch (e) { ui.aiMsg = RCERR[e?.code] || RCERR.ainet; } ui.aiBusy = false; render(); },
  aioff: async () => { await FIN.aiKey(''); toast('Klucz usunięty.'); },
  undo: () => undo(past, next), redo: () => undo(next, past),
  close: () => { ui.dlg = /^(zw|back)$/.test(ui.dlg?.t) ? zHome() || sprHome() : sprHome(); render(); }, go: d => { ui.dlg = null; location.hash = d.v; },
  rcraw: d => { ui.rcr = !!d.v; render(); }, range: d => { ui.range = d.v; render(); }, mode: d => { ui.mode = d.v; render(); }, year: d => { ui.year = +d.v; ui.pm = null; render(); }, pmon: d => { ui.pm = d.v; render(); },
  loan: d => { ui.loan = +d.v; render(); }, open: d => { ui.open = ui.open === d.v ? null : d.v; render(); },
  month: d => open({ t: 'month', m: d.v }), stream: d => open({ t: 'stream', id: d.v }), dlg: d => { if (d.v === 'back') ui.zb = /^(zwr|zrp)$/.test(ui.dlg?.t); const k = d.v === 'contract' && S.contracts.find(q => q.id === d.i); if (k && k.mode === 'mies' && rate0(k) && DEFN.test(k.name)) edit(s => { s.contracts.find(q => q.id === d.i).mode = 'godz'; }); open({ t: d.v, id: d.i, ...(d.m ? { m: d.m } : {}) }); }, // pusta umowa zaczyna od stawki godzinowej
  add: d => { if (d.v === 'loan') ui.fold.kw = 1; edit(s => { NEW[d.v](s, d.g); if (d.v === 'sup') ui.sop[s.supplements.at(-1).id] = 1; }); },
  fold: d => { ui.fold[d.v] = !ui.fold[d.v]; render(); }, supop: d => { ui.sop[d.v] = !ui.sop[d.v]; render(); }, retall: () => { ui.retall = !ui.retall; render(); },
  kontdel: d => {
    const K = S.kont?.[d.v], all = d.v === '*'; if (!K && !all) return; if (K?.o.length && ui.kdel !== d.v) { ui.kdel = d.v; return render(); } ui.kdel = '';
    edit(s => { for (const k of Object.keys(s.kont)) if (all ? !s.kont[k].o.length : k === d.v) delete s.kont[k]; }, all ? 'Puste konta usunięte.' : 'Konto usunięte ze zgodności z bankiem.');
  },
  kontm: d => open({ t: 'kont', m: d.v }), konta: () => { ui.kontA = !ui.kontA; render(); },
  fxtadd: d => { const g = fxTrips().find(z => z.id === d.v); if (!g) return; const cat = kCat('wyjazdy') || webOther(), D1 = {}; for (const o of g.L) (D1[o.d] ||= []).push(o); edit(s => { for (const [day, L] of Object.entries(D1)) (s.tx[day.slice(0, 7)] ||= []).push({ id: uid(), d: day, amt: R.r2(-sum(L, o => o.a)), cat: cat === 'poza' ? '' : cat, shop: 'Płatności w obcej walucie', note: `${L.length} ${plur(L.length, 'płatność', 'płatności', 'płatności')} kartą ZEN`, bid: L[0].id, ...(L.length > 1 ? { bx: L.slice(1).map(o => o.id) } : {}), u: 1 }); }, `Dopisane do: ${catName(cat === 'poza' ? '' : cat)}, ${zl(g.a)}.`); },
  fxtno: d => { const g = fxTrips().find(z => z.id === d.v); if (g) edit(s => { for (const o of g.L) s.rules.push({ n: '#' + o.id, c: '-', e: 1 }); }, 'Pominięte.'); },
  kontok: async d => {
    let o, k; for (const i in S.kont) { const q = S.kont[i].o.find(z => z.id === d.v); if (q) { o = q; k = i; } } if (!o) return; const m = o.d.slice(0, 7), nm = o.n || 'Przelew', cur = S.kont[k]?.cur;
    let amt = Math.abs(o.a), fx = null;
    if (d.k !== 't' && d.k !== 'x' && isCur(cur)) { let r; try { r = await fxRate(cur, o.d); } catch (e) { return toast(e.say); } fx = { c: cur, a: amt, r, e: 1 }; amt = R.r2(amt * r); }
    edit(s => {
      s.rules = s.rules.filter(r => r.n !== '#' + o.id && r.n !== '#' + o.x); if (d.k === 't' || d.k === 'x') s.rules.push({ n: '#' + o.id, c: '-', e: 1 }); else if (d.k === 'r') putMv(s, { id: o.id, d: o.d, nm }, o.a < 0 ? amt : -amt, 'p2p');
      else if (d.k === 'p') (s.inc[m] ||= []).push({ id: uid(), d: o.d, amt, nm, bid: o.id, u: 1 }); else (s.tx[m] ||= []).push({ id: uid(), d: o.d, amt, cat: (c => c === 'poza' ? '' : c)(bkSug(nm, { amt }) || ''), shop: nm, note: '', bid: o.id, ...(fx ? { fx } : {}) });
    }, { w: 'Dodane do wydatków.', r: 'Dodane do Rozliczeń. Tam wskażesz zakup.', p: 'Dodane do przychodów.', t: 'Zapisane jako przelew między kontami.', x: 'Dobrze, nie dodaję drugi raz.' }[d.k]);
  },
  poprgo: async () => {
    const q = ui.popr; if (!q) return; const G = q.L.filter((g, i) => !q.off[i]); ui.popr = null; ui.dlg = null; render(); let ok = false; if (FIN) { toast('Zapisuję kopię…'); try { ok = await Promise.race([kopSave('przed poprawkami').then(() => true), new Promise(r => setTimeout(() => r(false), 6000))]); } catch (e) { } }
    const was = S; edit(s => poprGo(s, G), `Gotowe, poprawki: ${G.length}.${FIN && !ok ? ' Kopia się nie zapisała, więc sprawdź wynik od razu.' : ''}`); if (S === was) toast('Te poprawki już masz, nic się nie zmieniło.');
  },
  orback: d => {
    const g = orph().find(q => q.id === d.v); if (!g) return; const name = (ui.orn?.[g.id] ?? orF[g.id]?.name ?? g.nm).trim() || g.nm; if (orph().length < 2) ui.dlg = null;
    edit(s => orBack(s, g, name), `Kategoria „${name}” wróciła.`);
  },
  orall: () => { const L = orph().filter(g => orF[g.id]); if (orph().length === L.length) ui.dlg = null; edit(s => { for (const g of L) orBack(s, g, (ui.orn?.[g.id] || '').trim()); }, `Przywrócone kategorie: ${L.length}.`); },
  delgo: d => { const to = $('delto').value; ui.dlg = null; edit(s => { catMove(s, d.v, to); s.streams = s.streams.filter(x => x.id !== d.v); }, 'Usunięte, zakupy przeniesione.'); },
  del: d => /^streams\.#[^.]+$/.test(d.p) && allTx().some(t => t.cat === d.p.slice(9)) ? open({ t: 'delst', i: d.p.slice(9), p: d.p }) : edit(s => { const [o, k] = walk(s, d.p), i = Array.isArray(o) ? o.findIndex(x => x.id === k.slice(1)) : -1; if (i < 0) return; const x = o[i], W = x?.kd && webOther(); o.splice(i, 1); if (W && W !== 'poza') { for (const m in s.tx) for (const t of s.tx[m]) if (t.cat === x.id) t.cat = W; for (const r of [...s.rules, ...(s.settings.own || [])]) if (r.c === x.id) r.c = W; } }, 'Usunięte.'),
  up: d => edit(s => { const [o, k] = walk(s, d.p), i = Array.isArray(o) ? o.findIndex(x => x.id === k.slice(1)) : -1; if (i > 0) o.splice(i - 1, 0, ...o.splice(i, 1)); }),
  addstep: d => edit(s => { const [o, k] = walk(s, d.p); if (!o) return; const a = o[k] ||= [], l = a.at(-1); let f = M.add(l?.from && l.from > s.settings.start ? l.from : s.settings.start, 12); a.push({ from: f, amt: l?.amt || 0 }); }),
  delstep: d => edit(s => { const [o, k] = walk(s, d.p); if (!o?.[k]) return; o[k].splice(+d.i, 1); }),
  delov: d => edit(s => { const [o, k] = walk(s, d.p); if (!o?.[k]) return; delete o[k][d.v]; }),
  months: d => edit(s => { const [o, k] = walk(s, d.p + '.months'); if (!o) return; o[k] = d.v ? d.v.split(',').map(Number) : []; }),
  mon: d => edit(s => { const [o, k] = walk(s, d.p + '.months'); if (!o) return; let a = o[k]?.length ? o[k] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]; const m = +d.v; a = a.includes(m) ? a.filter(q => q !== m) : [...a, m].sort((p, q) => p - q); if (a.length) o[k] = a.length === 12 ? [] : a; }),
  unlink: d => edit(s => { const x = s.streams.find(q => q.id === d.v); x.link = ''; x.steps[0].amt = Math.round(Engine.suplMonth(s)); }),
  dup: d => edit(s => { const i = s.streams.findIndex(q => q.id === d.v), x = clone(s.streams[i]); x.id = uid(); x.name += ' (kopia)'; s.streams.splice(i + 1, 0, x); ui.dlg = { t: 'stream', id: x.id }; }),
  delloan: d => edit(s => {
    const L = s.loans.find(l => l.id === d.v);
    for (const x of s.streams) if (x.loan === L.id) { x.loan = ''; x.steps.forEach(q => { if (!q.from || q.from < L.first) q.from = L.first; }); }
    s.loans = s.loans.filter(l => l !== L); ui.loan = 0;
  }, 'Kredyt usunięty.'),
  back: d => { ui.dlg = zHome(); edit(s => { const r = s.receivables.find(q => q.id === d.v), a = s.accounts.find(q => q.id === d.i); a.amt = Math.round((a.amt + r.amt) * 100) / 100; s.receivables = s.receivables.filter(q => q !== r); }, 'Dopisane do konta.'); },
  closeMonth: () => {
    const c = calc(), m = c.start, w = closeEarly(m), nx = payNext(c), add = nx?.v || 0, pl = planEnd(c) ?? c.rows[0].bal; if (w === 2) return toast('Ten miesiąc jeszcze się nie zaczął.'); if (w && !ui.clok) { ui.clok = 1; return render(); } ui.dlg = null; ui.clok = 0; edit(s => { const lim = {}; for (const x of S.streams) if (x.lim) lim[x.lim] = (lim[x.lim] || 0) + (txs(m).some(q => q.cat === x.id) ? spent(m, x.id) : c.rows[0].v[x.id]);
    s.history[m] = { now: R.r2(c.nowEnd + add), all: R.r2(c.all + add), ret: c.ret, plan: pl, lim }; s.settings.base ||= c.base; s.actuals[m] = R.r2(c.nowEnd + add); ui.cpay = null;
    if (add > 0) { const o = nx.old && s.accounts.find(q => q.id === nx.old); if (o) { o.name = nx.name; o.amt = add; delete o.pz; } else s.accounts.push({ id: s.accounts.some(q => q.id === 'wyp-' + m) ? uid() : 'wyp-' + m, name: nx.name, amt: add, now: true }); } // stały identyfikator: miesiąc zamknięty na dwóch urządzeniach da jedno konto
    s.settings.start = M.add(m, 1); if (s.settings.end <= s.settings.start) s.settings.end = M.add(s.settings.start, 12); }, cap(mn(m)) + ' zamknięty.'); },
  sup: d => edit(s => { const x = s.supplements.find(q => q.id === d.v); x.off = !x.off; }),
  skin: d => edit(s => { s.settings.skin = d.v; s.settings.accent = ''; }),
  tile: d => edit(s => { const t = tiles(); s.settings.tiles = t.includes(d.v) ? t.filter(k => k !== d.v) : [...t, d.v]; }),
  tileup: d => edit(s => { const t = [...tiles()], i = t.indexOf(d.v); if (i > 0) t.splice(i - 1, 0, ...t.splice(i, 1)); s.settings.tiles = t; }),
  simreset: () => { ui.sim = {}; render(); }, simload: d => { ui.sim = clone(S.scenarios.find(z => z.id === d.v).sim); render(); },
  simsave: () => { const name = ui.simName.trim() || 'Wariant ' + (S.scenarios.length + 1); ui.simName = ''; edit(s => s.scenarios.push({ id: uid(), name, sim: clone(ui.sim) })); toast('Wariant zapisany.'); },
  kopn: () => { ui.kopn = !ui.kopn; render(); }, kopre: () => { KP.err = ''; KP.list = null; render(); },
  kop: async d => {
    if (KP.id === d.v) { KP.id = null; return render(); } KP.id = d.v; KP.S = null; render();
    try { const t = await FIN.copies.get(d.v); if (KP.id !== d.v) return; const j = JSON.parse(t); if (!j?.settings?.start || !idsOk(j)) throw 0; KP.S = normal(j); } catch (e) { if (KP.id === d.v) { KP.id = null; toast(FIN.off() ? 'Do otwarcia kopii potrzebny jest internet.' : 'Nie udało się otworzyć tej kopii.'); } }
    render();
  },
  kopback: async () => {
    const o = KP.S, id = KP.id; if (!o || KP.busy) return; KP.busy = true;
    try { await Promise.race([kopSave('przed powrotem do kopii'), new Promise((_, no) => setTimeout(no, 15000))]); } catch (e) { KP.busy = false; return toast('Najpierw muszę zapisać obecny stan, a to się nie udało. Nic nie zmieniłem.'); }
    KP.busy = false; KP.id = null; KP.S = null; edit(s => Object.assign(s, clone(o)), `Przywrócony stan z ${dg(kopDay(id))}.`); render();
  },
  kopfile: () => { if (KP.S) save('finanse-kopia-' + KP.id + '.json', JSON.stringify(KP.S, null, 1)); },
  json: () => save('finanse-kopia-' + stamp() + '.json', JSON.stringify(S, null, 1)),
  csv: () => {
    const c = calc(), q = csvq, f = v => String(Math.round(v * 100) / 100).replace('.', ',');
    const I = c.items; save('plan-' + stamp() + '.csv', '\ufeff' + [['Miesiąc', ...I.map(i => i.name), 'Zostaje', 'Saldo', 'Faktyczne saldo'].map(q).join(';'), ...c.rows.map(r => [r.m + '-01', ...I.map(i => f(i.type === 'in' ? r.v[i.id] : -r.v[i.id] || 0)), f(r.net), f(r.bal), r.act == null ? '' : f(r.act)].join(';'))].join('\r\n'));
  },
  fresh: () => {
    const t = today(); empty = false;
    edit(s => { Object.assign(s.settings, { start: t, end: M.add(t, 120) }); s.groups = [['Przychód', 'in'], ['Życie', 'out'], ['Mieszkanie', 'out'], ['Emerytura', 'ret']].map(([name, type]) => ({ id: uid(), name, type })); s.accounts.push({ id: uid(), name: 'Konto', amt: 0, now: true }); });
  }
};
const stamp = () => { const d = new Date(); return `${today()}-${String(d.getDate()).padStart(2, '0')}`; };
async function save(filename, data) { try { await dl.save({ filename, data }); } catch (e) { toast('Plik nie został zapisany.'); } }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) { if (e.target === $('dlg')) A.close(); return; }
  if (e.target.closest('input,select') && b.nodeName === 'TR' || b.nodeName === 'INPUT') return;
  A[b.dataset.a]?.(b.dataset);
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'file') return load(t);
  if (t.tagName === 'SELECT' && t.value.startsWith('new:')) { const n = t.value.slice(4), id = mkBud(n); if (![...t.options].some(o => o.value === id)) t.add(new Option(n, id)); t.value = id; }
  if (d.a === 'who') { const n = t.value.trim(); if (!n) t.value = d.v; else edit(s => s.supplements.forEach(x => { if (x.who === d.v) x.who = n; })); return; }
  if (d.a) return A[d.a](d);
  if (d.jmon) { const v = num(t.value); if (v == null) { toast('Nie rozumiem tej kwoty.'); return render(); } return edit(s => jarMonSet(s, d.jmon, v)); }
  if (d.jm === 'o') { ui.jm.o = t.value; return; }
  if (d.rc) {
    const all = [...t.files]; t.value = ''; return take(all);
  }
  if (d.rq) { const q = ui.rc.find(z => z.id === d.rq); if (d.i != null) { q.lines[+d.i].c = t.value; t.dataset.v = t.value; } else if (t.value) { q[d.k] = t.value; t._done = true; } return render(); }
  if (d.prt != null) { const p = prodAll().IT.find(q => q.k === d.prt), v = t.value.trim().toLowerCase().slice(0, 30); t._done = true; if (p && v) edit(s => { for (const k of p.names) { s.same[k] ||= '=' + p.k; s.prod[k] = { ...s.prod[k], t: v, h: 1 }; } }, 'Rodzaj zapisany.'); return; }
  if (d.prj != null) { const p = prodAll().IT.find(q => q.k === d.prj); if (p && t.value) edit(s => { for (const k of p.names) s.same[k] = '=' + t.value; const o = prodAll().IT.find(q => q.k === t.value); o?.names.forEach(k => s.same[k] = '=' + t.value); }, 'Połączone.'); return; }
  if (d.prp) { t._done = true; return A.prpick({ v: d.prp }); }
  if (d.pzw) { ui.pz.who = t.value; return; }
  if (d.big) { ui.big[d.big] = t.value; if (d.big !== 'n' && d.big !== 'bn') t._done = true; return render(); }
  if (d.zwp) { t._done = true; return A.zwpick({ v: d.zwp }); }
  if (d.rz) { t._done = true; const z = ui.rz.find(q => q.id === d.rz); if (z) z.k = t.value; return render(); }
  if (d.mail) { t._done = true; return A.mailon({ v: d.mail }); }
  if (d.gwf) { const f = t.files[0]; t.value = ''; return gwPhoto(f); }
  if (d.gwit) { const g = S.gwar.find(q => q.id === d.gwit), l = t.value !== '' && receipts().find(q => q.k === g.k)?.it[+t.value]; t._done = true; if (l) edit(s => { const x = s.gwar.find(q => q.id === d.gwit); x.n = l.n; x.amt = l.a; }); return; }
  if (d.aif) { const f = t.files[0]; t.value = ''; return aiTake(d.aif, f); }
  if (d.kr) { t._done = true; return render(); }
  if (d.qa != null) { const x = ui.qa[+d.qa]; if (d.k === 'amt') { const v = num(t.value); if (v > 0) { x.amt = R.r2(v); if (x.my >= x.amt) { delete x.my; delete x.who; } } t._done = true; } else if (t.value) x[d.k] = t.value; return render(); }
  if (d.hw) { const v = num(t.value); t._done = true; if (t.value.trim() && !(v >= 0 && v <= 744)) { toast('Wpisz liczbę godzin.'); return render(); } return edit(s => { const k = s.contracts.find(q => q.id === d.hw); k.hw ||= {}; if (!t.value.trim()) delete k.hw[d.m]; else k.hw[d.m] = { h: v, d: lastOf(d.m) }; }); }
  if (d.prate) return edit(s => { s.firm.prate[d.prate] = +t.value; }, 'Stawka zapisana.');
  if (d.flink) return edit(s => { for (const x of s.streams) { if (x.link === 'b2b') x.link = ''; if (x.id === t.value) x.link = 'b2b'; } }, t.value ? 'Plan korzysta teraz z umów.' : 'Wróciły kwoty wpisane ręcznie.');
  if (d.simcut) { ui.sim.cut = t.value; if (t.value && !ui.sim.cutM) ui.sim.cutM = M.add(today(), 3); return render(); }
  if (d.tx === 'split') { ui.tx.split = t.checked; return render(); }
  if (d.eat) { ui.eat[d.eat] = t.value; return; }
  if (d.orn) { (ui.orn ||= {})[d.orn] = t.value; return; }
  if (d.bs) { (ui.bs ||= {})[d.bs] = t.value; return render(); }
  if (d.bkf) { const fs = [...t.files].slice(0, 12); t.value = ''; if (fs.length) bkRead(fs); return; }
  if (d.pn) { ui.pn[d.pn] = t.value; t._done = true; return render(); }
  if (d.zd) { if (d.zd === 'o') ui.zd1.o = t.checked; else { ui.zd1[d.zd] = t.value; t._done = true; } return render(); }
  if (d.nn) { (ui.nn[d.nn] ||= {})[d.k] = t.value; return render(); }
  if (d.sh) { ui.sh[d.sh] = t.value; return render(); }
  if (d.sk) { ui.sk.c[d.sk] = t.value; ui.sk.ai.delete(d.sk); return render(); }
  if (d.ppl) return edit(s => { s.settings.ppl[+d.ppl].r = t.value; });
  if (d.bka) { for (const o of ui.bk.ops) if (mvKey(o) === d.bka && o.kind === 'ask' && !o.st) { o.c = t.value; o.hand = 1; } return render(); }
  if (d.bkg) { for (const o of ui.bk.ops) if (o.key === d.bkg && o.kind === 'out') { o.c = t.value; o.hand = 1; } return render(); }
  if (d.bko) { const o = ui.bk.ops.find(q => q.id === d.bko); if (d.k === 'my') { const v = num(t.value); if (v == null || v < 0 || v >= o.amt) delete o.my; else o.my = R.r2(v); t._done = true; } else { o[d.k] = t.value; if (d.k === 'c') o.hand = 1; } return render(); }
  if (d.zwt) { ui.zw.t = t.value; return render(); }
  if (d.zwa) { ui.zw.a = t.value; return render(); }
  if (d.tx) { ui.tx[d.tx] = t.value || (d.tx === 'd' ? null : ''); if (d.tx !== 'note') t._done = true; return render(); }
  if (d.d) return edit(s => { const [o, k] = walk(s, d.d); if (!o) return; if (t.value) o[k] = t.value; else delete o[k]; if (k === 'bought') delete o.end; });
  if (d.popr != null) { ui.popr.off[d.popr] = !t.checked; return render(); }
  if (d.orm) { if (t.value) { const to = t.value; if (orph().length < 2) ui.dlg = null; edit(s => catMove(s, d.orm, to), 'Przeniesione.'); } return; }
  if (d.lok) { if (t.value) open({ t: 'dep', i: t.value }); return; }
  if (d.live && ui[d.ui] === t.value) return; // pokazane już przy pisaniu
  if (d.ui) { ui[d.ui] = t.type === 'checkbox' ? t.checked : d.ui === 'year' ? +t.value : t.value; return render(); }
  const box = t.closest('.mf');
  if (box) {
    const [a, b] = box.querySelectorAll('select'), p = box.dataset.m;
    // rok wybrany bez miesiąca (lub odwrotnie) dopełniamy, „bez końca” czyści oba
    if (t.value === '') { a.value = b.value = ''; } else { if (!a.value) a.value = 1; if (!b.value) b.value = M.year(S.settings.start); }
    const v = a.value ? `${b.value}-${String(a.value).padStart(2, '0')}` : '';
    a.dataset.v = a.value; b.dataset.v = b.value;
    if (p.startsWith('kw:')) { if (!v) return render(); return edit(s => moveBuy(s.loans.find(q => q.id === p.slice(3)), v)); }
    if (p.startsWith('sim:')) { ui.sim[p.slice(4)] = v; return render(); }
    return edit(s => { const [o, k] = walk(s, p); if (!o) return; o[k] = v; if (k === 'from') { const [par, arr] = walk(s, p.split('.').slice(0, -2).join('.')); if (par?.[arr]) par[arr].sort((x, y) => (x.from || '') < (y.from || '') ? -1 : 1); } });
  }
  if (d.sim) { if (t.type !== 'range') { const v = num(t.value); t._done = true; ui.sim[d.sim] = v || 0; render(); } return; }
  if (!d.b && !d.c) return;
  t._done = true;
  let v = t.value;
  if (d.t === 'bool') v = t.checked;
  else if (d.t !== 'text') { v = num(v); if (Number.isNaN(v)) { toast('Wpisz liczbę, np. 1600 albo 72000+500.'); return render(); } }
  if (d.c) return setCell(d.c, d.mm, v);
  if (/\.(term|pack|dose|mg|int|price|amount|tileYear)$/.test(d.b) && v < 0) v = 0;
  if (/\.term$/.test(d.b)) v = Math.min(600, Math.max(1, Math.round(v || 1)));
  if (/\.(round|every|lag|vat|ry|per|cmpYrs)$/.test(d.b)) v = +v;
  if (d.b === 'settings.accent' && parseInt(v.slice(1, 3), 16) * .3 + parseInt(v.slice(3, 5), 16) * .59 + parseInt(v.slice(5), 16) * .11 < 130 !== LIGHT.includes(skinOf())) { toast(LIGHT.includes(skinOf()) ? 'Za jasny na tym tle. Wybierz ciemniejszy.' : 'Za ciemny na tym tle. Wybierz jaśniejszy.'); return render(); }
  if (/\.day$/.test(d.b)) v = Math.min(31, Math.max(0, Math.round(v || 0)));
  edit(s => { const [o, k] = walk(s, d.b); if (!o) return; if (v == null && d.t === 'opt') delete o[k]; else o[k] = v ?? 0; if (/^accounts\.#[^.]+\.amt$/.test(d.b)) s.settings.accD = iso(); });
});
document.addEventListener('input', e => {
  const t = e.target; if (t.dataset.jm) ui.jm[t.dataset.jm] = t.value; if (t.dataset.keep) (ui.keep ||= {})[t.dataset.keep] = t.value;
  if (t.dataset.sim && t.type === 'range') { ui.sim[t.dataset.sim] = +t.value; render(); }
  if (t.dataset.tx && t.dataset.tx !== 'd') ui.tx[t.dataset.tx] = t.value;
  if (t.dataset.zwa && ui.zw) { ui.zw.a = t.value; return render(); }
  if (t.dataset.sh && t.tagName === 'INPUT') { ui.sh[t.dataset.sh] = t.value; return render(); }
  if (t.dataset.zd && t.type !== 'checkbox') { ui.zd1[t.dataset.zd] = t.value; return render(); }
  if (t.dataset.spa) { ui.sp[t.dataset.spa] = t.value; return render(); }
  if (t.dataset.live) { ui[t.dataset.ui] = t.value; return render(); }
  if (t.dataset.ui === 'simName') ui.simName = t.value;
});
document.addEventListener('focusin', e => { if (e.target.matches('input.n')) e.target.select(); });
addEventListener('fin-unlock', () => render());
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && e.target.dataset?.go) { e.preventDefault(); return A[e.target.dataset.go]({}); }
  if (e.key === 'Enter' && e.target.dataset?.tx) { e.preventDefault(); return A.txsave({}); }
  if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) e.target.blur();
  const typing = e.target.matches?.('input:not([type=checkbox],[type=range])');
  // skróty na komputerze: „/” to szukanie, strzałki zmieniają miesiąc
  if (!typing && !ui.dlg && !e.ctrlKey && !e.metaKey && !e.altKey && navOf(view()) === 'wydatki' && !e.target.closest?.('select,textarea,svg,.chart,[role=group]')) {
    if (e.key === '/') { const f = document.querySelector('main input[type=search]'); if (f) { e.preventDefault(); f.focus(); f.select(); } return; }
    const b = { ArrowLeft: 0, ArrowRight: 1 }[e.key], nv = b != null && document.querySelectorAll('.mnav button')[b]; if (nv && !nv.disabled) { e.preventDefault(); return nv.click(); }
  }
  if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? A.redo() : A.undo(); }
});
$('dlg').addEventListener('close', () => { if ($('dlg').open) return; document.body.append(TOAST); if (ui.dlg) { ui.dlg = null; render(); } });
function take(files) {
  const all = files.slice(0, 20), cs = all.filter(f => /\.(csv|zip|sta|mt940)$/i.test(f.name)), fs = all.filter(f => !cs.includes(f)); if (cs.length) bkRead(cs); if (!fs.length) return;
  for (const f of fs) { const id = uid(); RF[id] = f; ui.rc.push({ id, name: f.name || 'Zdjęcie', st: 'wait' }); }
  open({ t: 'rc' }); rcRead();
}
const lastOf = m => `${m}-${D2(dim(m))}`;
async function hrRead(src) {
  if (ui.reading || !(src.text || src.images)) return; const m = ui.dlg?.m; ui.reading = 'hrs'; render();
  try { const L = Ai.worked(await aiDo(Ai.hours(src.text || '', m), src.images ? { images: src.images } : { modelTier: 'quick' }), m); if (L.length) ui.hrs = L; else toast(`Nie widzę godzin z miesiąca ${mn(m)}.`); } catch (e) { toast(aiErr(e)); }
  ui.reading = null; render();
}
// pliki czytane przez AI: umowa, rozpiska godzin, etykieta suplementu
async function aiTake(k, f) {
  if (!f || ui.reading) return;
  if (k !== 'hrs') { ui.reading = k; render(); }
  try {
    const src = await aiFile(f); if (k === 'hrs') return hrRead(src);
    const o = src.images ? { images: src.images } : { deep: true };
    if (k === 'umowa') {
      const u = Ai.signed(await aiDo(Ai.contract(src.text || ''), o)); if (!u) throw {}; const id = uid(), { rate, ...x } = u, ry = bookNow().rate[u.name] || 12; ui.reading = null;
      edit(s => s.contracts.push({ id, ...x, steps: [{ from: '', amt: rate }], from: x.from || today(), ry, ex: false }), 'Umowa odczytana. Sprawdź, czy wszystko się zgadza.'); return open({ t: 'contract', id });
    }
    const x = Ai.pill(await aiDo(Ai.label, o)); if (!x) throw {}; ui.reading = null; const g = S.supplements[0]?.who || 'Moje';
    edit(s => s.supplements.push({ id: uid(), who: g, off: false, ...x, pack: x.pack || 30, dose: x.dose || 1 }), `Dodane: ${x.name}.${x.price ? '' : ' Wpisz jeszcze cenę.'}`);
  } catch (e) { ui.reading = null; render(); toast(aiErr(e)); }
}
// paragony od rozszerzenia przeglądarki; nic nie zapisuje się bez kliknięcia „Zapisz”
// Paczka z rozszerzenia czeka na urządzeniu, dopóki nie trafi do okna z paragonami: rozpoznawanie potrafi potrwać kilka minut
const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* pełna albo wyłączona pamięć */ } };
let recBusy = Promise.resolve();
function takeRec(list, key = uid()) {
  if (!(LS('fin-rec') || []).some(q => q.key === key)) LS('fin-rec', [...(LS('fin-rec') || []), { key, recs: list }]);
  return recBusy = recBusy.then(() => recIn(list)).catch(() => { ui.recv = null; render(); toast('Nie udało się wczytać paragonów. Odśwież stronę, spróbuję jeszcze raz.'); return 1; }).then(bad => { if (!bad) { const L = (LS('fin-rec') || []).filter(q => q.key !== key); LS('fin-rec', L.length ? L : null); } });
}
// produkty na wagę zapisane kiedyś bez nazwy: ten sam paragon pobrany ponownie potrafi ją uzupełnić
function rcNames(back) {
  let k = 0; const s = clone(S);
  // paragon zapisany samą sumą, bo sklep nie oddał wtedy listy: teraz dostaje produkty; różnica to kupon
  for (const m in s.tx) for (const x of s.tx[m]) { const L = back[x.xid]; if (!L || x.it?.length !== 1 || x.it[0].n !== 'Zakupy' || L.length === 1 && L[0].n === 'Zakupy') continue; const v = R.r2(sum(L, l => l.a) - x.it[0].a); if (v < -.004 || v > x.it[0].a) continue; x.it = [...L.map(l => ({ n: l.n, a: l.a, q: l.q || 1, k: Slownik.kind(l.n) || l.k || 'inne' })), ...(v > .004 ? [{ n: 'Kupon albo bon', a: -v, q: 1, k: 'inne' }] : [])]; delete x.u; k++; }
  for (const m in s.tx) for (const x of s.tx[m]) for (const l of back[x.xid] && x.it || []) if (Slownik.nameless(l.n)) { const c = back[x.xid].filter(z => Math.abs(z.a - l.a) < .005 && !Slownik.nameless(z.n)); if (c.length === 1) { l.n = c[0].n; l.q = c[0].q; k++; } }
  if (k) put(s); return k;
}
const zRef = r => ({ a: Math.max(0, R.r2(+r?.a || 0)), w: Math.max(0, R.r2(+r?.w || 0)), ...(r?.q ? { q: 1 } : {}) });
const zGroup = k => { const P = zParts(S, k); if (!P.length) return null; return { k, shop: txName(P[0]), d: P[0].d, sum: R.r2(sum(P, gross)), zw: R.r2(sum(P, x => x.zw || 0)), zf: R.r2(sum(P, x => x.zf || 0)), z: P.find(x => x.zs)?.zs, it: P.flatMap(x => x.it || []) }; };
// zwrot do zamówienia, które już jest zapisane
function zNew(q, ref, cur) {
  const x = allTx().find(x => x.xid === q.x); if (!x) return; if (isCur(cur)) { if (x.fx?.c !== cur) return; ref = { ...ref, a: (+ref.a || 0) * x.fx.r, w: (+ref.w || 0) * x.fx.r }; } const r = zRef(ref), g = zGroup(gKey(x)), z = g.z || {}; if (r.w) r.w = Math.min(r.w, Math.max(0, R.r2(g.sum - Math.max(r.a, zEff(z))))); if (ui.rz.some(y => y.k === g.k)) return;
  if (r.a ? r.a <= zEff(z) + .005 && Math.abs((z.w || 0) - r.w) < .005 : r.w ? Math.abs((z.w || 0) - r.w) < .005 || zEff(z) >= r.w - .005 : !r.q || zEff(z) || z.w) return;
  ui.rz.push({ id: uid(), src: 'o', k: g.k, shop: g.shop, d: g.d, ...r });
}
async function recIn(list) {
  for (let i = 0; FIN && !ai && i < 8; i++) await new Promise(r => setTimeout(r, 200)); // klucz Gemini bywa wczytany chwilę po danych
  const n0 = ui.rc.length, z0 = ui.rz.length, L = [], log = {}, back = {}, late = addD(iso(), -60), zl0 = r => { if (r.online && r.ref?.w && r.date < late) r.ref = { ...r.ref, a: R.r2((+r.ref.a || 0) + +r.ref.w), w: 0 }; }; let old = 0, bad = 0, nofx = 0; const lg = (r, i) => { const g = log[String(r?.shop || 'Sklep').slice(0, 40)] ||= [0, 0, 0, 0, '', '']; g[0]++; if (i) g[i]++; const d = String(r?.date || ''); if (/^\d{4}-\d\d-\d\d$/.test(d)) { if (!g[4] || d < g[4]) g[4] = d; if (d > g[5]) g[5] = d; } };
  for (const r of list) { if (Array.isArray(r?.lines)) r.lines = r.lines.map(Slownik.line); const d = R.clean(r, iso()); if (!d) { bad++; lg(r, 3); continue; } const q = { shop: d.shop || 'Sklep', d: d.date || iso(), total: d.total, x: String(r.id || '').slice(0, 80) }; if (r.online && inTx(q) && r.ref) zNew(q, r.ref, r.cur); else zl0(r); if (r.online && !inTx(q) && (r.old || r.cancel)) { old++; lg(r, 2); continue; } if (inTx(q) || ui.rc.some(z => z.st === 'ok' && rcSame({ rid: rcKey(z), xid: z.x }, q))) { old++; lg(r, 2); if (q.x) back[q.x] = d.lines; } else L.push([r, q.x, d]); }
  const named = rcNames(back);
  const un = L.flatMap(q => q[2].lines.map(l => l.n).filter(n => !q[0].online || !webOf(n) && !EXTRA.test(n))).filter(n => n !== 'Zakupy' && n !== 'Kaucja' && !rcFood(n) && !Slownik.nameless(n) && !rcKnown(n));
  const small = new Set(un).size <= 100; // jedno pytanie do AI; większa paczka idzie od razu, a rozpoznawanie rusza po zapisie
  if (ai && un.length && small) { ui.recv = { n: L.length, p: 0 }; render(); open({ t: 'rc' }); }
  const got = !small ? { $err: null } : await aiSort(un, p => { if (ui.recv) { ui.recv.p = p; render(); } }); ui.recv = null;
  for (const [r, x] of L) {
    try { const q = { id: uid(), name: String(r.shop || 'Paragon'), x, ...await rcOne({ rec: r, got }), st: 'ok', ...(r.online ? { on: 1, ...(r.ref ? { ref: zRef(r.ref) } : {}) } : {}) }; if (q.ref && q.fx) for (const k of ['a', 'w']) q.ref[k] = R.r2(Math.min(q.total, q.ref[k] * q.fx.r)); if (inTx(q)) { old++; lg(r, 2); } else { ui.rc.push(q); lg(r, 1); } } catch (e) { if (e?.code === 'fx') nofx++; else bad++; lg(r, 3); }
  }
  LS('fin-rc-log', { at: iso(), by: log });
  { const D = rcDups(); if (D.size) { old += D.size; ui.rc = ui.rc.filter(q => !D.has(q)); } } ui.rcAll = false;
  const n = ui.rc.length - n0, nz = ui.rz.length - z0, t = [n ? `Nowe paragony: ${n}.` : nz ? '' : 'Nie ma nowych paragonów.', nz ? `Zwroty: ${nz}.` : '', old ? `Pominięte, bo już są: ${old}.` : '', named ? `Uzupełnione produkty na starszych paragonach: ${named}.` : '', bad ? `Nieodczytane: ${bad}.` : '', nofx ? `Bez kursu waluty: ${nofx}. Pobierz je jeszcze raz, gdy będzie internet.` : '', got.$err ? RCERR[got.$err.code] || 'AI nie odpowiedziało, kategorie są domyślne.' : ''].filter(Boolean).join(' ');
  if (n || nz) open({ t: 'rc' }); else render(); toast(t);
}
// ---------- operacje pobrane z banku ----------
// Czekają na tym urządzeniu, dopóki ich nie sprawdzisz i nie zapiszesz. bq = { list: [{ acc, bank, biz, from, to, tx }], need: [{ n, d }] }
const BQ = () => ui.bq ??= LS('fin-bank') || { list: [], need: [] }, bqSet = q => { ui.bq = q; LS('fin-bank', q.list.length || q.need.length ? q : null); };
let bqC = {}; function bqN() {
  const q = BQ(); if (bqC.q === q && bqC.tx === S.tx && bqC.r === S.rules && bqC.t === S.todo && bqC.k === S.kont && bqC.i === S.inc && bqC.f === S.firm) return bqC.n; const wait = new Set(late().map(o => o.id)), seen = new Set(S.rules.filter(r => r.n[0] === '#').map(r => r.n.slice(1)));
  for (const a of q.list) try { for (const i of lostIn(Bank.api(a).ops)) seen.delete(i); } catch (e) { /* nieznany układ */ }
  for (const x of allTx()) { if (x.bid) seen.add(x.bid); for (const i of [...(x.rb || []), ...(x.bx || []), ...(x.zs?.b || []).map(z => z[0])]) seen.add(i); }
  for (const m in S.inc) for (const x of S.inc[m]) if (x.bid) seen.add(x.bid);
  (S.firm?.ops || []).forEach(x => seen.add(x.id)); (S.todo.mv || []).forEach(x => seen.add(x.id));
  kontAl(seen); bqC = { q, tx: S.tx, r: S.rules, t: S.todo, k: S.kont, i: S.inc, f: S.firm, l: late().filter(o => !seen.has(o.id)).length, n: q.list.reduce((n, a) => n + a.tx.filter(t => !t.own && !t.kn && !seen.has(t.id) && !wait.has(t.id)).length, 0) }; return bqC.n;
}
const bqDone = keep => { const q = BQ(); bqSet({ ...q, list: q.list.map(a => ({ ...a, tx: a.tx.filter(t => keep.has(t.id)) })).filter(a => a.tx.length) }); };
function takeBank(m) {
  // dni, które znam już z wczytanych plików; na skraju zostawiam 3 dni, bo karta księguje się później
  const known = (a, t) => { const n = Bank.apiName(a); return (S.settings.bapi?.[n] || S.banks[n] || []).some(p => t.d >= p[0] && t.d <= addD(p[1], -3)); };
  const q = BQ(), by = Object.fromEntries(q.list.map(a => [a.acc, a])); for (const a of m.list || []) { const o = by[a.acc]; if (!a?.acc || !Array.isArray(a.tx)) continue; for (const t of a.tx) if ((t.out || t.own) && known(a, t)) t.kn = 1; a.kn = a.tx.filter(t => t.kn).length; by[a.acc] = o ? { ...a, from: o.from < a.from ? o.from : a.from, tx: [...new Map([...o.tx, ...a.tx].map(t => [t.id, t])).values()] } : a; }
  bqSet({ list: Object.values(by), need: Array.isArray(m.need) ? m.need : [] }); const L = BQ().list; if (!L.length) return render();
  if (bqN() === 0 && !ui.dlg || m.go && !ui.dlg) return bkRead([], L); render();
}
// wygasła zgoda zatrzymuje pobieranie, więc widać ją też od razu na Starcie
const bqWarn = () => { const L = BQ().need; return (L.length ? `<div class="note warn"><span><b>${esc([...new Set(L.map(q => q.n))].join(', '))}: ${L.some(q => !q.d) ? 'zgoda na pobieranie wygasła' : `zgoda na pobieranie kończy się ${dg(L[0].d)}`}.</b></span>${document.documentElement.dataset.finExt ? act('bqext', 'Odnów') : '<small>Odnowisz ją w rozszerzeniu na komputerze.</small>'}</div>` : ''); };
// ---------- płatności kartą w obcej walucie ----------
// ZEN w wyciągu ze złotówkami zapisuje je jako wymianę walut, bez nazwy sklepu. Zamówienia z paragonem w euro odpadają, reszta to zwykle wyjazd.
let fxC = {}; const fxTrips = () => {
  if (fxC.k === S.kont && fxC.t === S.tx && fxC.r === S.rules && fxC.s === S.settings) return fxC.v; const from = S.settings.fxd, W = new Set(allTx().flatMap(x => [x.bid, ...(x.bx || [])])), no = new Set(S.rules.filter(q => q.n[0] === '#').map(q => q.n.slice(1)));
  let L = !from ? [] : Object.values(S.kont || {}).flatMap(K => K.o).filter(o => o.a < 0 && /^Wymiana walut/.test(o.n || '') && o.d > from && !W.has(o.id) && !no.has(o.id));
  if (L.length) { const G = {}; for (const x of allTx()) if (x.fx) { const g = G[gKey(x)] ||= { d: x.d, a: 0 }; g.a = R.r2(g.a + gross(x)); } const P = nearPairs(L, Object.values(G), (o, g) => Math.abs(-o.a / g.a - 1) <= .04 && opGap(o, g) <= 5 ? opGap(o, g) : null); L = L.filter(o => !P.has(o)); }
  const v = []; for (const o of L.sort((a, b) => a.d < b.d ? -1 : 1)) { const g = v.at(-1); if (g && opGap(g.L.at(-1), o) <= 3) g.L.push(o); else v.push({ L: [o] }); }
  for (const g of v) Object.assign(g, { id: g.L[0].id, a: R.r2(-sum(g.L, o => o.a)), d: g.L[0].d, e: g.L.at(-1).d }); return (fxC = { k: S.kont, t: S.tx, r: S.rules, s: S.settings, v: v.filter(g => g.a >= 20 && dd(g.e, iso()) > 2) }).v;
};
const fxLine = () => fxTrips().map(g => `<div class="note"><span><b>W obcej walucie: ${zl(g.a)}</b><small>${g.L.length} ${plur(g.L.length, 'płatność', 'płatności', 'płatności')}, ${g.d === g.e ? dg(g.d) : g.d.slice(0, 7) === g.e.slice(0, 7) ? `${+g.d.slice(8)}–${dg(g.e)}` : `${dg(g.d)} – ${dg(g.e)}`}. Nie ma ich w wydatkach, bo ZEN nie podał sklepów.</small></span><span class="row">${act('fxtadd', 'To wydatki', { 'data-v': g.id }, 'pri')}${act('fxtno', 'Pomiń', { 'data-v': g.id }, 'gh')}</span></div>`).join('');
const fxStart = () => { if (S?.settings?.start && !ui.dlg && !S.settings.fxd) quiet(s => { s.settings.fxd ||= iso(); }); };
const bqNote = () => { const n = bqN(), l = bqC.l; return skNote() + kontLine() + fxLine() + (l ? `<div class="note"><span><b>${l} ${plur(l, 'operacja odłożona', 'operacje odłożone', 'operacji odłożonych')} na później.</b></span>${act('bklate', 'Sprawdź')}</div>` : '') + (n ? `<div class="note"><span><b>${n} ${plur(n, 'operacja', 'operacje', 'operacji')} z banku ${plur(n, 'czeka', 'czekają', 'czeka')} na sprawdzenie.</b></span>${act('bqgo', 'Sprawdź', {}, 'pri')}</div>` : '') + bqWarn(); };
if (FIN) { const seen = new Set(); addEventListener('message', e => {
  if (e.source === window && e.origin === location.origin && e.data?.t === 'fin-bank' && Array.isArray(e.data.list) && ready && !empty) { postMessage({ t: 'fin-bank-ok', key: e.data.key }, location.origin); if (!seen.has(e.data.key)) { seen.add(e.data.key); takeBank(e.data); } return; }
  if (e.source !== window || e.origin !== location.origin || e.data?.t !== 'fin-rec' || !Array.isArray(e.data.recs) || !ready || empty) return;
  postMessage({ t: 'fin-rec-ok', key: e.data.key }, location.origin); if (!seen.has(e.data.key)) { seen.add(e.data.key); takeRec(e.data.recs, e.data.key); }
}); }
// ---------- kopie dzienne ----------
// Raz dziennie, przy pierwszym otwarciu, zapisuję stan sprzed dzisiejszych zmian. Dodatkowa kopia powstaje przed wczytaniem pliku i przed powrotem do starszej.
const KOPN = 30, KOPX = 5, KP = { list: null, err: '', id: null, S: null, busy: false };
const kopDay = id => id.slice(0, 10), kopX = id => id.length > 10;
async function kopSave(why, T = JSON.stringify(S), n = allTx().length) {
  const L = await FIN.copies.list(), now = new Date(), id = why ? `${iso()}-${D2(now.getHours())}${D2(now.getMinutes())}${D2(now.getSeconds())}` : iso(); if (!why && L[id]) { KP.list = L; return; }
  const m = { t: now.getTime(), n, ...(why ? { w: why } : {}) }, ids = Object.keys({ ...L, [id]: 1 }).sort().reverse(), old = [...ids.filter(k => !kopX(k)).slice(KOPN), ...ids.filter(kopX).slice(KOPX)].filter(k => k !== id);
  await FIN.copies.put(id, m, T, old); L[id] = m; old.forEach(k => delete L[k]); KP.list = L;
}
let kopAt = '';
async function kopAuto() {
  if (!FIN?.copies || !ready || empty || kopAt === iso() || FIN.off()) return; const was = kopAt; kopAt = iso();
  try { await kopSave(); KP.err = ''; } catch (e) { kopAt = was; KP.err = e?.code === 'big' ? 'Dane są za duże na kopię dzienną. Pobieraj kopię do pliku.' : 'Dzisiejsza kopia jeszcze się nie zapisała. Spróbuję ponownie.'; }
}
setInterval(kopAuto, 6e5); document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(kopAuto, 4000); });
async function kopLoad() { if (KP.busy) return; KP.busy = true; try { KP.list = await FIN.copies.list(); KP.err = KP.err === 'net' ? '' : KP.err; } catch (e) { KP.err = 'net'; } KP.busy = false; if (view() === 'ustawienia') render(); }
const KOPS = { settings: 'ustawienia', accounts: 'konta', receivables: 'należności', streams: 'plan', groups: 'grupy budżetu', loans: 'kredyt', goals: 'cele', supplements: 'suplementy', lista: 'lista zakupów', jars: 'skarbonki', contracts: 'umowy', firm: 'firma', retirement: 'emerytura', oki: 'OKI', gwar: 'gwarancje', actuals: 'faktyczne salda', prod: 'opisy produktów', rules: 'zapamiętane kategorie', subs: 'stałe opłaty', banks: 'wyciągi', scenarios: 'warianty „co jeśli”', inc: 'wpływy', incm: 'przychody', history: 'zamknięte miesiące', todo: 'zadania', same: 'połączone produkty' };
// co się zmieni po powrocie: wydatki po numerach, reszta po nazwach działów
function kopDiff(o) {
  const A = new Map(allTx().map(x => [x.id, x])), B = new Map(Object.values(o.tx).flat().map(x => [x.id, x])), f = q => ({ n: q.length, a: sum(q, x => x.amt) }), a = flat(S), b = flat(o);
  return { back: f([...B.values()].filter(x => !A.has(x.id))), gone: f([...A.values()].filter(x => !B.has(x.id))), chg: [...B.values()].filter(x => A.has(x.id) && Engine.diff(A.get(x.id), x)).length, sec: Object.keys(KOPS).filter(k => Engine.diff(a[k], b[k])) };
}
function kopPanel() {
  if (!FIN?.copies) return ''; if (!KP.list && !KP.err && !KP.busy) setTimeout(kopLoad, 0);
  const ids = Object.keys(KP.list || {}).sort().reverse(), n = ui.kopn ? 99 : 7, w = k => `${n0(k)} ${plur(k, 'wydatek', 'wydatki', 'wydatków')}`, yd = addD(iso(), -1), day = id => { const d = kopDay(id); return `${d === iso() ? 'Dziś, ' : d === yd ? 'Wczoraj, ' : ''}${dg(d)} ${d.slice(0, 4)}`; };
  const det = id => { if (!KP.S) return '<p class="mut">Otwieram kopię…</p>'; const q = kopDiff(KP.S), any = q.back.n || q.gone.n || q.chg || q.sec.length; return `${any ? `<ul class="pl">${q.back.n ? `<li>Wróci ${w(q.back.n)} na ${zl(q.back.a)}.</li>` : ''}${q.gone.n ? `<li>Zniknie ${w(q.gone.n)} na ${zl(q.gone.a)}, dodane później.</li>` : ''}${q.chg ? `<li>${cap(w(q.chg))} ${plur(q.chg, 'wróci', 'wrócą', 'wróci')} do wcześniejszej treści.</li>` : ''}${q.sec.length ? `<li>Zmieni się: ${q.sec.map(k => KOPS[k]).join(', ')}.</li>` : ''}</ul>` : '<p>Dane są takie same jak teraz.</p>'}<div class="row">${any ? act('kopback', 'Wróć do tego stanu', {}, 'pri') : ''}${dl ? act('kopfile', 'Pobierz plik') : ''}</div>`; };
  return `<section class="panel plist"><h2>Kopie z ostatnich dni</h2><p class="mut">Codziennie przy pierwszym otwarciu aplikacja zapisuje kopię, zanim coś zmienisz. Trzymam ${KOPN} ostatnich. Zdjęcia gwarancji nie wchodzą do kopii.</p>${KP.err ? `<p class="${KP.err === 'net' ? 'mut' : 'bad'}">${KP.err === 'net' ? 'Listę kopii pokażę, gdy będzie internet.' : KP.err}</p>${KP.err === 'net' ? `<div>${act('kopre', 'Spróbuj ponownie')}</div>` : ''}` : ''}
    ${ids.length ? `<div>${ids.slice(0, n).map(id => { const m = KP.list[id], op = KP.id === id, t = new Date(m.t); return `<div class="pr pp kp${op ? ' on' : ''}"><button type="button" data-a="kop" data-v="${esc(id)}" aria-expanded="${op}"><span class="nm">${day(id)}<small>${m.w ? esc(m.w) + ', ' : ''}${D2(t.getHours())}:${D2(t.getMinutes())}, ${w(+m.n || 0)}</small></span><span class="r mut" aria-hidden="true">${op ? '▴' : '▾'}</span></button>${op ? `<div class="sub kdet">${det(id)}</div>` : ''}</div>`; }).join('')}</div>${ids.length > 7 ? `<div>${act('kopn', ui.kopn ? 'Zwiń' : `Pokaż wszystkie (${ids.length})`)}</div>` : ''}` : KP.list ? '<p>Pierwsza kopia zapisze się za chwilę.</p>' : KP.err ? '' : '<p class="mut">Wczytuję listę…</p>'}</section>`;
}
// identyfikatory trafiają do atrybutów strony, więc z pliku nie biorę takich, które mogłyby z nich wyjść
const idsOk = o => Object.entries(o).every(([k, v]) => v && typeof v === 'object' ? idsOk(v) : k !== 'id' || !/["'<>&`]/.test(v));
// plik z poprawkami: lista zmian do obecnych danych, każdą można wyłączyć; nowszych wpisów nie nadpisuje
const idOk = v => typeof v === 'string' && !/["'<>&`]/.test(v);
const poprOk = q => Array.isArray(q?.poprawki) && q.poprawki.length > 0 && q.poprawki.length < 40 && q.poprawki.every(g => typeof g?.t === 'string' && (g.d && typeof g.d === 'object' || !g.d && Array.isArray(g.kont) && g.kont.every(k => k && typeof k.k === 'string' && idOk(k.k) && (!k.cur || /^[A-Z]{3}$/.test(k.cur)) && Array.isArray(k.o) && k.o.every(o => idOk(o.id))) || !g.d && Array.isArray(g.b || g.z) && [...(g.b || []), ...(g.z || [])].every(b => typeof b?.[0] === 'string' && Array.isArray(b[1])))) && idsOk(q) && (function id(o) { return !o || typeof o !== 'object' || (Array.isArray(o) ? o.every(e => (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== 'string' || !/["'<>&`]/.test(e[0])) && id(e)) : Object.values(o).every(id)); })(q.poprawki);
function poprGo(s, G) {
  let n = 0; const RN = new Map(), map = (a, b) => { if (a !== b) RN.set(a, b); }, ren = o => typeof o === 'string' ? RN.get(o) ?? o : Array.isArray(o) ? o.map(ren) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ren(v)])) : o, bids = new Map(), F0 = flat(s), nm = x => Insights.fold(x.name || '').trim();
  // to, co już masz pod innym identyfikatorem, nie powstaje drugi raz
  for (const k in F0) if (k.startsWith('tx_')) for (const x of F0[k]) for (const b of [x.bid, ...(x.bx || [])]) if (b) bids.set(b, x);
  const had = new Set(F0.streams.map(x => x.id)), skip = new Set();
  for (const g of G) for (const k in g.d) for (const [id, d] of g.d[k].l || []) if (d.s) {
    if (k === 'streams') { const o = had.has(id) ? { id } : F0.streams.find(x => nm(x) === nm(d.s)); if (o) { skip.add(k + id); map(id, o.id); if (o.id !== id) skip.add(k + o.id); } }
    else if (k.startsWith('tx_') && !d.s.rid && d.s.bid && bids.has(d.s.bid)) { const o = bids.get(d.s.bid); skip.add(k + id); map(id, o.id); if (o.id !== id) skip.add(k + o.id); }
  }
  const f = F0; for (const g of ren(G)) for (const k in g.d) {
    let d = g.d[k]; if (k === 'rules') { const del = new Set((d.x || []).map(String)); const L = f.rules.filter(q => !del.has(q.n)), H = new Set(L.map(q => q.n)); f.rules = [...L, ...(d.a || []).filter(q => !H.has(q.n))]; n++; continue; }
    if (k === 'inc') { const o = { ...f.inc }, B = new Set(Object.values(o).flat().map(x => x.bid)); for (const m in d.a || {}) o[m] = [...(o[m] || []), ...d.a[m].filter(x => !B.has(x.bid))]; if (d.x) { const X = new Set(d.x); for (const m in o) o[m] = o[m].filter(x => !X.has(x.bid)); } f.inc = o; n++; continue; }
    if (d.l) d = { ...d, l: d.l.filter(([id, q]) => !(q.s && skip.has(k + id))) }; delete d.r; const was = f[k]; f[k] = Engine.patch(was || (k.startsWith('tx_') ? [] : was), d); n++;
    // zamówienie podzielone już inaczej zostaje takie, jakie jest
    if (k.startsWith('tx_') && was) { const T = L => { const o = {}; for (const x of L) if (x.rid && x.it) for (const l of x.it) if (!/^(Kupon albo bon|Opłata za płatność)$/.test(l.n)) o[x.rid] = (o[x.rid] || 0) + l.a; return o; }, A = T(was), B = T(f[k]), R1 = new Set(Object.keys(A).filter(i => Math.abs(A[i] - (B[i] || 0)) > .01)); if (R1.size) f[k] = [...f[k].filter(x => !R1.has(x.rid)), ...was.filter(x => R1.has(x.rid))]; }
  }
  // wyłączony punkt mógł tworzyć kategorię, na którą wskazują inne: takie zakupy zostają w „Inne”
  const ids = new Set([...f.streams.map(x => x.id), ...f.jars.map(j => 'jar:' + j.id), ...calc().items.map(i => i.id)]), W = f.streams.find(x => /^inne/i.test(x.name))?.id || '';
  for (const k in f) if (k.startsWith('tx_')) f[k] = f[k].map(x => x.cat && !ids.has(x.cat) ? { ...x, cat: W } : x); f.rules = f.rules.filter(r => !r.c || r.c === '-' || r.c === 'poza' || ids.has(r.c) || S.rules.some(q => q.n === r.n && q.c === r.c));
  Object.assign(s, unflat(clone(f)));
  for (const g of G) if (g.kont) { kontPut(s, clone(g.kont)); n++; }
  // pieniądze oddane przez bliskich: tylko te, które jeszcze czekają w rozliczeniach, więc nic nie odejmie się drugi raz
  for (const g of G) for (const [zi, T, a] of g.z || []) {
    const all = Object.values(s.tx).flat(); if (!(a > 0) || all.some(x => (x.zs?.b || []).some(q => q[0] === zi) || (x.rb || []).includes(zi))) continue;
    for (const [id, bid] of T) { const x = all.find(x => x.id === id) || bid && all.find(x => x.bid === bid); if (!x || (x.zs?.b || []).some(q => Math.abs(q[1] - a) < .005)) continue; if (zPut(s, gKey(x), 'b', { id: zi, a })) { s.inc = Object.fromEntries(Object.entries(s.inc).map(([m, L]) => [m, L.filter(q => q.bid !== zi)])); if (s.todo.mv) s.todo.mv = s.todo.mv.filter(q => q.id !== zi); n++; break; } }
  }
  for (const g of G) for (const [mi, T, w] of g.b || []) {
    const q = (s.todo.mv || []).find(z => z.id === mi && z.a < 0) || w && !Object.values(s.tx).flat().some(x => (x.rb || []).includes(mi)) && { ...w, id: mi }; if (!q) continue; const all = Object.values(s.tx).flat(); let left = R.r2(-q.a);
    for (const [id, bid] of T) { const x = all.find(x => x.id === id) || bid && all.find(x => x.bid === bid); if (!x || (x.rb || []).includes(mi)) continue; const t = Math.min(left, R.r2(x.amt + owed(x))); if (!(t > 0)) continue; repay(x, t); (x.rb ||= []).push(mi); x.who ||= whoMv(q); left = R.r2(left - t); n++; }
    if (left < -q.a) { s.todo.mv = (s.todo.mv || []).filter(z => z !== q); if (w) s.todo.got = [...(s.todo.got || []), [q.d, R.r2(-q.a)]].slice(-300); }
  }
  return n;
}
async function load(t) {
  const f = t.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); if (j?.poprawki) { if (!poprOk(j) || empty) throw 0; ui.popr = { L: j.poprawki, off: Object.fromEntries(j.poprawki.map((g, i) => [i, !!g.off])) }; t.value = ''; return open({ t: 'popr' }); } if (!j?.settings?.start || !Array.isArray(j.streams) || !idsOk(j)) throw 0;
    if (!empty) kopSave('przed wczytaniem pliku').catch(() => {}); empty = false; edit(s => Object.assign(s, normal(j))); toast('Kopia wczytana.', true); setTimeout(tidyUp, 8000);
  } catch (e) { toast('To nie wygląda na kopię z tej aplikacji.'); }
  t.value = '';
}
let scY = 0; addEventListener('scroll', () => { const y = scrollY; if (Math.abs(y - scY) < 8) return; $('fab').classList.toggle('off', y > scY && y > 120 || y < 300 && view() === 'wydatki'); scY = y; }, { passive: true });
let wasV = ''; addEventListener('hashchange', () => { ui.dlg = null; if (wasV === 'ustawienia' && view() !== wasV) ui.st = null; wasV = view(); render(); scrollTo(0, 0); chatEnd(); if (ui.to) { $(ui.to)?.scrollIntoView({ block: 'start' }); ui.to = null; } });
// przejście do konkretnego panelu: przewija po narysowaniu ekranu, a nie po stałym czasie
function jump(v, id) { if (view() === v) { render(); $(id)?.scrollIntoView({ block: 'start' }); return; } ui.to = id; A.go({ v }); }
let rz; const ro = new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { for (const id in charts) draw(id); }); }); ro.observe($('main'));

// ---------- start ----------
function msg(t) { if (!ready) { $('main').innerHTML = `<div class="load"><p>${esc(t)}</p><p style="margin-top:14px"><button type="button" onclick="location.reload()">Spróbuj ponownie</button></p></div>`; } }
async function boot(d) {
  Object.assign(ui, d?.ui || {}); ui.rc = (ui.rc || []).filter(q => q.st === 'ok');
  window.claude?.hot?.snapshot?.(() => ({ ui: clone(ui) }));
  window.claude?.use?.('sample').then(async x => { ai = x; aiImg = (await x?.limits?.().catch(() => null))?.images?.maxCount || 0; render(); FIN?.watchAi?.(x => { ai = x; aiImg = x ? 4 : 0; if (ready) render(); }); }, () => {});
  window.claude?.use?.('downloads').then(x => { dl = x; render(); }, () => {});
  const timer = setTimeout(() => msg('Dane jeszcze nie przyszły. Sprawdź internet.'), 12000);
  try { db = await window.claude?.use?.('db'); } catch (e) { db = null; }
  if (!db) { clearTimeout(timer); return msg('Nie mam dostępu do zapisanych danych. Zaloguj się do Claude i otwórz stronę jeszcze raz.'); }
  db.collection('fin').onSnapshot(q => {
    if (q.metadata?.fromCache && !ready) return;
    clearTimeout(timer);
    const raw = {}; q.docs.forEach(x => raw[x.id] = clone(x.data()).v);
    last = raw; lastN++; const first = !ready; if (!recv(raw)) return;
    empty = !S.settings.start; if (first) { setTimeout(kopAuto, 5000); setTimeout(tidyUp, 8000); setTimeout(aiRest, 9000); document.addEventListener('visibilitychange', () => setTimeout(aiRest, 3000)); } if (first && !empty && FIN) setTimeout(() => (LS('fin-rec') || []).forEach(q => { if (Array.isArray(q?.recs)) takeRec(q.recs, q.key); }), 1500); if (first && !empty && FIN?.mail?.back()) (async () => { for (let i = 0; !ai && i < 20; i++) await new Promise(r => setTimeout(r, 200)); A.mail(); })(); if (first && !empty && FIN) FIN.started({ take, add: () => A.tx({}) });
  }, () => { clearTimeout(timer); msg('Nie udało się wczytać danych.'); });
}
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
}
