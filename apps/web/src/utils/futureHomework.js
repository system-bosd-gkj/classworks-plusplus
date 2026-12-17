/**
 * 未来作业：按课程与日期预先布置，到期当天在作业板中显示。
 * 数据仅保存在本机 localStorage。
 */
const STORAGE_KEY = 'classworks-future-homework'

export function normalizeDate(value) {
  if (!value) return ''
  return String(value).replace(/[-/]/g, '').slice(0, 8)
}

export function loadFutureHomework() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveFutureHomework(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    /* ignore */
  }
}

export function addFutureHomework({ subject, date, startDate, endDate, content }) {
  const start = normalizeDate(startDate || date)
  const end = normalizeDate(endDate || startDate || date)
  if (!subject || !start || !content?.trim()) return null
  const list = loadFutureHomework()
  const task = {
    id: `future-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    subject,
    startDate: start,
    endDate: end && end >= start ? end : start,
    date: start, // 兼容旧数据
    content: content.trim(),
    createdAt: Date.now(),
  }
  list.push(task)
  saveFutureHomework(list)
  return task
}

export function removeFutureHomework(id) {
  const list = loadFutureHomework().filter((task) => task.id !== id)
  saveFutureHomework(list)
  return list
}

/** 返回指定日期（YYYYMMDD）下按课程聚合的作业行 */
export function getFutureHomeworkFor(dateString) {
  const target = normalizeDate(dateString)
  if (!target) return {}
  const grouped = {}
  for (const task of loadFutureHomework()) {
    const start = normalizeDate(task.startDate || task.date)
    const end = normalizeDate(task.endDate || task.startDate || task.date) || start
    if (!start || target < start || target > end) continue
    if (!grouped[task.subject]) grouped[task.subject] = []
    grouped[task.subject].push(...task.content.split('\n').filter((line) => line.trim()))
  }
  return grouped
}
