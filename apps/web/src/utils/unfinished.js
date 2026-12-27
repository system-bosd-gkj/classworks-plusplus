/** 未完成作业统计：按作业本存储，随 boardData 一起云同步 */
export const LEGACY_UNFINISHED_PREFIX = 'classworks-unfinished-'

export function parseUnfinishedIds(raw) {
  return String(raw || '')
    .split(/[\s,，、;；]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function normalizeUnfinishedBooks(raw) {
  if (!Array.isArray(raw)) return []
  // 兼容旧版：字符串数组视为一个未命名作业本
  if (raw.length && typeof raw[0] === 'string') {
    const ids = raw.map(String).filter(Boolean)
    return ids.length ? [{ name: '未完成作业', ids, collapsed: false }] : []
  }
  return raw
    .filter((book) => book && typeof book === 'object')
    .map((book) => ({
      name: String(book.name || '未完成作业'),
      ids: Array.isArray(book.ids) ? [...new Set(book.ids.map(String).filter(Boolean))] : [],
      collapsed: Boolean(book.collapsed),
    }))
    .filter((book) => book.name || book.ids.length)
}

/** 读取旧版本存在 localStorage 的未完成统计，用于迁移到云端 boardData */
export function loadLegacyUnfinishedBooks(dateString) {
  try {
    const raw = localStorage.getItem(LEGACY_UNFINISHED_PREFIX + (dateString || 'unknown'))
    if (!raw) return []
    return normalizeUnfinishedBooks(JSON.parse(raw))
  } catch {
    return []
  }
}

export function removeLegacyUnfinishedBooks(dateString) {
  try {
    localStorage.removeItem(LEGACY_UNFINISHED_PREFIX + (dateString || 'unknown'))
  } catch {
    /* ignore */
  }
}
