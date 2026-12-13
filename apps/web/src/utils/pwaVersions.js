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
  '作业编辑新增「作业属性」面板：作业本 / 上交时间 / 课代表一键追加',
  '新增课程表：默认课表、编辑、CSES 导入导出、ClassIsland 2 导入',
  '顶部新增 ClassIsland 风格课程表浮窗（天气 / 倒计时 / 时钟）',
  '主页新增「换课」，可仅调整当天课程',
  '作业上交时间提醒：上课中红框，课程结束红色删除线',
  '新增 Fluent Design 3 主题',
  'PWA 支持版本查看、一键更新与回退旧版本',
  '新增紧凑模式、PWA 启动缓存、一言离线缓存',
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
  // 静默创建 LTS：首次运行时把当前版本标记为 LTS，并保留其快照
  if (!getLtsVersion() && (await hasSnapshot(APP_VERSION))) {
    setLtsVersion(APP_VERSION)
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
