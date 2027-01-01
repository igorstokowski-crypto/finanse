// Wersja samodzielna: logowanie Google i zapis w Firestore, z kopią na urządzeniu.
// Bez konfiguracji w config.js albo bez logowania dane zostają tylko w tej przeglądarce.
(() => {
  const CFG = window.FIN_CONFIG || null, EMU = window.FIN_EMU || null, here = new URL('.', location.href).href;
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  let on = false, out = false, user = null, auth = null, fs = null, choose, dbReady = new Promise(r => choose = r), prompt = null, problem = '';

  // ---------- Gemini ----------
  // Klucz leży na Twoim koncie obok danych (bez konta: na urządzeniu) i nie trafia do kopii zapasowej.
  const G = 'https://generativelanguage.googleapis.com/v1beta/models/'; let aiKey = '', aiSee = null, keep = async k => { k ? localStorage.setItem('fin-ai', k) : localStorage.removeItem('fin-ai'); };
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  async function gem1(key, model, parts) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 90000); let r, j;
    try { r = await fetch(G + model + ':generateContent', { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }) }); j = await r.json().catch(() => null); }
    catch (e) { throw { code: 'ainet' }; } finally { clearTimeout(t); }
    if (!r.ok) { const s = JSON.stringify(j?.error || ''); throw { code: r.status === 429 ? 'rate_limited' : /API_KEY|API key/i.test(s) || r.status === 401 || r.status === 403 ? 'aikey' : 'ainet', st: r.status, ...(r.status === 429 && /per ?day/i.test(s) ? { day: 1 } : {}) }; }
    const x = (j?.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').replace(/^\s*```(?:json)?|```\s*$/g, '').trim();
    try { return JSON.parse(x); } catch (e) { throw { code: 'ainet' }; }
  }
  // zdjęcia czyta dokładniejszy model, a gdy ma dość lub go nie ma, lżejszy z większym darmowym limitem
  async function gemini(key, prompt, o = {}) {
    const parts = [{ text: prompt }]; for (const b of o.images || []) parts.push({ inlineData: { mimeType: b.type || 'image/jpeg', data: await b64(b) } });
    const M = o.images || o.deep ? ['gemini-flash-latest', 'gemini-flash-lite-latest'] : ['gemini-flash-lite-latest', 'gemini-flash-latest']; let err;
    for (const m of M) try { return await gem1(key, m, parts); } catch (e) { err = e; if (e.code === 'aikey') break; }
    throw err;
  }
  const useKey = k => { if (k === aiKey) return; aiKey = k; aiSee?.(aiApi()); }, aiApi = () => aiKey ? { json: (p, o) => gemini(aiKey, p, o) } : null;

  // ---------- zapis na urządzeniu ----------
  const idb = new Promise((ok, no) => { const r = indexedDB.open('finanse', 1); r.onupgradeneeded = () => r.result.createObjectStore('fin'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, f) => { const t = (await idb).transaction('fin', mode), q = f(t.objectStore('fin')); if (mode === 'readwrite') t.commit?.(); return new Promise((ok, no) => { t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
  const isPic = k => /^z(dj_|kop)/.test(k), localRaw = async () => { const [k, v] = await Promise.all([run('readonly', s => s.getAllKeys()), run('readonly', s => s.getAll())]); return Object.fromEntries(k.map((x, i) => [x, v[i]])); }, localAll = async () => Object.fromEntries(Object.entries(await localRaw()).filter(([k]) => !isPic(k)));
  // Zdjęcia do gwarancji: osobne dokumenty „zdj_…”, pobierane dopiero po otwarciu, żeby nie spowalniały startu.
  let pic = { set: (id, s) => run('readwrite', q => q.put(s, 'zdj_' + id)), get: id => run('readonly', q => q.get('zdj_' + id)), del: id => run('readwrite', q => q.delete('zdj_' + id)) };
  // Kopie dzienne: skompresowane dokumenty „zkop_…” i spis „zkop”. Tak jak zdjęcia nie są pobierane przy starcie.
  let kop = {
    list: async () => await run('readonly', q => q.get('zkop')) || {},
    put: async (id, m, b, old) => { const L = { ...await kop.list(), [id]: m }; for (const k of old) delete L[k]; await run('readwrite', q => { q.put(b, 'zkop_' + id); old.forEach(k => q.delete('zkop_' + k)); return q.put(L, 'zkop'); }); },
    get: id => run('readonly', q => q.get('zkop_' + id))
  };
  const pipe = async (b, S) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(S)).arrayBuffer()), gz = async t => 'CompressionStream' in window ? await pipe(t, new CompressionStream('gzip')) : new TextEncoder().encode(t), ungz = async b => new TextDecoder().decode(b[0] === 31 && b[1] === 139 ? await pipe(b, new DecompressionStream('gzip')) : b);
  const pack = o => ({ metadata: { fromCache: false }, docs: Object.keys(o).map(id => ({ id, data: () => ({ v: o[id] }) })) });
  function localDb() {
    useKey(localStorage.getItem('fin-ai') || '');
    let say = 0; const subs = [], ch = 'BroadcastChannel' in window ? new BroadcastChannel('finanse') : null, tell = async () => { const s = pack(await localAll()); subs.forEach(f => f(s)); };
    if (ch) ch.onmessage = tell; navigator.storage?.persist?.();
    return { collection: () => ({ onSnapshot: (f, bad) => { subs.push(f); tell().catch(bad); } }), doc: p => ({ set: async x => { await run('readwrite', s => s.put(x.v, p.split('/')[1])); clearTimeout(say); say = setTimeout(() => ch?.postMessage(1), 60); } }) };
  }

  // ---------- zapis w chmurze ----------
  // Sekcja to jeden dokument. Wydatki miesiąca mają osobne pole na każdy wpis, więc wpisy dodane na dwóch urządzeniach bez internetu się nie nadpiszą.
  function cloudDb() {
    const F = firebase.firestore, col = fs.collection('users').doc(user.uid).collection('fin'), known = {}, order = {}, vals = {}, hist = {}, fly = {}, isTx = id => id.startsWith('tx_');
    // Każde urządzenie numeruje swoje zapisy (pole h) i pamięta, co zmieniło. Gdy w chmurze brakuje mojego numeru, bo zapis nie doszedł
    // albo inne urządzenie nadpisało go starszą wersją, nakładam swoje zmiany jeszcze raz.
    let dev = localStorage.getItem('fin-dev'); if (!dev) localStorage.setItem('fin-dev', dev = 'u' + [...crypto.getRandomValues(new Uint8Array(6))].map(x => x.toString(16).padStart(2, '0')).join(''));
    let own = {}; try { const o = JSON.parse(localStorage.getItem('fin-own') || '{}'); if (o.uid === user.uid) own = o.log || {}; } catch (e) { }
    const there = {}, un = {}, put = (log = own) => localStorage.setItem('fin-own', JSON.stringify({ uid: user.uid, log }));
    // gdy brakuje miejsca, najpierw wyrzucam z pamięci zmiany, które chmura już ma, oraz zastąpione pełne nadpisania
    const trimLog = L => { let s = -1; for (let i = 0; i < L.length; i++) if (L[i]?.[1] && 's' in L[i][1]) s = i; return s > 0 ? L.slice(s) : L; };
    const save = () => {
      try { put(); return true; } catch (e) {
        for (const id in own) { const have = hist[id]?.[dev] || 0; own[id].log = trimLog(own[id].log.filter(q => q[0] > have)); if (!own[id].log.length) delete own[id]; }
        try { put(); return true; } catch (x) {
          // na urządzeniu zostaje tylko tyle, ile się zmieści; w pamięci mam komplet, a wynik „nie” każe wysłać całą sekcję od razu
          const lite = JSON.parse(JSON.stringify(own));
          for (let guard = 0; guard < 120; guard++) {
            const big = Object.keys(lite).filter(id => lite[id].log.length > 1).sort((a, b) => lite[b].log.length - lite[a].log.length)[0]; if (!big) break;
            lite[big].log = lite[big].log.slice(-Math.max(1, Math.floor(lite[big].log.length / 2)));
            try { put(lite); return false; } catch (z) { }
          }
          try { localStorage.removeItem('fin-own'); } catch (y) { } return false;
        }
      }
    };
    const heal = (id, x, pending) => {
      const o = own[id], have = x.h?.[dev] || 0; if (!o) return vals[id];
      if (have >= o.n) { if (isTx(id) && !pending) { delete own[id]; save(); } return vals[id]; }
      if (!x.h && !o.z && !isTx(id)) return vals[id];
      setTimeout(redo, 0, id); const v = late(id, have); if (!isTx(id)) vals[id] = v; return v;
    };
    const late = (id, have) => { let v = vals[id]; for (const [n, p] of own[id].log) if (n > have) v = Engine.patch(v, p); return v; };
    // zapisuje brakujące zmiany, ale dopiero gdy nic mojego nie jest w drodze
    const redo = id => { const have = hist[id]?.[dev] || 0; if (!fly[id] && own[id] && have < own[id].n) isTx(id) ? write(id, late(id, have), 0, 1) : there[id] && push(id); };
    // Kategorie, plan i ustawienia to całe dokumenty. Zapis najpierw czyta aktualną wersję z chmury i dokłada do niej tylko moje zmiany,
    // więc urządzenie ze starszą wersją niczego nie skasuje. Bez internetu zmiany czekają w dzienniku na urządzeniu.
    function push(id) {
      const ref = col.doc(id); let top = 0; fly[id] = (fly[id] || 0) + 1;
      return fs.runTransaction(async t => {
        const x = (await t.get(ref)).data() || {}, o = own[id], have = x.h?.[dev] || 0; if (!o) return; top = o.n;
        const E = o.log.filter(q => q[0] > have || un[id]?.has(q[0])); if (!E.length) return; if (x.v == null) throw { code: 'gone' };
        let v = JSON.parse(x.v); for (const q of E) v = Engine.patch(v, q[1]);
        t.set(ref, { v: JSON.stringify(v), h: { ...x.h, [dev]: Math.max(o.n, have + 1) } });
      }).then(() => { fly[id]--; for (const n of un[id] || []) if (n <= top) un[id].delete(n); if (own[id]?.n > top) setTimeout(redo, 0, id); }, e => {
        fly[id]--; if (e.code === 'permission-denied') { delete own[id]; delete un[id]; save(); throw e; }
        setTimeout(redo, 5000, id);
      });
    }
    addEventListener('online', () => { for (const id in own) setTimeout(redo, 300, id); });
    const read = d => {
      const x = d.data(), id = d.id; hist[id] = x.h || {};
      if (!isTx(id)) { if (x.v == null) return undefined; there[id] = 1; vals[id] = JSON.parse(x.v); return heal(id, x, d.metadata.hasPendingWrites); }
      const e = x.e || {}; known[id] = {}; for (const k in e) { known[id][k] = e[k].j; order[k] = e[k].n; }
      vals[id] = Object.keys(e).sort((a, b) => e[a].n - e[b].n || (a < b ? -1 : 1)).map(k => JSON.parse(e[k].j)); return heal(id, x, d.metadata.hasPendingWrites);
    };
    const sent = p => { p.then(() => { if (problem) { problem = ''; banner(); } }, e => { problem = e.code === 'permission-denied' ? 'To konto nie ma dostępu do zapisu. Sprawdź reguły w Firebase.' : 'Zapis w chmurze się nie udał.'; banner(); }); return Promise.race([p, new Promise(r => setTimeout(r, navigator.onLine ? 4000 : 50))]); };
    pic = { set: async (id, s) => { let bad = null; await Promise.race([col.doc('zdj_' + id).set({ v: s }).catch(e => { bad = e; }), new Promise(r => setTimeout(r, navigator.onLine ? 15000 : 50))]); if (bad) throw bad; }, get: async id => (await col.doc('zdj_' + id).get()).data()?.v, del: id => col.doc('zdj_' + id).delete().catch(() => { }) };
    kop = {
      list: async () => (await col.doc('zkop').get({ source: 'server' })).data()?.d || {},
      put: (id, m, b, old) => { const t = fs.batch(); t.set(col.doc('zkop_' + id), { b: F.Blob.fromUint8Array(b) }); const d = { [id]: m }; old.forEach(k => { d[k] = F.FieldValue.delete(); t.delete(col.doc('zkop_' + k)); }); t.set(col.doc('zkop'), { d }, { merge: true }); return t.commit(); },
      get: async id => (await col.doc('zkop_' + id).get()).data()?.b?.toUint8Array()
    };
    keep = k => k ? sent(col.doc('klucz').set({ v: k })) : sent(col.doc('klucz').delete());
    return {
      again: true, // po własnym zapisie sprawdź jeszcze raz, co przyszło w trakcie
      collection: () => ({ onSnapshot: (f, bad) => col.where(F.FieldPath.documentId(), '<', 'zdj_').onSnapshot(q => { const o = {}; let key = ''; q.docs.forEach(d => { if (d.id === 'klucz') { key = d.data().v || ''; return; } const v = read(d); if (v !== undefined) o[d.id] = v; }); for (const id in own) if (isTx(id) && !(id in o)) { vals[id] = []; known[id] = {}; hist[id] = {}; o[id] = heal(id, {}, true); } if (!q.metadata.fromCache || key) useKey(key); f({ ...pack(o), metadata: { fromCache: q.metadata.fromCache && q.empty } }); }, e => { problem = e.code === 'permission-denied' ? 'To konto nie ma dostępu do danych. Sprawdź reguły w Firebase.' : 'Nie udało się połączyć z chmurą.'; banner(); bad(e); }) }),
      doc: p => ({ set: x => write(p.split('/')[1], x.v, x.b) })
    };
    function write(id, v, b, again) {
      if (vals[id] === undefined && b !== undefined) vals[id] = b; // sekcji nie ma jeszcze w chmurze: punktem wyjścia są ustawienia domyślne
      const ref = col.doc(id), p = Engine.diff(vals[id], v), o = own[id]; if (!p && !again) return Promise.resolve();
      const n = Math.max(o?.n || 0, hist[id]?.[dev] || 0) + 1, prevL = p && !again && 's' in p ? [] : o?.log || [], L = trimLog([...prevL, ...(p && !again ? [[n, p]] : [])]), had = hist[id]?.[dev] || 0;
      own[id] = { n, log: L.filter((q, i) => i >= L.length - 60 || !isTx(id) && q[0] > had), ...(o?.z || !isTx(id) && !Object.keys(hist[id] || {}).length ? { z: 1 } : {}) }; const kept = save();
      if (!isTx(id) && there[id] && kept) { vals[id] = v; (un[id] ||= new Set()).add(n); return fly[id] ? Promise.resolve() : sent(push(id)); }
      const prevV = vals[id], nextH = { ...hist[id], [dev]: n }; vals[id] = v; let job, was, now;
      if (!isTx(id)) job = ref.set({ v: JSON.stringify(v), h: nextH });
      else {
        was = known[id] || {}; const e = {}, ch = []; now = {}; let k0 = Date.now() * 100;
        for (const t of v) { const j = JSON.stringify(t); now[t.id] = j; order[t.id] ??= k0++; if (was[t.id] !== j) { e[t.id] = { n: order[t.id], j }; ch.push(t.id); } }
        for (const k in was) if (!(k in now)) { e[k] = F.FieldValue.delete(); ch.push(k); }
        known[id] = now; job = ref.set({ e, h: { [dev]: n } }, { mergeFields: [...ch.map(k => new F.FieldPath('e', k)), new F.FieldPath('h', dev)] });
      }
      fly[id] = (fly[id] || 0) + 1; job.then(() => { fly[id]--; hist[id] = { ...hist[id], [dev]: Math.max(hist[id]?.[dev] || 0, n) }; setTimeout(redo, 500, id); }, e => { fly[id]--; if (own[id]?.n === n) vals[id] = prevV; if (isTx(id)) for (const k in { ...was, ...now }) if (known[id]?.[k] === now[k]) { if (k in was) known[id][k] = was[k]; else delete known[id][k]; } if (e?.code === 'permission-denied') { if (own[id]) { own[id].log = own[id].log.filter(q => q[0] !== n); if (!own[id].log.length || own[id].n === n) delete own[id]; save(); } } else setTimeout(redo, 5000, id); });
      return sent(job);
    }
  }
  // pierwsze logowanie: dane z urządzenia trafiają na konto, o ile konto jest puste
  async function upload(db) {
    const L = await localRaw(); if (!L.settings?.start) return;
    const q = await fs.collection('users').doc(user.uid).collection('fin').get({ source: 'server' }).catch(() => null);
    if (q && q.empty) { for (const k in L) if (k.startsWith('zkop')) continue; else if (isPic(k)) await pic.set(k.slice(4), L[k]); else if (!Array.isArray(L[k]) || !k.startsWith('tx_') || L[k].length) await db.doc('fin/' + k).set({ v: L[k] }); await run('readwrite', s => s.clear()); }
  }

  // Biblioteka Firebase po wewnętrznym błędzie milknie aż do odświeżenia. Zmiany są zapisane na urządzeniu, więc strona może wrócić sama.
  let broke = false;
  const crash = e => {
    if (broke || !/FIRESTORE.*INTERNAL ASSERTION/.test(e?.message || '')) return; broke = true;
    const last = +sessionStorage.getItem('fin-crash') || 0, idle = () => document.hidden || !document.querySelector('dialog[open]:not(#lock)') && !document.activeElement?.matches?.('input,textarea,select');
    problem = 'Synchronizacja się zatrzymała. Zmiany są zapisane na tym urządzeniu.'; banner(esc(problem) + ' <button type="button" onclick="location.reload()">Odśwież</button>');
    if (Date.now() - last > 120000) { const t = setInterval(() => { if (!idle()) return; clearInterval(t); sessionStorage.setItem('fin-crash', Date.now()); location.reload(); }, 1500); }
  };
  addEventListener('error', e => crash(e.error || e)); addEventListener('unhandledrejection', e => crash(e.reason));

  // ---------- logowanie bez wyskakującego okna ----------
  // Strona przechodzi do Google i wraca z tokenem po „#”. Zdejmujemy go z adresu, zanim aplikacja odczyta z niego widok.
  let back = null;
  // zgoda na odczyt Gmaila: osobny przepust, ważny do godziny, trzymany tylko w pamięci tej karty
  let gm = null; const GS = 'https://www.googleapis.com/auth/gmail.readonly', GERR = { denied: 'Bez zgody na odczyt Gmaila nie pobiorę wiadomości. Na ekranie Google zaznacz też pole przy Gmailu.', old: 'Dostęp do Gmaila wygasł. Połącz jeszcze raz.' };
  if (/(^#|&)(access_token|error)=/.test(location.hash) && /(^#|&)state=/.test(location.hash)) {
    const q = new URLSearchParams(location.hash.slice(1)), ms = localStorage.getItem('fin-mail-state'), mail = !!ms && q.get('state') === ms, st = localStorage.getItem('fin-state'); localStorage.removeItem('fin-mail-state'); if (!mail) localStorage.removeItem('fin-state');
    history.replaceState(null, '', location.pathname + (mail ? '#wydatki' : ''));
    if (mail) gm = { back: true, ...(q.get('access_token') && (q.get('scope') || '').includes(GS) ? { t: q.get('access_token'), end: Date.now() + (+q.get('expires_in') || 3600) * 1000 - 60000 } : { bad: GERR.denied }) }; else
    back = st && q.get('state') === st ? { token: q.get('access_token') } : { bad: 1 };
  }
  function goGoogle() {
    const st = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('fin-state', st); localStorage.removeItem('fin-local');
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CFG.clientId, redirect_uri: here, response_type: 'token', scope: 'openid email profile', state: st, prompt: 'select_account' }));
  }

  const gmail = {
    can: () => !!(CFG?.clientId && user), ready: () => !!gm?.t && Date.now() < gm.end, back: () => { const b = gm?.back; if (b) gm.back = false; return b; }, bad: () => gm?.bad || '',
    connect() {
      const st = 'g' + [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem('fin-mail-state', st);
      location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CFG.clientId, redirect_uri: here, response_type: 'token', scope: GS, state: st, prompt: 'select_account' }));
    },
    async get(path) {
      if (!gmail.ready()) throw { code: 'gmold', say: GERR.old }; let r;
      try { r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/' + path, { headers: { Authorization: 'Bearer ' + gm.t }, cache: 'no-store', referrerPolicy: 'no-referrer' }); } catch (e) { throw { code: 'gmnet', say: 'Nie udało się połączyć z Gmailem. Sprawdź internet.' }; }
      if (r.ok) return r.json(); const j = await r.json().catch(() => null), t = JSON.stringify(j || '');
      if (r.status === 401) { gm = null; throw { code: 'gmold', say: GERR.old }; }
      if (/SERVICE_DISABLED|accessNotConfigured|has not been used/.test(t)) throw { code: 'gmoff', say: 'Gmail API nie jest jeszcze włączone w Twoim projekcie Google.', url: 'https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=' + encodeURIComponent(CFG.projectId) };
      if (r.status === 403 && /insufficient|SCOPE/i.test(t)) throw { code: 'gmold', say: GERR.denied };
      throw { code: r.status === 429 || r.status === 403 ? 'gmlim' : 'gmnet', say: r.status === 429 || r.status === 403 ? 'Gmail kazał chwilę poczekać. Spróbuj za minutę.' : 'Gmail nie odpowiedział. Spróbuj ponownie.' };
    }
  };

  // ---------- ekran logowania ----------
  const gate = document.createElement('div'); gate.id = 'gate'; gate.hidden = true;
  const bar = document.createElement('div'); bar.id = 'bar'; bar.hidden = true;
  addEventListener('DOMContentLoaded', () => document.body.append(gate, bar));
  function banner(t) { bar.hidden = !(t || problem); bar.innerHTML = t || esc(problem); }
  function login(err) {
    gate.hidden = false;
    gate.innerHTML = `<div class="panel"><h1>Finanse</h1><p class="mut">Zaloguj się tym samym kontem Google na telefonie i komputerze, a dane będą wszędzie takie same.</p>${err ? `<p class="bad">${esc(err)}</p>` : ''}<button type="button" class="pri" data-g="${CFG.clientId ? 'go' : 'in'}">Zaloguj przez Google</button>${CFG.clientId ? '<button type="button" class="gh" data-g="in">Zaloguj w osobnym oknie</button>' : ''}<button type="button" class="gh" data-g="local">Używaj tylko na tym urządzeniu</button></div>`;
  }
  const ERR = { 'auth/popup-blocked': 'Przeglądarka zablokowała okno logowania. Użyj przycisku „Zaloguj przez Google”.', 'auth/network-request-failed': 'Brak internetu.', 'auth/unauthorized-domain': 'Ta domena nie jest dodana w Firebase (Authentication, Settings, Authorized domains).', 'auth/operation-not-allowed': 'Logowanie Google nie jest włączone w Firebase.' };
  async function signIn() {
    try { localStorage.removeItem('fin-local'); await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
    catch (e) { if (!/popup-closed|cancelled/.test(e.code)) login(ERR[e.code] || 'Logowanie się nie udało. Spróbuj ponownie.'); }
  }
  gate.addEventListener('click', e => { const g = e.target.closest('[data-g]')?.dataset.g; if (g === 'in') signIn(); if (g === 'go') goGoogle(); if (g === 'local') { localStorage.setItem('fin-local', '1'); on = true; gate.hidden = true; choose(localDb()); } });

  async function start() {
    if (!CFG) return choose(localDb());
    try { await script('vendor/firebase-app-compat.js'); await Promise.all([script('vendor/firebase-auth-compat.js'), script('vendor/firebase-firestore-compat.js')]); } catch (e) { return choose(localDb()); }
    firebase.initializeApp(CFG); auth = firebase.auth(); fs = firebase.firestore();
    if (EMU) { auth.useEmulator('http://127.0.0.1:' + EMU.auth, { disableWarnings: true }); fs.useEmulator('127.0.0.1', EMU.fs); }
    await fs.enablePersistence({ synchronizeTabs: true }).catch(() => { });
    let err = '';
    if (back) try { if (!back.token) throw 0; await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(null, back.token)); } catch (e) { err = ERR[e?.code] || 'Logowanie się nie udało. Spróbuj ponownie.'; }
    auth.onAuthStateChanged(async u => {
      if (out) return; if (on) { if (!u || u.uid !== user?.uid) location.reload(); return; }
      if (!u) { if (localStorage.getItem('fin-local')) { on = true; return choose(localDb()); } // okno Google szykujemy wcześniej, bo otwarte z opóźnieniem bywa blokowane
        const z = auth._delegate; try { z?._popupRedirectResolver?._initialize?.(z)?.catch?.(() => { }); } catch (e) { }
        return login(err); }
      localStorage.removeItem('fin-local'); on = true; user = u; gate.hidden = true; const db = cloudDb(); await upload(db).catch(() => { }); choose(db);
    });
  }

  // ---------- zdjęcia paragonów ----------
  let worker;
  async function ocr(files) {
    try {
      if (!window.Tesseract) await script('vendor/tesseract.min.js');
      worker ||= await Tesseract.createWorker('pol', 1, { workerPath: here + 'vendor/worker.min.js', corePath: here + 'vendor/core', langPath: here + 'vendor', workerBlobURL: false });
    } catch (e) { worker = null; throw { code: 'noai' }; }
    let t = ''; for (const f of files) t += (await worker.recognize(f)).data.text + '\n'; return t;
  }

  // ---------- pliki przysłane przez „Udostępnij” ----------
  async function shared() {
    const c = await caches.open('udostepnione'), out = [];
    for (const k of await c.keys()) { const r = await c.match(k); out.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'plik'), { type: r.headers.get('content-type') || '' })); await c.delete(k); }
    return out;
  }

  window.FIN = {
    watchAi: f => { aiSee = f; f(aiApi()); },
    aiKey: async k => { if (k) await gemini(k, 'Odpowiedz samym JSON-em: []'); await keep(k); useKey(k); },
    photo: { set: (id, s) => pic.set(id, s), get: id => pic.get(id), del: id => pic.del(id) },
    copies: { list: () => kop.list(), put: async (id, m, t, old) => { const b = await gz(t); if (b.length > 1e6) throw { code: 'big' }; await kop.put(id, m, b, old); }, get: async id => { const b = await kop.get(id); return b ? ungz(b) : null; } },
    mail: gmail, pdf: here + 'vendor/pdf/', off: () => !navigator.onLine, ocr,
    started: async h => { const q = new URLSearchParams(location.search); if (!q.size) return; history.replaceState(null, '', location.pathname + location.hash); if (q.has('dodaj')) h.add(); if (q.has('plik')) { const f = await shared(); if (f.length) h.take(f); } },
    panel: () => `<section class="panel"><h2>Konto i synchronizacja</h2>${user ? `<p>Zalogowane konto: <b>${esc(user.email)}</b></p><p class="mut">Zmiany pojawiają się na innych urządzeniach od razu. Bez internetu zapisują się tutaj i wysyłają później.</p><div class="row"><button type="button" data-a="fin" data-v="out">Wyloguj</button></div>` : CFG ? '<p class="mut">Dane są tylko na tym urządzeniu. Po zalogowaniu przeniosę je na konto, jeśli jest puste.</p><div class="row"><button type="button" class="pri" data-a="fin" data-v="in">Zaloguj przez Google</button></div>' : '<p class="mut">Synchronizacja nie jest jeszcze włączona, dane są tylko na tym urządzeniu. Rób kopię, dopóki jej nie ma.</p>'}${prompt ? '<div class="row"><button type="button" data-a="fin" data-v="install">Zainstaluj aplikację</button></div>' : ''}</section>`,
    me: () => user?.displayName || '',
    lock: () => LOCK.panel(), locked: () => LOCK.on(), canReset: () => !!CFG && !localStorage.getItem('fin-local'),
    act: async v => {
      if (v.startsWith('lk-')) return LOCK.act(v.slice(3));
      if (v === 'in') return CFG.clientId ? goGoogle() : signIn();
      if (v === 'install') { prompt?.prompt(); prompt = null; }
      if (v === 'out') { if (!navigator.onLine) return banner('Wyloguj się, gdy będzie internet, żeby nie zgubić zmian.'), setTimeout(() => banner(), 5000); await fs.waitForPendingWrites(); out = true; ['fin-rc', 'fin-rec', 'fin-rc-log', 'fin-own', 'fin-bank', 'fin-ai', 'fin-state', 'fin-mail-state'].forEach(k => localStorage.removeItem(k)); await auth.signOut(); LOCK.clear(); await fs.terminate(); await fs.clearPersistence().catch(() => { }); location.reload(); }
    }
  };
  window.claude = { use: async n => n === 'db' ? dbReady : n === 'downloads' ? { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); } } : null };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });
  // nowa wersja: karta otwarta od dawna sama się nie odświeży, więc daj znać
  if ('serviceWorker' in navigator) {
    let had = !!navigator.serviceWorker.controller, last = Date.now();
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) banner('Jest nowa wersja aplikacji. <button type="button" onclick="location.reload()">Odśwież</button>'); had = true; });
    navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 60000) { last = Date.now(); r.update().catch(() => { }); } }), () => { });
  }
  start();
})();
