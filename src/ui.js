// Narzędzia interfejsu: liczby, daty, CSV, krzywe wykresów, motywy bez mignięcia i bezpieczna aktualizacja DOM-u (morph).
const Ui = (() => {
  const E = typeof Engine !== 'undefined' ? Engine : require('./engine.js');
  const { M } = E;

  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const canon = x => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
  const clone = x => JSON.parse(JSON.stringify(x));

  // ---------- liczby i daty ----------
  const nf0 = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0, useGrouping: 'always' });
  const nf2 = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
  const nfi = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2, useGrouping: 'always' });
  const n0 = x => nf0.format(Math.round(x) || 0), zl = x => n0(x) + ' zł', sg = x => (x > 0 ? '+' : '') + n0(x);
  const short = v => Math.abs(v) >= 1e6 ? nfi.format(v / 1e6) + ' mln' : Math.abs(v) >= 1000 ? nfi.format(v / 1000) + ' tys.' : nfi.format(v);

  const MN = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  const ML = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
  const MS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const mn = m => m ? `${MN[M.mon(m) - 1]} ${M.year(m)}` : '—';
  const ml = m => `${ML[M.mon(m) - 1]} ${M.year(m)}`;
  const ms = m => `${MS[M.mon(m) - 1]} ${M.year(m)}`;
  const D2 = x => String(x).padStart(2, '0');
  const iso = (d = new Date()) => `${d.getFullYear()}-${D2(d.getMonth() + 1)}-${D2(d.getDate())}`;
  const pd = t => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d); };
  const dim = m => new Date(M.year(m), M.mon(m), 0).getDate();
  const lastOf = m => `${m}-${D2(dim(m))}`;
  const addD = (d, n) => { const x = pd(d); x.setDate(x.getDate() + n); return iso(x); };
  const dg = t => `${+t.slice(8)} ${GEN[+t.slice(5, 7) - 1]}`;
  const cap = t => t ? t[0].toUpperCase() + t.slice(1) : '';
  const today = () => { const d = new Date(); return M.str(d.getFullYear() * 12 + d.getMonth()); };
  const plur = (n, a, b, c) => n === 1 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
  const DI = {}, dayI = d => DI[d] ??= Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5, dayN = (a, b) => dayI(b) - dayI(a), dd = (a, b) => Math.abs(dayN(a, b));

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

  const csvq = t => {
    t = String(t);
    if (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(t) && !/^[+-][\d\s.,%]*$/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  };

  // ---------- wykresy ----------
  function ticks(a, b) {
    const s0 = (b - a) / 4 || 1, p = 10 ** Math.floor(Math.log10(s0)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= s0);
    const r = []; for (let v = Math.floor(a / s) * s; v < b + s; v += s) r.push(v); return r;
  }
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

  // ---------- motywy bez mignięcia na starcie ----------
  const SKINS = [
    ['auto', 'Automatyczny', 'linear-gradient(135deg,#ffffff 50%,#131824 50%)', '#2563eb', '#f2f5f9'],
    ['jasny', 'Jasny', '#ffffff', '#2563eb', '#f2f5f9'],
    ['noc', 'Ciemny', '#131824', '#6ea8ff', '#0b0e15'],
    ['granat', 'Granat', '#16223b', '#ffb38a', '#0e1628'],
    ['morski', 'Morski', '#132f38', '#67e8f9', '#0c2027'],
    ['sage', 'Szmaragd', '#172923', '#6ee7b7', '#0f1c18'],
    ['sliwka', 'Śliwka', '#221b36', '#ffd76e', '#161124'],
    ['blekit', 'Chłodny błękit', '#f8faff', '#1d4ed8', '#e4ebf5'],
    ['piasek', 'Ciepły piasek', '#fcfaf6', '#1f6147', '#efe9df'],
    ['slate', 'Grafit', '#1c222f', '#93bbfd', '#131720'],
    ['kawa', 'Kawa', '#27201c', '#f6c992', '#1b1613'],
    ['szary', 'Stalowy', '#22262e', '#7dd3fc', '#181b20']
  ];
  const LIGHT = ['jasny', 'blekit', 'piasek'];
  const skinMode = skin => SKINS.some(q => q[0] === skin) ? skin : 'auto';
  const skinOf = (skin, dark = false) => { const m = skinMode(skin); return m === 'auto' ? (dark ? 'noc' : 'jasny') : m; };
  function applySkin(st, dark = false, persist = true) {
    if (typeof document === 'undefined' || !document.body) return 'jasny';
    const mode = skinMode(st?.skin), sk = skinOf(mode, dark), lt = LIGHT.includes(sk);
    document.body.dataset.skin = sk;
    document.documentElement.style.colorScheme = lt ? 'light' : 'dark';
    const tc = SKINS.find(q => q[0] === sk)?.[4] || '#f2f5f9';
    document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', tc));
    document.body.dataset.fs = st?.fs || '';
    document.body.dataset.den = st?.den || '';
    const ac = st?.accent || '', acOk = /^#[0-9a-f]{6}$/i.test(ac) && (parseInt(ac.slice(1, 3), 16) * .3 + parseInt(ac.slice(3, 5), 16) * .59 + parseInt(ac.slice(5), 16) * .11 < 130 === lt);
    document.body.style.cssText = acOk ? `--acc:${ac};--on:${lt ? '#ffffff' : '#081226'}` : '';
    if (persist && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('fin-skin', mode);
        st?.fs ? localStorage.setItem('fin-fs', st.fs) : localStorage.removeItem('fin-fs');
        st?.den ? localStorage.setItem('fin-den', st.den) : localStorage.removeItem('fin-den');
        acOk ? localStorage.setItem('fin-acc', ac) : localStorage.removeItem('fin-acc');
      } catch (e) {}
    }
    return sk;
  }
  function bootSkin() {
    if (typeof document === 'undefined' || !document.body || typeof localStorage === 'undefined') return;
    try {
      const skin = localStorage.getItem('fin-skin');
      if (!skin && !localStorage.getItem('fin-fs') && !localStorage.getItem('fin-den') && !localStorage.getItem('fin-acc')) return;
      const dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
      applySkin({ skin: skin || 'auto', fs: localStorage.getItem('fin-fs') || '', den: localStorage.getItem('fin-den') || '', accent: localStorage.getItem('fin-acc') || '' }, dark, false);
    } catch (e) {}
  }

  // ---------- bezpieczne rysowanie DOM-u (nie gubi kursora, fokusu ani niewysłanego tekstu) ----------
  const canMatch = (x, y) => x.nodeType === y.nodeType && x.nodeName === y.nodeName && (x.id || '') === (y.id || '') && x.type === y.type;
  function morph(a, b, doc = a.ownerDocument) {
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'open') a.removeAttribute(name);
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    if (a.hasAttribute('data-skip')) return;
    const act = doc?.activeElement || null;
    if (a.nodeName === 'TEXTAREA') {
      const v = b.textContent ?? '';
      if (a._base === undefined) a._base = v;
      if (a !== act || a._done) {
        if (!a._dirty || a._done || v !== a._base) {
          if (a.value !== v) a.value = v;
          a._dirty = false; a._base = v;
        }
        a._done = false;
      } else if (v !== a._base) a._base = v;
      return;
    }
    const B = [...b.childNodes];
    let cur = a.firstChild;
    for (let i = 0; i < B.length; i++) {
      const y = B[i];
      if (!cur) { a.appendChild(y); continue; }
      if (canMatch(cur, y)) {
        if (cur.nodeType === 3) { if (cur.data !== y.data) cur.data = y.data; }
        else morph(cur, y, doc);
        cur = cur.nextSibling;
        continue;
      }
      let hit = null;
      if (y.nodeType === 1) {
        for (let s = cur.nextSibling; s; s = s.nextSibling) {
          if (canMatch(s, y) && ((y.id && s.id === y.id) || (act && s.contains?.(act)))) { hit = s; break; }
        }
      }
      if (hit) {
        while (cur && cur !== hit && !(act && cur.contains?.(act))) { const nx = cur.nextSibling; cur.remove(); cur = nx; }
        if (cur === hit) { morph(cur, y, doc); cur = cur.nextSibling; continue; }
      }
      if (act && cur.nodeType === 1 && cur.contains?.(act) && B.slice(i + 1).some(z => canMatch(cur, z))) {
        a.insertBefore(y, cur);
        continue;
      }
      const nx = cur.nextSibling;
      cur.replaceWith(y);
      cur = nx;
    }
    while (cur) { const nx = cur.nextSibling; cur.remove(); cur = nx; }
    if (a.nodeName === 'INPUT') {
      if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');
      else if (a.type !== 'file') {
        const v = b.getAttribute('value') ?? '';
        if (a._base === undefined) a._base = v;
        if (a !== act || a._done) {
          if (!a._dirty || a._done || v !== a._base) {
            if (a.value !== v) a.value = v;
            a._dirty = false; a._base = v;
          }
          a._done = false;
        } else if (v !== a._base) a._base = v;
      }
    } else if (a.nodeName === 'SELECT' && a.dataset.v != null) {
      if (a._base === undefined) a._base = a.dataset.v;
      if (!a._dirty || a._done || a.dataset.v !== a._base) {
        a.value = a.dataset.v;
        a._dirty = false; a._base = a.dataset.v;
      }
      a._done = false;
    }
  }
  function fill(el, html, doc = el.ownerDocument) { const t = el.cloneNode(false); t.innerHTML = html; morph(el, t, doc); }
  function markDirty(t) {
    if (!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.nodeName) || t.type === 'checkbox' || t.type === 'radio' || t.type === 'file') return;
    if (t._base === undefined) t._base = t.nodeName === 'SELECT' ? (t.dataset?.v ?? t.value ?? '') : (t.getAttribute?.('value') ?? t.defaultValue ?? '');
    t._dirty = true;
  }

  if (typeof document !== 'undefined') {
    bootSkin();
    document.addEventListener('input', e => markDirty(e.target), true);
  }

  return {
    esc, uid, canon, clone, nf0, nf2, nfi, n0, zl, sg, short,
    MN, ML, MS, GEN, mn, ml, ms, D2, iso, pd, dim, lastOf, addD, dg, cap, today, plur, DI, dayI, dayN, dd,
    num, csvq, ticks, curve,
    SKINS, LIGHT, skinMode, skinOf, applySkin, bootSkin,
    morph, fill, markDirty
  };
})();
if (typeof module !== 'undefined') module.exports = Ui;
