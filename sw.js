// tend service worker.
// - Versioned cache: bump VERSION with any shell change; old caches are deleted on activate.
// - Same-origin GETs only, network-first, so a new deploy shows on the next load and the
//   cached copy is used only when the network fails.
// - Google Fonts are cached in their own cache (stylesheet network-first, font files
//   cache-first). Supabase requests are never intercepted or cached: account data is
//   always read live.
// - No push handler yet: push arrives with live approvals in Phase 3. Adding one later
//   changes this file, which on iOS means planning a re-registration
//   (MIGRATION-LESSONS §69).
const VERSION = 'v7';
const CACHE = `tend-shell-${VERSION}`;
const FONT_CACHE = 'tend-fonts';
const FONT_CSS = 'https://fonts.googleapis.com';
const FONT_FILES = 'https://fonts.gstatic.com';
const SHELL = [
  './',
  './index.html',
  './app.css',
  './manifest.webmanifest',
  './js/app.js',
  './js/config.js',
  './js/format.js',
  './js/model.js',
  './js/icons.js',
  './js/ui.js',
  './js/help.js',
  './js/research.js',
  './js/screens/portfolio.js',
  './js/screens/trades.js',
  './js/screens/activity.js',
  './js/screens/results.js',
  './js/screens/settings.js',
  './js/data/index.js',
  './js/data/sample.js',
  './js/data/sample-research.js',
  './js/data/sample-adapter.js',
  './js/data/supabase.js',
  './vendor/supabase-js-2.116.0.umd.js',
  './icon.svg',
  './favicon-32.png',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tend-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === FONT_CSS || url.origin === FONT_FILES) { e.respondWith(font(req, url.origin === FONT_FILES)); return; }
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? './index.html' : req, copy));
        }
        return res;
      })
      .catch(async () => {
        const c = await caches.open(CACHE);
        if (req.mode === 'navigate') return (await c.match('./index.html')) || Response.error();
        return (await c.match(req, { ignoreSearch: true })) || Response.error();
      }),
  );
});

async function font(req, cacheFirst) {
  const c = await caches.open(FONT_CACHE);
  if (cacheFirst) {
    const hit = await c.match(req);
    if (hit) return hit;
  }
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'cors') c.put(req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await c.match(req);
    if (hit) return hit;
    throw err;
  }
}
