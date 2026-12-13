// WinOS offline shell: network first, falling back to the cached copy when offline.
const CACHE = 'winos-shell-v3';
const SHELL = ['index.html', 'icons.js', 'kernel.js', 'apps.js', 'emulator.js', 'media.js',
  'shell.js', 'system.js', 'features.js', 'suite.js', 'cast.js', 'polish.js',
  'update102.js', 'ui2.js', 'profiles.js', 'gaming.js', 'setup2.js', 'winui.js', 'updnotify.js', 'embed.js', 'zipper.js', 'explorer-plus.js', 'winos-plus.js', 'revamp.js'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL.map(p => new Request(p, { cache: 'reload' }))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone())).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('index.html')))
  );
});
