/* 离线缓存：先走网络（保证和网站内容同步），网络不通时用上次缓存的版本 */
const CACHE = 'tothetop-v6';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'assets/style.css', 'assets/theme.css', 'content/ielts.md', 'assets/tex.js', 'assets/md.js', 'assets/mindmap.js',
  'assets/viz.js', 'assets/viz2.js', 'assets/figs.js', 'assets/words.js', 'assets/files.js', 'content/links.md', 'assets/app.js', 'assets/icon-192.png', 'content/words.md', 'content/site.json', 'content/algos.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.url.endsWith('.apk')) return;            // 安装包不进缓存
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(req, { cache: 'no-cache' });
      if (r.ok) c.put(req, r.clone());
      return r;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') { const home = await c.match('./') || await c.match('index.html'); if (home) return home; }
      throw err;
    }
  })());
});
