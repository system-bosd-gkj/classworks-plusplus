/**
 * 作业卡片本地操作：历史记录（类回收站）与自定义排序。
 * 全部数据仅保存在本机 localStorage，不上传服务器。
 */
const HISTORY_KEY = 'classworks-homework-history-v1'
const ORDER_KEY = 'classworks-card-order-v1'
const MAX_HISTORY = 60

export function loadHomeworkHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function saveHomeworkHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)))
  } catch {
    /* ignore */
  }
}

export function addHomeworkHistory({ subject, content }) {
  if (!subject || !content?.trim()) return null
  const list = loadHomeworkHistory()
  const entry = {
    id: `hw-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    subject,
    content,
    deletedAt: Date.now(),
  }
  // 同一科目同一内容只保留最近一次，避免重复堆积
  const filtered = list.filter((item) => !(item.subject === subject && item.content === content))
  filtered.unshift(entry)
  saveHomeworkHistory(filtered)
  return entry
}

export function removeHomeworkHistory(id) {
  const list = loadHomeworkHistory().filter((item) => item.id !== id)
  saveHomeworkHistory(list)
  return list
}

export function clearHomeworkHistory() {
  saveHomeworkHistory([])
}

export function loadCardOrder() {
  try {
    const raw = localStorage.getItem(ORDER_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((key) => typeof key === 'string') : []
  } catch {
    return []
  }
}

export function saveCardOrder(keys) {
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(Array.isArray(keys) ? keys : []))
  } catch {
    /* ignore */
  }
}
