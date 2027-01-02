// Blokada ekranu: PIN i odcisk palca. Ustawiana osobno na każdym urządzeniu, nic z niej nie trafia na konto ani do kopii.
// Zasłania aplikację przed kimś, kto weźmie odblokowany telefon. Nie szyfruje danych zapisanych w przeglądarce.
(() => {
  // ostatnio wybrany motyw nakładamy od razu, zanim wczyta się baza albo pokaże ekran PIN-u
  try {
    const TC = { jasny: '#f2f5f9', noc: '#0b0e15', granat: '#0e1628', morski: '#0c2027', sage: '#0f1c18', sliwka: '#161124', blekit: '#e4ebf5', piasek: '#efe9df', slate: '#131720', kawa: '#1b1613', szary: '#181b20' }, LT = ['jasny', 'blekit', 'piasek'];
    const m = localStorage.getItem('fin-skin') || 'auto', sk = m === 'auto' || !TC[m] ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'noc' : 'jasny') : m, lt = LT.includes(sk);
    document.body.dataset.skin = sk; document.documentElement.style.colorScheme = lt ? 'light' : 'dark';
    document.querySelectorAll('meta[name=theme-color]').forEach(el => el.setAttribute('content', TC[sk]));
    const fs = localStorage.getItem('fin-fs'), den = localStorage.getItem('fin-den'), ac = localStorage.getItem('fin-acc') || '';
    if (fs) document.body.dataset.fs = fs;
    if (den) document.body.dataset.den = den;
    if (/^#[0-9a-f]{6}$/i.test(ac) && (parseInt(ac.slice(1, 3), 16) * .3 + parseInt(ac.slice(3, 5), 16) * .59 + parseInt(ac.slice(5), 16) * .11 < 130 === lt)) document.body.style.cssText = `--acc:${ac};--on:${lt ? '#ffffff' : '#081226'}`;
  } catch (e) {}
  const K = 'fin-lock', LEN = 4, get = () => { try { return JSON.parse(localStorage.getItem(K)); } catch (e) { return null; } }, set = o => o ? localStorage.setItem(K, JSON.stringify(o)) : localStorage.removeItem(K);
  const enc = b => btoa(String.fromCharCode(...new Uint8Array(b))), dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const hash = async (pin, s, n) => enc(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: dec(s), iterations: n }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']), 256));
  const WIN = /Windows/.test(navigator.userAgent), BIO = WIN ? 'Windows Hello' : 'odcisk palca'; let bioOk = false;
  const can = async () => bioOk = !!await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false); can();

  const box = document.createElement('dialog'); box.id = 'lock'; box.setAttribute('aria-labelledby', 'lockt'); document.body.append(box);
  let locked = false, v = null, pin = '', busy = false, asking = false, tried = false, act = Date.now(), tick = 0;
  // v: { t: tytuł, s: opis, err, done(pin), bio, esc, forgot, html }
  const wait = () => Math.max(0, Math.ceil(((get()?.until || 0) - Date.now()) / 1000));
  function draw() {
    if (!v) return; const w = v.check ? wait() : 0, b = (d, t, c = '', x = '') => `<button type="button" data-l="${d}" class="${c}"${x}>${t}</button>`, foc = document.activeElement?.dataset?.l;
    const err = w ? `Za dużo prób. Spróbuj za ${w > 90 ? Math.ceil(w / 60) + ' min' : w + ' s'}.` : v.err || '';
    box.innerHTML = `<div class="lk" tabindex="-1"><h1 id="lockt">${v.t}</h1>${v.s ? `<p class="mut">${v.s}</p>` : ''}${v.html ? `<p class="bad" role="alert">${err}</p><div class="lkb">${v.html(b)}</div>` : `<div class="dots" role="status" aria-label="Wpisano ${pin.length} z ${LEN} cyfr">${[...Array(LEN)].map((_, i) => `<i${i < pin.length ? ' class="on"' : ''}></i>`).join('')}</div><p class="bad" role="alert">${err}</p>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => b(n, n, '', w ? ' disabled' : '')).join('')}${v.bio ? b('bio', WIN ? 'Hello' : 'Odcisk', 'tx', ` aria-label="Użyj: ${BIO}"`) : '<span></span>'}${b(0, 0, '', w ? ' disabled' : '')}${b('del', '⌫', 'tx', ' aria-label="Usuń cyfrę"')}</div>
      ${v.forgot ? b('forgot', 'Nie pamiętam PIN-u', 'gh') : ''}`}${v.esc ? b('esc', 'Anuluj', 'gh') : ''}</div>`;
    if (foc != null) box.querySelector(`[data-l="${foc}"]`)?.focus();
    clearTimeout(tick); if (w) tick = setTimeout(draw, 1000);
  }
  const show = o => { v = o; pin = ''; busy = false; draw(); if (!box.open) box.showModal(); box.querySelector('.lk').focus(); }, hide = () => { v = null; pin = ''; clearTimeout(tick); if (box.open) box.close(); box.innerHTML = ''; };

  // ---------- sprawdzanie ----------
  async function check(p) {
    const o = get(); if (!o) return true; if (wait()) return false;
    if (await hash(p, o.s, o.n) === o.h) { set({ ...o, fail: 0, until: 0 }); return true; }
    const q = get() || o, fail = (q.fail || 0) + 1; set({ ...q, fail, until: fail >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (fail - 5)) * 1000 : 0 }); return false;
  }
  async function bio() {
    const o = get(); if (!o?.cred || asking) return false; asking = true;
    try { const r = await navigator.credentials.get({ publicKey: { challenge: rnd(32), timeout: 60000, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: dec(o.cred), transports: ['internal'] }] } }); return enc(r.rawId) === o.cred && !!(new Uint8Array(r.response.authenticatorData)[32] & 4); }
    catch (e) { return false; } finally { asking = false; }
  }
  async function enroll() {
    asking = true;
    try { const r = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Finanse' }, user: { id: rnd(16), name: 'Finanse', displayName: 'Finanse' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } }); set({ ...get(), cred: enc(r.rawId) }); return true; }
    catch (e) { return false; } finally { asking = false; }
  }

  // ---------- blokowanie ----------
  const stamp = () => sessionStorage.setItem('fin-open', Date.now());
  let drop = null; // przerwanie okna ustawień, gdy w trakcie zadziała blokada
  function lock() {
    if (locked || !get()) return; drop?.(false); locked = true; tried = false; sessionStorage.removeItem('fin-open'); document.body.classList.add('lck'); main(); auto();
  }
  function main(err) { show({ t: 'Finanse', s: 'Wpisz PIN', err, check: true, bio: !!get()?.cred, forgot: true, done: async p => await check(p) ? open() : main(wait() ? '' : 'Zły PIN.') }); }
  function open() { locked = false; act = Date.now(); stamp(); document.body.classList.remove('lck'); document.body.classList.toggle('cov', document.hidden); hide(); dispatchEvent(new Event('fin-unlock')); }
  async function auto(hand) { if (!locked || document.hidden || !get()?.cred || tried && !hand) return; tried = true; if (await bio()) { if (locked) open(); } else if (locked && hand && v?.check) { v.err = `${WIN ? 'Windows Hello nie zadziałało' : 'Nie rozpoznałem odcisku'}. Wpisz PIN.`; draw(); } }
  function forgot(err) {
    if (!window.FIN?.canReset()) return show({ t: 'Nie pamiętasz PIN-u?', s: 'Dane są tylko na tym urządzeniu, bez konta Google, więc PIN-u nie da się zdjąć z tego ekranu.', html: b => b('back', 'Wróć', 'pri') });
    show({ t: 'Nie pamiętasz PIN-u?', s: 'Wyloguję Cię na tym urządzeniu i usunę PIN. Zaloguj się potem przez Google, a dane wrócą z konta.', err, html: b => b('reset', 'Wyloguj i usuń PIN', 'pri') + b('back', 'Wróć', 'gh') });
  }
  async function reset() {
    if (busy) return; if (!navigator.onLine) return forgot('Do tego potrzebny jest internet, żeby nie zgubić zmian.'); busy = true; v.err = 'Wysyłam ostatnie zmiany i wylogowuję…'; draw();
    try { await Promise.race([FIN.act('out'), new Promise((_, no) => setTimeout(no, 20000))]); } catch (e) { forgot('Nie udało się wylogować. Sprawdź internet i spróbuj ponownie.'); }
  }

  // ---------- ustawienia ----------
  const ask = f => new Promise(ok => { drop = x => { drop = null; if (!locked) hide(); ok(x); }; f(drop); });
  const sure = () => ask(end => { const go = err => show({ t: 'Potwierdź PIN', s: 'Wpisz obecny PIN', err, check: true, esc: true, done: async p => { const x = await check(p); if (drop !== end) return; x ? end(true) : go(wait() ? '' : 'Zły PIN.'); } }); go(); });
  const fresh = () => ask(end => { const one = err => show({ t: 'Ustaw PIN', s: `${LEN} cyfry, inne niż PIN do telefonu i karty`, err, esc: true, done: p => show({ t: 'Powtórz PIN', s: 'Wpisz go jeszcze raz', esc: true, done: async q => { if (p !== q) return one('PIN-y się różnią. Wpisz od nowa.'); const s = enc(rnd(16)), h = await hash(p, s, 210000); if (drop !== end) return; const o = get(); set({ s, h, n: 210000, after: o?.after ?? 1, cred: o?.cred, fail: 0, until: 0 }); stamp(); end(true); } }) }); one(); });
  const offer = err => ask(end => show({ t: WIN ? 'Włączyć Windows Hello?' : 'Włączyć odcisk palca?', s: 'PIN zostaje jako drugi sposób.', err, html: b => b('yes', 'Włącz', 'pri') + b('no', 'Zostaw sam PIN', 'gh'), yes: async () => { if (busy) return; busy = true; const x = await enroll(); if (drop !== end) return; if (x) { end(true); if (document.hidden && get().after === 0) lock(); } else { busy = false; v.err = 'Nie udało się. Możesz spróbować ponownie albo zostać przy PIN-ie.'; draw(); } }, no: () => end(false) }));
  async function set_(w) {
    if (w === 'on') { if (!get() && await fresh() && await can()) await offer(); }
    else if (!get()) return;
    else if (w === 'now') lock();
    else if (w === 'pin') { if (await sure()) await fresh(); }
    else if (w === 'off') { if (await sure()) { set(null); sessionStorage.removeItem('fin-open'); } }
    else if (w === 'bio') { if (await sure()) { if (get().cred) set({ ...get(), cred: undefined }); else await offer(); } }
    else if (/^(0|1|5|15)$/.test(w) && (+w <= get().after || await sure())) set({ ...get(), after: +w });
  }
  function panel() {
    const o = get(), b = (k, t, c = '', x = '') => `<button type="button" data-a="fin" data-v="lk-${k}" class="${c}"${x}>${t}</button>`;
    if (!o) return `<section class="panel"><h2>Blokada aplikacji</h2><p class="mut">Aplikacja poprosi o PIN${bioOk ? ` albo ${BIO}` : ''}, zanim pokaże Twoje pieniądze. Ustawiasz ją osobno na telefonie i na komputerze.</p><div class="row">${b('on', 'Włącz blokadę', 'pri')}</div></section>`;
    return `<section class="panel"><h2>Blokada aplikacji</h2><p>Włączona na tym urządzeniu: PIN${o.cred ? ` i ${BIO}` : ''}.</p><p class="mut">Blokuj po wyjściu z aplikacji:</p><div class="seg" role="group" aria-label="Kiedy blokować">${[[0, 'od razu'], [1, '1 min'], [5, '5 min'], [15, '15 min']].map(([k, t]) => b(k, t, '', ` aria-pressed="${o.after === k}"`)).join('')}</div><p class="sm mut">Zablokuje się też, gdy zostawisz ją otwartą i nieużywaną przez ${Math.max(5, o.after)} minut.</p><div class="row">${b('now', 'Zablokuj teraz')}${b('pin', 'Zmień PIN')}${bioOk || o.cred ? b('bio', (o.cred ? 'Wyłącz ' : 'Włącz ') + BIO) : ''}${b('off', 'Wyłącz blokadę', 'gh')}</div></section>`;
  }

  // ---------- klawisze i zdarzenia ----------
  async function press(k) {
    if (k === 'back') return main(); if (k === 'forgot') return forgot(); if (k === 'reset') return reset(); if (k === 'esc') return drop?.(false); if (k === 'bio') return auto(true); if (k === 'yes' || k === 'no') return v[k]?.();
    if (busy || !v?.done || v.check && wait()) return;
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < LEN) pin += k; v.err = ''; draw();
    if (pin.length === LEN) { busy = true; const p = pin; await new Promise(r => setTimeout(r, 80)); if (v && pin === p) await v.done(p); }
  }
  box.addEventListener('click', e => { e.stopPropagation(); const k = e.target.closest('[data-l]')?.dataset.l; if (k != null) press(k); });
  box.addEventListener('cancel', e => { e.preventDefault(); drop?.(false); });
  box.addEventListener('close', () => { if (box.open) return; if (locked) box.showModal(); else if (v) drop?.(false); }); // przeglądarka potrafi zamknąć okno mimo sprzeciwu
  addEventListener('keydown', e => {
    act = Date.now(); if (!box.open) return; e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); return drop?.(false); }
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^\d$/.test(e.key) || e.key === 'Backspace') { e.preventDefault(); press(e.key === 'Backspace' ? 'del' : e.key); }
  }, true);
  for (const t of ['pointerdown', 'wheel', 'touchmove']) addEventListener(t, () => { act = Date.now(); }, { capture: true, passive: true });
  const late = (t, min) => { const d = Date.now() - t; return d < 0 || d >= min * 60000; };
  document.addEventListener('visibilitychange', () => {
    const o = get(); if (!o) return document.body.classList.remove('cov');
    if (document.hidden) { if (locked) return; document.body.classList.add('cov'); if (o.after === 0) { if (!asking) lock(); } else stamp(); return; }
    if (!locked && o.after > 0 && late(+sessionStorage.getItem('fin-open') || 0, o.after)) lock();
    document.body.classList.remove('cov'); act = Date.now(); auto();
  });
  setInterval(() => { const o = get(); if (!o || locked) return; if (!document.hidden) { if (!asking && late(act, Math.max(5, o.after))) lock(); else stamp(); } else if (!asking && late(+sessionStorage.getItem('fin-open') || 0, o.after)) lock(); }, 15000);
  { const o = get(); if (o && (o.after === 0 || late(+sessionStorage.getItem('fin-open') || 0, o.after))) lock(); }

  window.LOCK = { on: () => locked, panel, act: set_, clear: () => { set(null); sessionStorage.removeItem('fin-open'); } };
})();
