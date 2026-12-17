/**
 * Cache Manager — 带 TTL 的缓存管理器
 *
 * 封装 IndexedDB 缓存读写 + 过期逻辑。
 * 缓存条目格式: { data, meta, cacheTimestamp, cacheTTL }
 * 存储在 ClassworksDB 的 kv store 中，key 前缀为 _cache:
 */

import { openDB } from 'idb'
import { createEmptyMeta } from './crdtEngine'
import { getSetting } from './settings'

// Cache key prefix (与旧代码保持一致)
const CACHE_PREFIX = '_cache:'

// 数据库信息
const DB_NAME = 'ClassworksDB'

// 默认 TTL 天数（可在设置中修改）
const DEFAULT_RETENTION_DAYS = 10

function getRetentionMs() {
  const days = Number(getSetting('storage.retentionDays'))
  const safeDays = Number.isFinite(days) && days > 0 ? days : DEFAULT_RETENTION_DAYS
  return safeDays * 24 * 60 * 60 * 1000
}

/**
 * TTL 配置 — 按 key 模式匹配
 * 顺序匹配，第一个命中的生效
 * 通配符 * 匹配任意字符
 */
const TTL_CONFIG = [{ pattern: '*', ttl: 0 }]

// --- 内部辅助 ---

/**
 * 初始化数据库连接
 */
async function getDB() {
  return openDB(DB_NAME, undefined, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv')
      }
      if (!db.objectStoreNames.contains('system')) {
        db.createObjectStore('system')
      }
      if (!db.objectStoreNames.contains('syncQueue')) {
        db.createObjectStore('syncQueue')
      }
    },
  })
}

/**
 * 简单 glob 匹配 (* 匹配任意字符)
 * @param {string} pattern
 * @param {string} str
 * @returns {boolean}
 */
function globMatch(pattern, str) {
  const regexStr = '^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'
  return new RegExp(regexStr).test(str)
}

/**
 * 判断缓存条目是否为旧格式 (无 meta 字段)
 * @param {*} entry
 * @returns {boolean}
 */
function isLegacyEntry(entry) {
  return entry && typeof entry === 'object' && !('meta' in entry) && !('cacheTimestamp' in entry)
}

/**
 * 判断缓存条目是否为新格式
 * @param {*} entry
 * @returns {boolean}
 */
function isNewFormatEntry(entry) {
  return entry && typeof entry === 'object' && 'meta' in entry && 'cacheTimestamp' in entry
}

// --- 导出 API ---

/**
 * 根据 key 匹配 TTL 配置
 * @param {string} key — 数据 key (不含 _cache: 前缀)
 * @returns {number} TTL 毫秒数
 */
export function getTTLForKey(key) {
  const retention = getRetentionMs()
  for (const { pattern, ttl } of TTL_CONFIG) {
    if (globMatch(pattern, key)) {
      return ttl > 0 ? ttl : retention
    }
  }
  return retention
}

/**
 * 读取缓存条目
 * - 过期则自动删除并返回 null
 * - 旧格式自动迁移到新格式
 *
 * @param {string} key — 数据 key (不含前缀)
 * @returns {Promise<{ data: *, meta: Object }|null>}
 */
export async function getCacheEntry(key) {
  try {
    const db = await getDB()
    const cacheKey = CACHE_PREFIX + key
    const raw = await db.get('kv', cacheKey)

    if (!raw) return null

    // 尝试解析 JSON
    let entry
    try {
      entry = typeof raw === 'string' ? JSON.parse(raw) : raw
    } catch {
      return null
    }

    // 旧格式迁移
    if (isLegacyEntry(entry)) {
      const deviceId = getSetting('device.uuid') || 'unknown'
      const meta = createEmptyMeta(deviceId)
      meta.ts = Date.now()
      meta.lastSyncedData = entry

      const migrated = {
        data: entry,
        meta,
        cacheTimestamp: Date.now(),
        cacheTTL: getTTLForKey(key),
      }

      // 写回迁移后的格式
      await db.put('kv', JSON.stringify(migrated), cacheKey)
      return { data: migrated.data, meta: migrated.meta }
    }

    // 新格式 — 检查是否过期
    if (isNewFormatEntry(entry)) {
      const age = Date.now() - entry.cacheTimestamp
      if (age > entry.cacheTTL) {
        // 过期，删除
        await db.delete('kv', cacheKey)
        return null
      }
      return { data: entry.data, meta: entry.meta }
    }

    return null
  } catch (error) {
    console.warn('cacheManager.getCacheEntry 失败:', error)
    return null
  }
}

/**
 * 写入缓存条目
 * 配额不足时先按体积清理旧条目并重试一次，避免直接丢数据。
 * @param {string} key — 数据 key (不含前缀)
 * @param {*} data — 用户数据
 * @param {Object} meta — CRDT metadata
 * @returns {Promise<boolean>}
 */
export async function setCacheEntry(key, data, meta) {
  const cacheKey = CACHE_PREFIX + key
  let payload
  try {
    payload = JSON.stringify({
      data,
      meta,
      cacheTimestamp: Date.now(),
      cacheTTL: getTTLForKey(key),
    })
  } catch (error) {
    console.warn('cacheManager.setCacheEntry 序列化失败:', error)
    return false
  }

  const db = await getDB().catch(() => null)
  if (!db) return false

  try {
    await db.put('kv', payload, cacheKey)
    return true
  } catch (error) {
    const isQuota = /quota/i.test(`${error?.name || ''}${error?.message || ''}`)
    if (!isQuota) {
      console.warn('cacheManager.setCacheEntry 失败:', error)
      return false
    }
    try {
      await cleanupBySize()
      await db.put('kv', payload, cacheKey)
      return true
    } catch (retryError) {
      console.warn('cacheManager.setCacheEntry 配额清理后仍失败:', retryError)
      return false
    }
  }
}

/**
 * 删除缓存条目
 * @param {string} key — 数据 key (不含前缀)
 * @returns {Promise<boolean>}
 */
export async function deleteCacheEntry(key) {
  try {
    const db = await getDB()
    await db.delete('kv', CACHE_PREFIX + key)
    return true
  } catch (error) {
    console.warn('cacheManager.deleteCacheEntry 失败:', error)
    return false
  }
}

/**
 * 检查缓存是否未过期
 * @param {string} key — 数据 key (不含前缀)
 * @returns {Promise<boolean>}
 */
export async function isCacheFresh(key) {
  try {
    const db = await getDB()
    const raw = await db.get('kv', CACHE_PREFIX + key)
    if (!raw) return false

    let entry
    try {
      entry = typeof raw === 'string' ? JSON.parse(raw) : raw
    } catch {
      return false
    }

    if (!isNewFormatEntry(entry)) return false

    return Date.now() - entry.cacheTimestamp <= entry.cacheTTL
  } catch {
    return false
  }
}

/**
 * 清理所有过期的 _cache: 条目
 * - 每条缓存以自己的 cacheTTL 为准（旧格式用全局保留天数兜底）
 * - 旧格式条目在清理时顺便迁移，避免永远没有时间戳、无法过期
 * @returns {Promise<number>} 删除的条目数
 */
export async function cleanupExpiredEntries() {
  if (getSetting('storage.autoCleanEnabled') === false) return 0
  let cleaned = 0
  try {
    const db = await getDB()
    const tx = db.transaction('kv', 'readwrite')
    const store = tx.objectStore('kv')
    const allKeys = await store.getAllKeys()
    const allValues = await store.getAll()
    const now = Date.now()
    const fallbackTTL = getRetentionMs()

    allKeys.forEach((storeKey, index) => {
      if (!String(storeKey).startsWith(CACHE_PREFIX)) return
      const raw = allValues[index]
      if (raw == null) return

      let entry
      try {
        entry = typeof raw === 'string' ? JSON.parse(raw) : raw
      } catch {
        // 损坏的缓存直接删掉
        store.delete(storeKey)
        cleaned++
        return
      }

      if (!isNewFormatEntry(entry)) {
        // 旧格式：补写时间戳，让它在下一轮可以正常过期
        const meta = createEmptyMeta(getSetting('device.uuid') || 'unknown')
        meta.ts = now
        meta.lastSyncedData = entry
        store.put(
          JSON.stringify({
            data: entry,
            meta,
            cacheTimestamp: now,
            cacheTTL: fallbackTTL,
          }),
          storeKey,
        )
        return
      }

      const ttl = Number(entry.cacheTTL) > 0 ? Number(entry.cacheTTL) : fallbackTTL
      const timestamp = Number(entry.cacheTimestamp) || 0
      if (timestamp > 0 && now - timestamp > ttl) {
        store.delete(storeKey)
        cleaned++
      }
    })

    await tx.done
  } catch (error) {
    console.warn('cacheManager.cleanupExpiredEntries 失败:', error)
  }
  return cleaned
}

/** 估算一段缓存文本的 UTF-8 字节数 */
function estimateBytes(raw) {
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw) ?? ''
  try {
    return new Blob([text]).size
  } catch {
    return text.length * 2
  }
}

/**
 * 统计作业缓存条目数、占用体积与时间范围
 * @returns {Promise<{count:number, bytes:number, oldestAt:number, newestAt:number}>}
 */
export async function getCacheStats() {
  const result = { count: 0, bytes: 0, oldestAt: 0, newestAt: 0 }
  try {
    const db = await getDB()
    const allKeys = await db.getAllKeys('kv')
    const allValues = await db.getAll('kv')
    allKeys.forEach((storeKey, index) => {
      if (!String(storeKey).startsWith(CACHE_PREFIX)) return
      const raw = allValues[index]
      if (raw == null) return
      result.count++
      result.bytes += estimateBytes(raw)
      try {
        const entry = typeof raw === 'string' ? JSON.parse(raw) : raw
        const timestamp = Number(entry?.cacheTimestamp) || 0
        if (timestamp) {
          if (!result.oldestAt || timestamp < result.oldestAt) result.oldestAt = timestamp
          if (timestamp > result.newestAt) result.newestAt = timestamp
        }
      } catch {
        /* 忽略无法解析的条目 */
      }
    })
  } catch (error) {
    console.warn('cacheManager.getCacheStats 失败:', error)
  }
  return result
}

/**
 * 超过体积上限时按时间从旧到新删除，直到低于上限（不再一刀切清空）
 * @returns {Promise<{cleaned:number, bytes:number, bytesBefore:number}>}
 */
export async function cleanupBySize() {
  if (getSetting('storage.autoCleanEnabled') === false) return { cleaned: 0, bytes: 0, bytesBefore: 0 }
  const maxMB = Number(getSetting('storage.maxCacheMB')) || 50
  const limit = maxMB * 1024 * 1024
  const stats = await getCacheStats()
  if (stats.bytes <= limit) return { cleaned: 0, bytes: stats.bytes, bytesBefore: stats.bytes }

  let cleaned = 0
  let remaining = stats.bytes
  try {
    const db = await getDB()
    const allKeys = await db.getAllKeys('kv')
    const allValues = await db.getAll('kv')
    const candidates = []
    allKeys.forEach((storeKey, index) => {
      if (!String(storeKey).startsWith(CACHE_PREFIX)) return
      const raw = allValues[index]
      if (raw == null) return
      let timestamp = 0
      try {
        timestamp = Number((typeof raw === 'string' ? JSON.parse(raw) : raw)?.cacheTimestamp) || 0
      } catch {
        timestamp = 0
      }
      candidates.push({ key: storeKey, timestamp, bytes: estimateBytes(raw) })
    })
    // 时间戳缺失的排最前，优先清理
    candidates.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))

    const tx = db.transaction('kv', 'readwrite')
    const store = tx.objectStore('kv')
    for (const candidate of candidates) {
      if (remaining <= limit) break
      store.delete(candidate.key)
      remaining -= candidate.bytes
      cleaned++
    }
    await tx.done
  } catch (error) {
    console.warn('cacheManager.cleanupBySize 失败:', error)
  }
  return { cleaned, bytes: Math.max(0, remaining), bytesBefore: stats.bytes }
}

/**
 * 清空所有业务缓存条目（切换账号 / KV 时使用）
 * @returns {Promise<number>} 删除的条目数
 */
export async function clearAllCacheEntries() {
  let cleaned = 0
  try {
    const db = await getDB()
    const tx = db.transaction('kv', 'readwrite')
    const store = tx.objectStore('kv')
    const allKeys = await store.getAllKeys()
    for (const storeKey of allKeys) {
      if (!String(storeKey).startsWith(CACHE_PREFIX)) continue
      await store.delete(storeKey)
      cleaned++
    }
    await tx.done
  } catch (error) {
    console.warn('cacheManager.clearAllCacheEntries 失败:', error)
  }
  return cleaned
}

/**
 * 获取缓存前缀 (供外部使用)
 */
export { CACHE_PREFIX }
