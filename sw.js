// 앱 설치(홈 화면 추가)용 서비스 워커 — 항상 최신 버전을 받도록 네트워크 우선, 오프라인일 때만 캐시
const C = 'holo';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(C).then(k => k.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
