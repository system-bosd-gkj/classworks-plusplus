/** 安全随机与加强随机熵源工具（参考 SecRandom 思路） */

function cryptoUint32() {
  const buf = new Uint32Array(1)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf)
  } else {
    buf[0] = Math.floor(Math.random() * 0xffffffff)
  }
  return buf[0]
}

/** 无偏均匀随机整数 [0, max) */
export function secureRandomInt(max) {
  if (!Number.isFinite(max) || max <= 0) return 0
  const limit = Math.floor(0x100000000 / max) * max
  let value = cryptoUint32()
  while (value >= limit) value = cryptoUint32()
  return value % max
}

/** 基于种子生成 PRNG（mulberry32） */
export function createSeededRng(seed) {
  let state = (Number(seed) || 0) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function randomIntWith(max, rng = null) {
  if (max <= 0) return 0
  if (typeof rng === 'function') return Math.floor(rng() * max) % max
  return secureRandomInt(max)
}

/** Fisher-Yates 洗牌 */
export function shuffleWith(list, rng = null) {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomIntWith(i + 1, rng)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function fetchWithTimeout(url, options = {}, timeout = 4500) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer))
}

async function fetchStockPrice() {
  try {
    const res = await fetchWithTimeout(
      'https://push2.eastmoney.com/api/qt/stock/get?secid=1.000001&fields=f43',
      { cache: 'no-store' },
    )
    if (!res.ok) return 0
    const data = await res.json()
    const raw = Number(data?.data?.f43)
    return Number.isFinite(raw) && raw > 0 ? raw / 100 : 0
  } catch {
    return 0
  }
}

async function fetchBingLatency() {
  try {
    const start = performance.now()
    await fetchWithTimeout(
      `https://www.bing.com/favicon.ico?_=${Date.now()}`,
      { mode: 'no-cors', cache: 'no-store' },
      4500,
    )
    return Math.round(performance.now() - start)
  } catch {
    return 0
  }
}

async function fetchWeatherEntropy() {
  try {
    let coords = null
    try {
      const raw = JSON.parse(localStorage.getItem('classworks-weather-coords-v1') || 'null')
      if (raw && Number.isFinite(Number(raw.lat)) && Number.isFinite(Number(raw.lon))) {
        coords = { lat: Number(raw.lat), lon: Number(raw.lon) }
      } else if (raw && Number.isFinite(Number(raw.latitude)) && Number.isFinite(Number(raw.longitude))) {
        coords = { lat: Number(raw.latitude), lon: Number(raw.longitude) }
      }
    } catch {
      coords = null
    }
    if (!coords) return 0
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}` +
      '&current=temperature_2m,relative_humidity_2m,pressure_msl,wind_speed_10m,wind_direction_10m'
    const res = await fetchWithTimeout(url, { cache: 'no-store' })
    if (!res.ok) return 0
    const data = await res.json()
    const cur = data?.current || {}
    const values = [
      cur.temperature_2m,
      cur.relative_humidity_2m,
      cur.pressure_msl,
      cur.wind_speed_10m,
      cur.wind_direction_10m,
    ].map(Number)
    if (!values.some((v) => Number.isFinite(v))) return 0
    return values.reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0)
  } catch {
    return 0
  }
}

/**
 * 获取加强随机种子：股票价格、Bing 延迟、天气等熵源加和。
 * 全部失败时抛出错误；单个失败按 0 计入。
 */
export async function collectEntropySeed() {
  const [stock, ping, weather] = await Promise.all([
    fetchStockPrice(),
    fetchBingLatency(),
    fetchWeatherEntropy(),
  ])
  const values = { stock, ping, weather }
  const gotAny = Object.values(values).some((v) => Number(v) > 0)
  if (!gotAny) {
    const error = new Error('未能获取任何随机熵源，请检查网络后重试')
    error.code = 'NO_ENTROPY'
    throw error
  }
  const sum = stock + ping + weather
  const noise = Array.from(cryptoUint32() ? [cryptoUint32(), cryptoUint32()] : [Math.random() * 0xffffffff])
  const mixed = `${Date.now()}|${performance.now()}|${sum}|${stock}|${ping}|${weather}|${noise.join(',')}`
  let hash = 2166136261
  for (let i = 0; i < mixed.length; i++) {
    hash ^= mixed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return { seed: hash >>> 0, values, sum }
}
