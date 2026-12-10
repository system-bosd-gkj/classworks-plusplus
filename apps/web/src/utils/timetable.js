/**
 * 课程表数据与工具
 * 数据仅保存在本机 localStorage，离线可用。
 */

export const TIMETABLE_KEY = 'classworks-timetable-v1'
export const TIMETABLE_SETTINGS_KEY = 'classworks-timetable-settings-v1'
export const TIMETABLE_OVERRIDES_KEY = 'classworks-timetable-overrides-v1'

export const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

// 默认课表（来自需求附件）
const DEFAULT_PERIODS = [
  { start: '07:10', end: '07:30' },
  { start: '07:40', end: '08:20' },
  { start: '08:35', end: '09:15' },
  { start: '09:50', end: '10:30' },
  { start: '10:45', end: '11:25' },
  { start: '12:10', end: '13:00' },
  { start: '13:15', end: '13:55' },
  { start: '14:10', end: '14:50' },
  { start: '15:05', end: '15:45' },
  { start: '16:00', end: '16:40' },
  { start: '17:55', end: '18:10' },
  { start: '18:10', end: '19:15' },
  { start: '19:30', end: '20:20' },
]

const DEFAULT_DAYS = {
  1: [
    '早读',
    '科学',
    '英语',
    '劳动',
    '语文',
    '午自修',
    '道法',
    '数学',
    '信息技术',
    '数学',
    '晚读',
    '晚自习一',
    '晚自习二',
  ],
  2: [
    '早读',
    '英语',
    '语文',
    '数学',
    '科学',
    '午自修',
    '体育',
    '历史',
    '拓展',
    '语文',
    '晚读',
    '晚自习一',
    '晚自习二',
  ],
  3: [
    '早读',
    '语文',
    '数学',
    '历史',
    '科学',
    '午自修',
    '心理',
    '英语',
    '拓展',
    '科学',
    '晚读',
    '晚自习一',
    '晚自习二',
  ],
  4: [
    '早读',
    '科学',
    '英语',
    '数学',
    '美术',
    '午自修',
    '道法',
    '语文',
    '体育',
    '英语',
    '晚读',
    '晚自习一',
    '晚自习二',
  ],
  5: [
    '早读',
    '数学',
    '语文',
    '英语',
    '音乐',
    '午自修',
    '体育',
    '科学',
    '历史',
    '无课程(此时已放学)',
    '无',
    '无',
    '无',
  ],
  6: [],
  7: [],
}

export function createDefaultTimetable() {
  return {
    name: '默认课表',
    periods: DEFAULT_PERIODS.map((p) => ({ ...p })),
    days: JSON.parse(JSON.stringify(DEFAULT_DAYS)),
  }
}

export const DEFAULT_TIMETABLE_SETTINGS = {
  showFloating: true,
  showWeather: true,
  // 上交时间文字 -> 课程名，用于作业卡片红框/删除线提醒
  mappings: [],
}

function safeParse(text, fallback) {
  try {
    return JSON.parse(text)
  } catch {
    return fallback
  }
}

export function loadTimetable() {
  if (typeof localStorage === 'undefined') return createDefaultTimetable()
  const raw = localStorage.getItem(TIMETABLE_KEY)
  if (!raw) return createDefaultTimetable()
  const data = safeParse(raw, null)
  if (!data || !Array.isArray(data.periods) || !data.days) return createDefaultTimetable()
  return data
}

export function saveTimetable(timetable) {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(TIMETABLE_KEY, JSON.stringify(timetable))
}

export function resetTimetable() {
  const data = createDefaultTimetable()
  saveTimetable(data)
  return data
}

export function loadTimetableSettings() {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_TIMETABLE_SETTINGS }
  const raw = localStorage.getItem(TIMETABLE_SETTINGS_KEY)
  if (!raw) return { ...DEFAULT_TIMETABLE_SETTINGS }
  return { ...DEFAULT_TIMETABLE_SETTINGS, ...(safeParse(raw, {}) || {}) }
}

export function saveTimetableSettings(settings) {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(TIMETABLE_SETTINGS_KEY, JSON.stringify(settings))
}

export function dateKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function loadOverrides() {
  if (typeof localStorage === 'undefined') return {}
  return safeParse(localStorage.getItem(TIMETABLE_OVERRIDES_KEY), {}) || {}
}

export function getDayOverride(date = new Date()) {
  return loadOverrides()[dateKey(date)] || {}
}

export function saveDayOverride(date, map) {
  if (typeof localStorage === 'undefined') return
  const all = loadOverrides()
  const key = dateKey(date)
  if (!map || Object.keys(map).length === 0) {
    delete all[key]
  } else {
    all[key] = map
  }
  localStorage.setItem(TIMETABLE_OVERRIDES_KEY, JSON.stringify(all))
}

/** 星期索引：1=周一 ... 7=周日 */
export function getWeekdayIndex(date = new Date()) {
  const day = date.getDay()
  return day === 0 ? 7 : day
}

/** 合并「今天换课」后的课程列表 */
export function getDayLessons(timetable, date = new Date()) {
  const index = getWeekdayIndex(date)
  const base = [...(timetable?.days?.[index] || [])]
  const override = getDayOverride(date)
  Object.keys(override).forEach((periodIndex) => {
    const i = Number(periodIndex)
    if (i >= 0 && i < base.length) base[i] = override[periodIndex]
  })
  return base
}

export function timeToMinutes(time) {
  if (!time || typeof time !== 'string') return NaN
  const [h, m] = time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN
  return h * 60 + m
}

export function nowToMinutes(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60
}

/** 返回今天所有节次（含课程名） */
export function getDaySlots(timetable, date = new Date()) {
  const lessons = getDayLessons(timetable, date)
  return (timetable?.periods || []).map((period, index) => ({
    index,
    start: period.start,
    end: period.end,
    lesson: lessons[index] || '',
  }))
}

/** 当前正在上的课；无则 null */
export function getCurrentSlot(timetable, date = new Date()) {
  const now = nowToMinutes(date)
  return (
    getDaySlots(timetable, date).find((slot) => {
      const start = timeToMinutes(slot.start)
      const end = timeToMinutes(slot.end)
      const valid = Number.isFinite(start) && Number.isFinite(end) && slot.lesson
      return valid && now >= start && now < end
    }) || null
  )
}

/** 下一节有课的节次 */
export function getNextSlot(timetable, date = new Date()) {
  const now = nowToMinutes(date)
  return (
    getDaySlots(timetable, date).find((slot) => {
      const start = timeToMinutes(slot.start)
      return slot.lesson && Number.isFinite(start) && start > now
    }) || null
  )
}

/**
 * 上交时间提醒状态：
 * active：当前正在上映射的课程 → 红框
 * ended：映射课程今天已经结束 → 红色删除线
 */
export function getDeadlineState(lessonName, date = new Date()) {
  if (!lessonName) return ''
  const timetable = loadTimetable()
  const now = nowToMinutes(date)
  let state = ''
  getDaySlots(timetable, date).forEach((slot) => {
    if (slot.lesson !== lessonName) return
    const start = timeToMinutes(slot.start)
    const end = timeToMinutes(slot.end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) return
    if (now >= start && now < end) state = 'active'
    else if (now >= end) state = 'ended'
  })
  return state
}

/** 作业内容命中的上交时间映射（整卡状态，仅用于红框） */
export function getHomeworkDeadlineState(content, date = new Date()) {
  return getHomeworkDeadlineLines(content, date).cardState
}

/**
 * 按作业行返回上交时间状态，避免一条作业到期时把整科作业全部划掉。
 * 返回的 states 与「非空作业行」一一对应。
 */
export function getHomeworkDeadlineLines(content, date = new Date()) {
  const settings = loadTimetableSettings()
  const mappings = Array.isArray(settings.mappings) ? settings.mappings : []
  const lines = String(content || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const states = lines.map(() => '')
  let cardState = ''

  for (const mapping of mappings) {
    if (!mapping?.text || !mapping?.lesson) continue
    const state = getDeadlineState(mapping.lesson, date)
    if (!state) continue
    lines.forEach((line, index) => {
      if (!line.includes(mapping.text)) return
      if (state === 'active') states[index] = 'active'
      else if (states[index] !== 'active') states[index] = 'ended'
    })
    if (state === 'active') cardState = 'active'
    else if (!cardState) cardState = 'ended'
  }

  return { states, cardState }
}

// ---------------- CSES 导入导出 ----------------

const WEEKDAY_CODES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

// CSES 规范要求 HH:MM:SS
function toCsesTime(time) {
  const str = String(time || '').trim()
  const match = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!match) return '00:00:00'
  const h = String(Math.min(23, Number(match[1]))).padStart(2, '0')
  const m = String(Math.min(59, Number(match[2]))).padStart(2, '0')
  const s = String(Math.min(59, Number(match[3] || 0))).padStart(2, '0')
  return `${h}:${m}:${s}`
}

/** 课程名缩写：优先取第二字前的名字，单字课程保持原样 */
export function abbreviateLesson(name) {
  const str = String(name || '').trim()
  if (!str) return ''
  // 常见组合课程 / 自习：直接取首字，符合 ClassIsland 的紧凑显示
  if (/(自习|自修|晚读|早读|拓展|无课程|无)/.test(str) && str.length > 1) return str.slice(0, 1)
  // 英语、语文等两字科目用单字更接近 ClassIsland；四个字以上取前两字
  if (str.length <= 3) return str.slice(0, 1)
  return str.slice(0, 2)
}

/**
 * 导出符合 CSES（The Course Schedule Exchange Schema）规范的 JSON。
 * 规范要点：version=1；subjects 每项至少包含 name；schedules 每项包含
 * name / enable_day / weeks / classes，classes 的时间为 HH:MM:SS。
 */
export function exportCses(timetable) {
  const subjectMap = new Map()
  const schedules = []
  for (let day = 1; day <= 7; day++) {
    const lessons = timetable?.days?.[day] || []
    if (!lessons.some((lesson) => lesson && String(lesson).trim())) continue
    const classes = []
    ;(timetable?.periods || []).forEach((period, index) => {
      const subject = String(lessons[index] || '').trim()
      if (!subject) return
      if (!subjectMap.has(subject)) {
        subjectMap.set(subject, {
          name: subject,
          simplified_name: abbreviateLesson(subject),
        })
      }
      classes.push({
        subject,
        start_time: toCsesTime(period.start),
        end_time: toCsesTime(period.end),
      })
    })
    if (!classes.length) continue
    schedules.push({
      name: `all-${WEEKDAY_CODES[day - 1]}`,
      enable_day: day,
      weeks: 'all',
      classes,
    })
  }
  return {
    version: 1,
    subjects: [...subjectMap.values()],
    schedules,
  }
}

function buildTimetableFromDayClasses(dayClasses, name = '导入课表') {
  // dayClasses: { 1: [{subject,start_time,end_time}], ... }
  // 合并所有天出现过的节次时间，避免不同天时间不一致时丢课
  const periodMap = new Map()
  Object.values(dayClasses).forEach((list) => {
    ;(list || []).forEach((cls) => {
      const start = normalizeTime(cls.start_time || cls.startTime)
      const end = normalizeTime(cls.end_time || cls.endTime)
      if (!start) return
      if (!periodMap.has(start)) periodMap.set(start, { start, end })
    })
  })
  if (!periodMap.size) throw new Error('课程表中没有可用的课程')

  const periods = [...periodMap.values()].sort(
    (a, b) => timeToMinutes(a.start) - timeToMinutes(b.start),
  )

  const days = {}
  for (let day = 1; day <= 7; day++) {
    const list = dayClasses[day] || []
    const lessons = periods.map(() => '')
    list.forEach((cls) => {
      const start = normalizeTime(cls.start_time || cls.startTime)
      const index = periods.findIndex((p) => p.start === start)
      if (index >= 0) lessons[index] = cls.subject || ''
    })
    days[day] = lessons
  }
  return { name, periods, days }
}

function normalizeTime(time) {
  if (!time) return ''
  const str = String(time).trim()
  const match = str.match(/(\d{1,2}):(\d{2})/)
  if (!match) return str
  return `${String(match[1]).padStart(2, '0')}:${match[2]}`
}

function looksLikeCses(data) {
  return data && data.version === 1 && Array.isArray(data.subjects) && Array.isArray(data.schedules)
}

function importCses(data) {
  const dayClasses = {}
  data.schedules.forEach((schedule) => {
    const day = Number(schedule.enable_day)
    if (!day || day < 1 || day > 7) return
    const classes = (schedule.classes || [])
      .filter((cls) => cls && cls.subject)
      .map((cls) => ({
        subject: cls.subject,
        start_time: cls.start_time,
        end_time: cls.end_time,
      }))
    if (classes.length) dayClasses[day] = classes
  })
  return buildTimetableFromDayClasses(dayClasses, 'CSES 导入课表')
}

/**
 * ClassIsland 2 导入（容错解析常见导出结构）
 * 支持 { subjects, schedules }（CSES）以及 ClassPlan 结构
 */
export function importTimetable(text) {
  const data = typeof text === 'string' ? safeParse(text, null) : text
  if (!data) throw new Error('无法解析文件内容，请确认是 JSON 格式')

  if (looksLikeCses(data)) {
    return { timetable: importCses(data), type: 'CSES' }
  }

  // ClassIsland 2 常见结构：ClassPlan / classPlan / profile
  const plan = data.ClassPlan || data.classPlan || data.classPlanInfo || data
  const subjectsRaw = plan.Subjects || plan.subjects || data.Subjects || data.subjects
  const classesRaw = plan.Classes || plan.classes || data.Classes || data.classes

  if (Array.isArray(classesRaw) && classesRaw.length) {
    const subjectMap = {}
    if (Array.isArray(subjectsRaw)) {
      subjectsRaw.forEach((subject) => {
        const id = subject.Id ?? subject.id ?? subject.Name ?? subject.name
        const name = subject.Name ?? subject.name ?? subject.SubjectName ?? subject.subjectName
        if (id != null && name) subjectMap[id] = name
      })
    }

    const dayClasses = {}
    classesRaw.forEach((cls, index) => {
      if (!cls) return
      let day = Number(
        cls.DayOfWeek ?? cls.dayOfWeek ?? cls.enable_day ?? cls.Day ?? cls.day ?? cls.Weekday,
      )
      // ClassIsland 的星期可能从 0 开始
      if (day === 0) day = 7
      if (!day || day < 1 || day > 7) day = 1

      let subject = cls.Subject ?? cls.subject ?? cls.SubjectName ?? cls.subjectName
      if (!subject && cls.SubjectId != null) subject = subjectMap[cls.SubjectId]
      if (!subject && cls.subjectId != null) subject = subjectMap[cls.subjectId]
      if (!subject) return

      const start =
        cls.StartTime ?? cls.startTime ?? cls.Start ?? cls.start ?? cls.TimeLayoutStart ?? ''
      const end = cls.EndTime ?? cls.endTime ?? cls.End ?? cls.end ?? cls.TimeLayoutEnd ?? ''
      if (!start || !end) return
      ;(dayClasses[day] = dayClasses[day] || []).push({
        subject,
        start_time: start,
        end_time: end,
        _order: index,
      })
    })

    // 按时间排序
    Object.keys(dayClasses).forEach((day) => {
      dayClasses[day].sort(
        (a, b) => timeToMinutes(normalizeTime(a.start_time)) - timeToMinutes(normalizeTime(b.start_time)),
      )
    })

    if (Object.keys(dayClasses).length) {
      return {
        timetable: buildTimetableFromDayClasses(dayClasses, 'ClassIsland 2 导入课表'),
        type: 'ClassIsland 2',
      }
    }
  }

  throw new Error('无法识别的课程表格式，请使用 CSES 或 ClassIsland 2 导出的 JSON 文件')
}

export function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
