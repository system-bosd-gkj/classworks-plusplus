/**
 * 轻量联网探测：用 PING 首页图标的方式判断是否可访问外网，
 * 结果缓存 30 秒，避免一言卡片每次换句都发请求。
 */
let cachedAt = 0
let cachedOnline = true

export function isNavigatorOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

async function pingOnce(timeout) {
  if (typeof fetch !== 'function') return true
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    await fetch(`https://www.baidu.com/favicon.ico?_=${Date.now()}`, {
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    })
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export async function checkOnline(timeout = 2500) {
  if (isNavigatorOffline()) return false
  const now = Date.now()
  if (now - cachedAt < 30 * 1000) return cachedOnline
  cachedOnline = await pingOnce(timeout)
  cachedAt = now
  return cachedOnline
}
