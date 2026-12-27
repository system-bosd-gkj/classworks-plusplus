/**
 * PWA 版本历史、更新与回退
 * 通过 CacheStorage 保存当前版本快照，回退时由 rollback-sw.js 提供旧版本资源。
 */

const HISTORY_KEY = 'classworks-pwa-history-v1'
const ROLLBACK_KEY = 'classworks-rollback-version'
const LTS_KEY = 'classworks-lts-version'
const MAX_VERSIONS = 5
const MIN_SNAPSHOT_KEYS = 3

const BASE_URL = ((import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/?$/, '/')

function appUrl(path) {
  if (typeof window === 'undefined') return path
  return new URL(path.replace(/^\//, ''), window.location.origin + BASE_URL).href
}

export const APP_VERSION =
  typeof __CW_VERSION__ !== 'undefined' && __CW_VERSION__
    ? __CW_VERSION__
    : 'dev'

export const LATEST_CHANGELOG = [
  'Beta-6：修复科目与“点击添加作业”未使用主题字体、时间/一言/课程表/顶栏透明度不统一',
  '修复过去作业查看时隐藏工具栏按钮消失、复制到今天按钮在经典主题不可见，并改为管理时显示',
  '模板包含多部分时，点击作业本可在下方弹窗选择具体部分',
  '修复进入全屏后按钮仍显示“全屏”、长按时间卡片无菜单与轻微手抖取消长按的问题',
  '随机点名支持排除学号与加强随机（联网获取股票、Bing 延迟、天气等熵源）',
  '导入 UAF、导出 UAF/PNG/TXT/CSV/RTF/JPEG 合并为「导入/导出」菜单',
  '字号上限限制为 34px，避免文字超出卡片；节能模式移至「主题」菜单；更新后自动弹出更新日志，可在设置→显示中重新启用',
  '一言支持上传小于 10MB 的自定义 TXT 源（云同步），并可调整各类来源显示权重',
]

// 历史归档版本：只用于在版本列表中展示与对照，本机没有快照时不可回退
const ARCHIVED_VERSIONS = [
  {
    version: '2026-12-06',
    title: '昨天版本',
    date: '2026-12-06T12:00:00+08:00',
    archived: true,
    changelog: ['历史归档版本（12 月 6 日）', '仅保留版本记录，不包含本机资源快照'],
  },
  {
    version: '2026-12-05',
    title: '前天版本',
    date: '2026-12-05T12:00:00+08:00',
    archived: true,
    changelog: ['历史归档版本（12 月 5 日）', '仅保留版本记录，不包含本机资源快照'],
  },
  {
    version: 'classworks-original',
    title: 'Classworks 原版',
    date: '',
    archived: true,
    changelog: ['初代 Classworks 作业板', '仅保留版本记录，不包含本机资源快照'],
  },
]

function readHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function writeHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_VERSIONS)))
  } catch {
    /* ignore */
  }
}

export function getVersionHistory() {
  const real = readHistory()
  const versions = new Set(real.map((item) => item.version))
  const archived = ARCHIVED_VERSIONS.filter((item) => !versions.has(item.version))
  return [...real, ...archived]
}

export function isRollbackMode() {
  try {
    return !!localStorage.getItem(ROLLBACK_KEY)
  } catch {
    return false
  }
}

/** 当前 LTS 版本号（没有则为空） */
export function getLtsVersion() {
  try {
    return localStorage.getItem(LTS_KEY) || ''
  } catch {
    return ''
  }
}

/** 将某个版本标记为 LTS；LTS 快照不会被自动清理 */
export function setLtsVersion(version = APP_VERSION) {
  try {
    localStorage.setItem(LTS_KEY, version)
    return version
  } catch {
    return ''
  }
}

export function getRollbackVersion() {
  try {
    return localStorage.getItem(ROLLBACK_KEY) || ''
  } catch {
    return ''
  }
}

/** 记录当前版本到历史，并尽量保存一份资源快照 */
export async function recordCurrentVersion() {
  // 回退状态下不要用旧页面覆盖当前版本记录
  if (isRollbackMode()) return getVersionHistory()

  const list = readHistory()
  if (!list.length || list[0].version !== APP_VERSION) {
    list.unshift({
      version: APP_VERSION,
      date: new Date().toISOString(),
      changelog: LATEST_CHANGELOG,
    })
    writeHistory(list)
    // 清理超出上限的快照
    const keep = new Set(list.slice(0, MAX_VERSIONS).map((item) => item.version))
    // LTS 快照永久保留，不参与数量清理
    const lts = getLtsVersion()
    if (lts) keep.add(lts)
    await cleanupSnapshots(keep)
  }
  await snapshotWithRetry()
  // 静默创建 LTS 快照：LTS 版本进入时自动标记为 LTS 并永久保留
  if (await hasSnapshot(APP_VERSION)) {
    if (/lts/i.test(APP_VERSION) && getLtsVersion() !== APP_VERSION) {
      setLtsVersion(APP_VERSION)
    } else if (!getLtsVersion()) {
      setLtsVersion(APP_VERSION)
    }
  }
  return getVersionHistory()
}

async function cleanupSnapshots(keep) {
  if (typeof caches === 'undefined') return
  try {
    const names = await caches.keys()
    await Promise.all(
      names
        .filter((name) => name.startsWith('cw-snapshot-'))
        .filter((name) => !keep.has(name.replace('cw-snapshot-', '')))
        .map((name) => caches.delete(name)),
    )
  } catch {
    /* ignore */
  }
}

async function waitForServiceWorkerReady(timeout = 5000) {
  if (!('serviceWorker' in navigator)) return
  try {
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(resolve, timeout)),
    ])
  } catch {
    /* ignore */
  }
}

async function snapshotWithRetry() {
  // 首次安装时 Workbox 预缓存可能还没写入，重试几次确保快照完整
  const delays = [0, 1200, 3000]
  for (const delay of delays) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
    await snapshotCurrentVersion()
    if (await hasSnapshot(APP_VERSION)) return
  }
}

async function snapshotCurrentVersion() {
  if (typeof caches === 'undefined' || !('serviceWorker' in navigator)) return
  const target = `cw-snapshot-${APP_VERSION}`
  try {
    await waitForServiceWorkerReady()
    const existing = await caches.open(target)
    const keys = await existing.keys()
    const indexUrl = appUrl('index.html')
    const hasIndex = !!(await existing.match(indexUrl, { ignoreSearch: true }))
    // 已有完整快照则跳过；只有残缺快照时重建
    if (keys.length >= MIN_SNAPSHOT_KEYS && hasIndex) return
    if (keys.length) await caches.delete(target)

    const cache = await caches.open(target)
    const names = await caches.keys()
    const sources = names.filter(
      (name) =>
        name !== target &&
        (name.includes('precache') || name === 'assets-cache' || name === 'pwa-cache'),
    )
    for (const name of sources) {
      const source = await caches.open(name)
      const requests = await source.keys()
      for (const request of requests) {
        const response = await source.match(request)
        if (response) await cache.put(request, response)
      }
    }

    // 额外保存一份当前 index.html，保证回退后一定能进入页面
    try {
      const response = await fetch(indexUrl, { cache: 'no-store' })
      if (response.ok) {
        const clone = response.clone()
        await cache.put(indexUrl, response)
        await cache.put('./index.html', clone)
      }
    } catch {
      /* 离线时忽略，预缓存中通常已有 index.html */
    }
  } catch {
    /* 快照失败不影响正常使用 */
  }
}

export async function hasSnapshot(version) {
  if (typeof caches === 'undefined') return false
  try {
    if (!(await caches.has(`cw-snapshot-${version}`))) return false
    const cache = await caches.open(`cw-snapshot-${version}`)
    const keys = await cache.keys()
    if (keys.length < MIN_SNAPSHOT_KEYS) return false
    const indexUrl = appUrl('index.html')
    return !!(
      (await cache.match('index.html', { ignoreSearch: true })) ||
      (await cache.match(indexUrl, { ignoreSearch: true })) ||
      (await cache.match('./index.html', { ignoreSearch: true }))
    )
  } catch {
    return false
  }
}

export function isPwaStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  )
}

/** 检查并应用最新版本 */
export async function applyUpdate() {
  if (isRollbackMode()) {
    return { ok: false, message: '当前处于回退状态，请先点击「恢复最新版本」' }
  }
  if (!('serviceWorker' in navigator)) return { ok: false, message: '当前环境不支持 Service Worker' }
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) return { ok: false, message: '尚未注册 Service Worker（请使用 PWA 或刷新页面）' }
  await registration.update()
  const waiting = registration.waiting
  if (waiting) {
    waiting.postMessage({ type: 'SKIP_WAITING' })
    setTimeout(() => window.location.reload(), 300)
    return { ok: true, message: '正在更新…' }
  }
  const installing = registration.installing
  if (installing) {
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' })
        setTimeout(() => window.location.reload(), 300)
      }
    })
    return { ok: true, message: '发现新版本，正在下载…' }
  }
  return { ok: true, message: '当前已是最新版本' }
}

/** 回退到指定版本的本地快照 */
export async function rollbackTo(version) {
  if (!('serviceWorker' in navigator)) return { ok: false, message: '当前环境不支持 Service Worker' }
  if (!(await hasSnapshot(version))) {
    return { ok: false, message: '没有找到该版本的本地快照（旧版本需运行过一次并完成缓存）' }
  }
  try {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(registrations.map((registration) => registration.unregister()))
    // 标记回退状态：main.js 与旧页面的自动注册会被跳过
    localStorage.setItem(ROLLBACK_KEY, version)
    const registration = await navigator.serviceWorker.register(
      `${appUrl('rollback-sw.js')}?v=${encodeURIComponent(version)}`,
      { scope: BASE_URL },
    )
    await navigator.serviceWorker.ready
    await new Promise((resolve) => {
      if (registration.active) return resolve()
      const timer = setTimeout(resolve, 3000)
      registration.addEventListener('updatefound', () => {
        clearTimeout(timer)
        resolve()
      })
    })
    setTimeout(() => window.location.reload(), 200)
    return { ok: true, message: `正在回退到 ${version}…` }
  } catch (error) {
    return { ok: false, message: error.message || '回退失败' }
  }
}

/** 退出回退状态，恢复最新版本 */
export async function restoreLatest() {
  if (!('serviceWorker' in navigator)) return { ok: false, message: '当前环境不支持 Service Worker' }
  try {
    localStorage.removeItem(ROLLBACK_KEY)
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(registrations.map((registration) => registration.unregister()))
    setTimeout(() => window.location.reload(), 200)
    return { ok: true, message: '正在恢复最新版本…' }
  } catch (error) {
    return { ok: false, message: error.message || '恢复失败' }
  }
}

// ---- GitHub 历史版本（经公益镜像加速） ----
export const GITHUB_REPO = 'system-bosd-gkj/classworks-plusplus'
const GITHUB_API = `https://api.github.com/repos/${GITHUB_REPO}/releases`

/**
 * 公益 GitHub 加速镜像列表（prefix 为空表示直连）。
 * 启动时会并发探测延迟，自动使用最快的镜像下载历史版本安装包。
 */
export const GITHUB_MIRRORS = [
  { name: '直连 GitHub', prefix: '' },
  { name: 'ghfast', prefix: 'https://ghfast.top/' },
  { name: 'gh-proxy', prefix: 'https://gh-proxy.com/' },
  { name: 'ghproxy.net', prefix: 'https://ghproxy.net/' },
  { name: 'ghproxy.cc', prefix: 'https://ghproxy.cc/' },
  { name: 'gh.llkk.cc', prefix: 'https://gh.llkk.cc/' },
  { name: 'moeyy', prefix: 'https://github.moeyy.xyz/' },
  { name: 'ghps.cc', prefix: 'https://ghps.cc/' },
  { name: 'gitproxy.click', prefix: 'https://gitproxy.click/' },
  { name: 'gh-proxy.net', prefix: 'https://gh-proxy.net/' },
  { name: 'gitmirror', prefix: 'https://hub.gitmirror.com/' },
  { name: 'gh.api.99988866', prefix: 'https://gh.api.99988866.xyz/' },
  { name: 'ghproxy.1888866', prefix: 'https://ghproxy.1888866.xyz/' },
  { name: 'gh.6yit', prefix: 'https://gh.6yit.com/' },
  { name: 'moran233', prefix: 'https://cdn.moran233.xyz/' },
  { name: 'gh.jiasu.in', prefix: 'https://gh.jiasu.in/' },
  { name: 'imciel', prefix: 'https://ghproxy.imciel.com/' },
  { name: 'cooluc', prefix: 'https://gh.cooluc.com/' },
  { name: 'ygxz', prefix: 'https://gh-proxy.ygxz.in/' },
  { name: 'homeboyc', prefix: 'https://ghproxy.homeboyc.cn/' },
  { name: 'ghproxy.monkeyray', prefix: 'https://ghproxy.monkeyray.net/' },
]

const MIRROR_SPEED_KEY = 'classworks-mirror-speed-v1'
const MIRROR_SPEED_TTL = 10 * 60 * 1000
const MIRROR_PROBE_URL = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/package.json`

let mirrorSpeedCache = null

function readMirrorSpeedCache() {
  if (mirrorSpeedCache) return mirrorSpeedCache
  try {
    const raw = localStorage.getItem(MIRROR_SPEED_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (parsed && Date.now() - parsed.time < MIRROR_SPEED_TTL && Array.isArray(parsed.list)) {
      mirrorSpeedCache = parsed
      return parsed
    }
  } catch {
    /* ignore */
  }
  return null
}

function writeMirrorSpeedCache(list) {
  mirrorSpeedCache = { time: Date.now(), list }
  try {
    localStorage.setItem(MIRROR_SPEED_KEY, JSON.stringify(mirrorSpeedCache))
  } catch {
    /* ignore */
  }
}

/** 单个镜像的延迟（毫秒），失败返回 null */
async function probeMirror(mirror, timeout = 5000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  const started = performance.now()
  try {
    const response = await fetch(mirror.prefix + MIRROR_PROBE_URL, {
      cache: 'no-store',
      signal: controller.signal,
    })
    const latency = Math.round(performance.now() - started)
    if (!response.ok) return null
    // 部分镜像会返回 200 的 HTML 错误页，用内容长度做一次粗筛
    await response.text()
    return latency
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 并发测速所有镜像，返回按延迟升序排列的结果。
 * @param {boolean} force 是否忽略缓存重新测速
 */
export async function testMirrorLatency(force = false) {
  if (!force) {
    const cached = readMirrorSpeedCache()
    if (cached && cached.list.length) return cached.list
  }
  const results = await Promise.all(
    GITHUB_MIRRORS.map(async (mirror) => {
      const latency = await probeMirror(mirror)
      return { ...mirror, latency }
    }),
  )
  // 可用的按延迟排序，不可用的放最后（仍作为兜底尝试）
  const list = results.sort((a, b) => {
    if (a.latency == null && b.latency == null) return 0
    if (a.latency == null) return 1
    if (b.latency == null) return -1
    return a.latency - b.latency
  })
  writeMirrorSpeedCache(list)
  return list
}

/** 最快的可用镜像（用于界面展示） */
export async function getFastestMirror(force = false) {
  const list = await testMirrorLatency(force)
  return list.find((item) => item.latency != null) || null
}

async function fetchWithMirror(url, options = {}) {
  const list = await testMirrorLatency()
  let lastError = null
  for (const mirror of list) {
    try {
      const response = await fetch(mirror.prefix + url, options)
      if (response.ok) return { response, mirror }
      lastError = new Error(`HTTP ${response.status}`)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError || new Error('网络请求失败')
}

/** 读取 GitHub Release 列表（含安装包信息） */
export async function fetchGithubReleases() {
  const { response } = await fetchWithMirror(GITHUB_API, {
    headers: { Accept: 'application/vnd.github+json' },
  })
  const list = await response.json()
  if (!Array.isArray(list)) throw new Error('GitHub 返回数据格式异常')
  return list.map((release) => {
    const asset = (release.assets || []).find((item) => /\.zip$/i.test(item.name || ''))
    return {
      version: release.tag_name,
      title: release.name || release.tag_name,
      date: release.published_at,
      prerelease: Boolean(release.prerelease),
      changelog: String(release.body || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 6),
      asset: asset
        ? { name: asset.name, url: asset.browser_download_url, size: asset.size }
        : null,
    }
  })
}

async function inflateRaw(bytes) {
  const Decompressor = globalThis.DecompressionStream
  if (typeof Decompressor === 'undefined') {
    throw new Error('当前浏览器不支持解压安装包')
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new Decompressor('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** 把 zip 安装包写入版本快照缓存，供 rollback-sw.js 使用 */
async function writeZipToSnapshot(version, buffer) {
  if (typeof caches === 'undefined') throw new Error('当前环境不支持缓存')
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  let eocd = -1
  const minOffset = Math.max(0, bytes.length - 66000)
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('安装包不是有效的 ZIP 文件')

  const count = view.getUint16(eocd + 10, true)
  const cdOffset = view.getUint32(eocd + 16, true)
  const decoder = new TextDecoder()
  const cacheName = `cw-snapshot-${version}`
  if (await caches.has(cacheName)) await caches.delete(cacheName)
  const cache = await caches.open(cacheName)

  let pointer = cdOffset
  let foundIndex = false
  for (let i = 0; i < count; i++) {
    if (view.getUint32(pointer, true) !== 0x02014b50) break
    const method = view.getUint16(pointer + 10, true)
    const compressedSize = view.getUint32(pointer + 20, true)
    const nameLength = view.getUint16(pointer + 28, true)
    const extraLength = view.getUint16(pointer + 30, true)
    const commentLength = view.getUint16(pointer + 32, true)
    const localOffset = view.getUint32(pointer + 42, true)
    const name = decoder.decode(bytes.subarray(pointer + 46, pointer + 46 + nameLength))
    pointer += 46 + nameLength + extraLength + commentLength
    if (name.endsWith('/')) continue

    const localNameLength = view.getUint16(localOffset + 26, true)
    const localExtraLength = view.getUint16(localOffset + 28, true)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    const raw = bytes.subarray(dataStart, dataStart + compressedSize)
    let content
    if (method === 0) content = raw
    else if (method === 8) content = await inflateRaw(raw)
    else continue

    const path = name.replace(/^\.\//, '')
    const target = new URL(path, window.location.origin + BASE_URL).href
    await cache.put(new Request(target), new Response(content))
    if (path === 'index.html' || path.endsWith('/index.html')) foundIndex = true
  }

  if (!foundIndex) {
    const fallback = await cache.match(appUrl('index.html'), { ignoreSearch: true })
    if (!fallback) throw new Error('安装包缺少 index.html')
  }
  const index = await cache.match(appUrl('index.html'), { ignoreSearch: true })
  if (index) {
    await cache.put('index.html', index.clone())
    await cache.put('./index.html', index.clone())
  }
  return cacheName
}

/** 通过 GitHub Release 安装包下载指定版本，生成可回退的本地快照 */
export async function downloadReleaseSnapshot(release) {
  if (!release?.asset?.url) {
    return { ok: false, message: '该版本没有提供 ZIP 安装包，无法下载' }
  }
  try {
    const { response, mirror } = await fetchWithMirror(release.asset.url)
    const buffer = await response.arrayBuffer()
    await writeZipToSnapshot(release.version, buffer)
    const via = mirror?.name ? `（经 ${mirror.name} 镜像）` : '（直连）'
    return { ok: true, message: `已下载 ${release.version}${via}，可点击「回退」应用` }
  } catch (error) {
    return { ok: false, message: error.message || '下载安装包失败' }
  }
}
