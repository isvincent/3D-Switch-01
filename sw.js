/* =========================================================
   Service Worker — 離線快取
   - 本站檔案：Stale-While-Revalidate（先用快取、背景更新）
   - CDN 函式庫（網址含版本號、不會變動）：Cache-First
   - 頁面導覽：Network-First，離線時回傳快取的 index.html
   更新程式後請修改 VERSION，使用者會看到「有新版本」提示。
   ========================================================= */
const VERSION = 'v1.0.0';
const SHELL_CACHE = `switch3d-shell-${VERSION}`;
const CDN_CACHE = `switch3d-cdn-${VERSION}`;

const SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/voice.js',
  './js/pwa.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
];

const CDN = [
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/renderers/CSS2DRenderer.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/environments/RoomEnvironment.js',
  'https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/tone/14.7.77/Tone.js',
];
const CDN_HOSTS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await shell.addAll(SHELL);
    // CDN 個別快取，任何一個失敗都不影響安裝
    const cdn = await caches.open(CDN_CACHE);
    await Promise.all(CDN.map(url => cdn.add(new Request(url, { mode: 'cors' })).catch(() => { })));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = [SHELL_CACHE, CDN_CACHE];
    for (const k of await caches.keys()) if (k.startsWith('switch3d-') && !keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1) 頁面導覽：網路優先，離線回退
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const c = await caches.open(SHELL_CACHE); c.put('./index.html', res.clone());
        return res;
      } catch {
        return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // 2) CDN：快取優先
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req, { ignoreVary: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') (await caches.open(CDN_CACHE)).put(req, res.clone());
        return res;
      } catch { return Response.error(); }
    })());
    return;
  }

  // 3) 本站資源：先回快取，背景更新
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const hit = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await net) || Response.error();
    })());
  }
});
