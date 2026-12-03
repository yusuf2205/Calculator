const CACHE = 'calc-v64';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'calculators.js', 'gost-data.js', 'diagrams.js', 'explain.js', 'fasteners-data.js', 'flanges-data.js', 'aluminum-data.js', 'stainless-data.js', 'agent-router.js', 'agent.js', 'estimate.js', 'config.js', 'sync.js', 'pc-catalog.js', 'qr.js', 'share.js', 'it-calcs.js', 'build-calcs.js', 'calc-icons.js', 'dev-tests.js', 'pc-docs.js', 'my.js', 'pc-auto.js', 'profile.js', 'docfile.js', 'journal.js', 'texttools.js', 'phototools.js', 'ai-core.js', 'textai.js', 'aichat.js', 'work.js', 'aiagent.js', 'pdfcore.js', 'pdfops.js', 'pdfoffice.js', 'pdfui.js', 'pdfi18n.js', 'qrtools.js', 'pc-offer.js', 'pcbuild.js', 'words.js', 'i18n.js', 'i18n-explain.js', 'i18n-math.js', 'i18n-agent.js', 'i18n-new.js', 'manifest.webmanifest', 'icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// свои файлы: сеть в приоритете, при отсутствии сети — кэш. Внешние запросы (курсы ЦБ) не трогаем.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/q/')) return; // переход по динамическому QR: всегда только сеть
  if (u.pathname.startsWith('/api/')) return; // серверные запросы (вход, синхронизация) — только сеть, без кэша
  if (u.pathname.endsWith('/ping.txt')) { e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(() => new Response('', { status: 503 }))); return; } // проверка реальной связи: без кэша
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
