// オフラインでも開けるように、アプリ本体をキャッシュする
const CACHE = 'shokudou-v5';
const FILES = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png',
  './dialogues.js', './gaster-romaji.js', './talk.js',
  './images/sans/normal.png', './images/sans/laugh.png', './images/sans/angry.png', './images/sans/awkward.png', './images/sans/smirk.png', './images/gaster/normal.png', './images/gaster/laugh.png', './images/gaster/angry.png', './images/gaster/awkward.png', './images/gaster/smirk.png', './images/gaster/sad.png', './sounds/voice_sans.mp3', './sounds/voice_gaster.mp3', './sounds/select.mp3'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// ネット優先、つながらないときはキャッシュ（更新がすぐ反映されるように）
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(cc => cc.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request))
  );
});
