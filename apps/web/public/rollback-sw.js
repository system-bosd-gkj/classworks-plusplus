/**
 * 回退服务：从本地快照缓存提供指定版本的页面与资源。
 * 版本通过注册 URL 的 ?v= 传入，例如 /rollback-sw.js?v=20261207-1200
 */
const version = new URL(self.location.href).searchParams.get('v') || ''
const CACHE_NAME = `cw-snapshot-${version}`

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // 不拦截跨作用域之外的业务 API
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return

  // 回退模式下阻止旧页面重新注册最新版 Service Worker
  if (url.pathname.endsWith('/registerSW.js')) {
    event.respondWith(
      new Response('/* rollback mode: auto registration disabled */', {
        headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
      }),
    )
    return
  }
  if (url.pathname.endsWith('/sw.js')) {
    event.respondWith(new Response('', { status: 404 }))
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      if (request.mode === 'navigate') {
        const index =
          (await cache.match('index.html', { ignoreSearch: true })) ||
          (await cache.match('./index.html', { ignoreSearch: true })) ||
          (await cache.match(url.origin + url.pathname, { ignoreSearch: true })) ||
          (await cache.match('./', { ignoreSearch: true }))
        if (index) return index
      }
      const cached = await cache.match(request, { ignoreSearch: true })
      if (cached) return cached
      const byPath = await cache.match(url.pathname, { ignoreSearch: true })
      if (byPath) return byPath
      return fetch(request)
    })(),
  )
})
