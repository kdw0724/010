// 앱 설치(홈 화면 추가)용 서비스 워커 — 매번 서버에 최신인지 확인(no-cache, 바뀐 게 없으면 304로 가볍게), 오프라인일 때만 캐시
const C = 'holo';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(C).then(k => k.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
