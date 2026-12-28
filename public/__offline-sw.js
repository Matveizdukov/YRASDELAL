// PERF-TEMP: эмуляция offline для запросов к Supabase (аналог DevTools → offline).
// Файл удаляется после проверки; по умолчанию весь трафик проходит без изменений.
let offline = false
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'offline') offline = !!e.data.value
})
self.addEventListener('fetch', (e) => {
  if (offline && e.request.url.includes('supabase.co')) {
    e.respondWith(Response.error())
  }
})
