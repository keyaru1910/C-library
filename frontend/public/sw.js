// Service Worker tối giản hỗ trợ cài đặt PWA (không cache dữ liệu API động)
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})
