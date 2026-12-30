const V = 'finanse-dc56aea574', CORE = ["./", "ai.js", "app.js", "bank.html", "bank.js", "cloud.js", "config.js", "engine.js", "extra.css", "firm.js", "icon-192.png", "icon-512.png", "icon-mask.png", "insights.js", "lock.js", "mail.js", "manifest.webmanifest", "receipts.js", "slownik.js", "style.css", "vendor/firebase-app-compat.js", "vendor/firebase-auth-compat.js", "vendor/firebase-firestore-compat.js", "vendor/inter-ext.woff2", "vendor/inter.woff2", "vendor/licencje/inter-tight.txt", "vendor/licencje/inter.txt", "vendor/licencje/pdfjs-dist.txt", "vendor/licencje/tesseract.js.txt", "vendor/tight-ext.woff2", "vendor/tight.woff2"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('finanse-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
async function share(req) {
  const f = (await req.formData()).getAll('pliki'), c = await caches.open('udostepnione'); let i = 0;
  for (const x of f) if (x instanceof File) await c.put('./udostepnione/' + Date.now() + '-' + i++, new Response(x, { headers: { 'x-name': encodeURIComponent(x.name), 'content-type': x.type || 'application/octet-stream' } }));
  return Response.redirect('./?plik=1', 303);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.pathname.endsWith('/udostepnij')) return e.respondWith(share(e.request));
  if (e.request.method !== 'GET' || u.pathname.startsWith('/__/')) return;
  // biblioteki z pamięci, reszta najpierw z sieci, żeby nowa wersja wchodziła od razu
  e.respondWith((async () => {
    const c = await caches.open(V), hit = () => c.match(e.request, { ignoreSearch: true });
    if (u.pathname.includes('/vendor/')) { const h = await hit(); if (h) return h; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }
    try { const r = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(5000) }); if (r.ok && !u.search) c.put(e.request, r.clone()); return r; } catch (x) { return await hit() || (e.request.mode === 'navigate' ? await c.match('./') : null) || Response.error(); }
  })());
});
