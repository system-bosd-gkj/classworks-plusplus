/**
 * 网络时钟同步
 *
 * 浏览器无法直接使用 NTP（UDP 123），这里通过 HTTP/JSONP 获取网络时间，
 * 计算「网络时间 - 本机时间」的偏移量，并每 5 分钟校准一次。
 *
 * 优先使用阿里云/淘宝的时间接口（JSONP，不依赖 CORS），
 * 失败时回退到支持 CORS 的公共时间接口。
 * 完全离线时继续使用上一次同步的偏移量，从未同步过则使用系统时间。
 */

const OFFSET_KEY = 'classworks-clock-offset'
const SYNC_TIME_KEY = 'classworks-clock-synced-at'
const SYNC_INTERVAL = 5 * 60 * 1000 // 5 分钟
const RETRY_INTERVAL = 60 * 1000 // 同步失败后 1 分钟重试

let offset = readStoredOffset()
let lastSyncAt = readStoredSyncTime()
let started = false
let syncTimer = null
let retryTimer = null
let syncing = false

function readStoredOffset() {
  try {
    const raw = localStorage.getItem(OFFSET_KEY)
    const value = Number(raw)
    return Number.isFinite(value) ? value : 0
  } catch {
    return 0
  }
}

function readStoredSyncTime() {
  try {
    const value = Number(localStorage.getItem(SYNC_TIME_KEY))
    return Number.isFinite(value) ? value : 0
  } catch {
    return 0
  }
}

function storeOffset(value) {
  offset = value
  lastSyncAt = Date.now()
  try {
    localStorage.setItem(OFFSET_KEY, String(value))
    localStorage.setItem(SYNC_TIME_KEY, String(lastSyncAt))
  } catch {
    /* ignore storage errors */
  }
}

function jsonpRequest(url, timeout = 6000) {
  return new Promise((resolve, reject) => {
    const callbackName = `__cw_clock_${Date.now()}_${Math.floor(Math.random() * 100000)}`
    const script = document.createElement('script')
    let done = false

    const cleanup = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      try {
        delete window[callbackName]
      } catch {
        window[callbackName] = undefined
      }
      if (script.parentNode) script.parentNode.removeChild(script)
    }

    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('timeout'))
    }, timeout)

    window[callbackName] = (data) => {
      cleanup()
      resolve(data)
    }

    script.onerror = () => {
      cleanup()
      reject(new Error('script error'))
    }

    const sep = url.includes('?') ? '&' : '?'
    script.src = `${url}${sep}callback=${callbackName}&type=jsonp&_=${Date.now()}`
    document.head.appendChild(script)
  })
}

async function fetchJson(url, timeout = 6000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

// 阿里云 / 淘宝时间接口（JSONP）
async function fetchAliyunTime() {
  const startedAt = performance.now()
  const startEpoch = Date.now()
  const data = await jsonpRequest('https://acs.m.taobao.com/gw/mtop.common.getTimestamp/')
  const endEpoch = Date.now()
  const t = Number(data?.data?.t)
  if (!Number.isFinite(t) || t <= 0) throw new Error('invalid aliyun timestamp')
  return { serverMs: t, startEpoch, endEpoch, startedAt, endedAt: performance.now() }
}

// 公共 CORS 时间接口回退
async function fetchTimeApiTime() {
  const startedAt = performance.now()
  const startEpoch = Date.now()
  const data = await fetchJson('https://timeapi.io/api/Time/current/zone?timeZone=Asia/Shanghai')
  const endEpoch = Date.now()
  if (!data || !data.year) throw new Error('invalid timeapi response')
  // timeapi.io 返回的是上海本地时间，换算成本地时间戳
  const serverMs = Date.UTC(
    data.year,
    (data.month || 1) - 1,
    data.day || 1,
    data.hour || 0,
    data.minute || 0,
    data.seconds || 0,
    data.milliSeconds || 0,
  ) - 8 * 3600 * 1000
  return { serverMs, startEpoch, endEpoch, startedAt, endedAt: performance.now() }
}

async function fetchWorldTimeApiTime() {
  const startEpoch = Date.now()
  const data = await fetchJson('https://worldtimeapi.org/api/timezone/Asia/Shanghai')
  const endEpoch = Date.now()
  const unixtime = Number(data?.unixtime)
  if (!Number.isFinite(unixtime)) throw new Error('invalid worldtime response')
  return { serverMs: unixtime * 1000, startEpoch, endEpoch }
}

function calculateOffset(result) {
  const rtt = Math.max(0, result.endEpoch - result.startEpoch)
  // 服务器时间对应请求往返的中间时刻
  const localMid = result.startEpoch + rtt / 2
  return result.serverMs - localMid
}

async function syncOnce() {
  if (syncing) return
  syncing = true
  try {
    const providers = [fetchAliyunTime, fetchTimeApiTime, fetchWorldTimeApiTime]
    let lastError = null
    for (const provider of providers) {
      try {
        const result = await provider()
        storeOffset(calculateOffset(result))
        return true
      } catch (error) {
        lastError = error
      }
    }
    throw lastError || new Error('clock sync failed')
  } finally {
    syncing = false
  }
}

function scheduleSync(delay = SYNC_INTERVAL) {
  if (syncTimer) clearTimeout(syncTimer)
  syncTimer = setTimeout(async () => {
    const ok = await syncOnce().catch(() => false)
    scheduleSync(ok ? SYNC_INTERVAL : RETRY_INTERVAL)
  }, delay)
}

/**
 * 启动（幂等）网络时间同步
 */
export function ensureTimeSync() {
  if (started) return
  started = true
  syncOnce()
    .catch(() => false)
    .then((ok) => {
      scheduleSync(ok ? SYNC_INTERVAL : RETRY_INTERVAL)
    })
}

/**
 * 获取同步后的当前时间
 */
export function getSyncedNow() {
  return new Date(Date.now() + offset)
}

/**
 * 获取当前时间偏移与同步状态
 */
export function getTimeSyncState() {
  return {
    offset,
    lastSyncAt,
    synced: lastSyncAt > 0,
  }
}

/**
 * 立即强制同步一次
 */
export function syncTimeNow() {
  return syncOnce().catch(() => false)
}
