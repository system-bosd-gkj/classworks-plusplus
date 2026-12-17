import { getSetting, setSetting } from './settings'

/**
 * 可选的文本字体。内置字体族全部使用系统字体（HarmonyOS Sans 在华为设备/已安装的电脑上可用），
 * 另外支持导入自定义 ttf / otf / woff / woff2 字体文件，保存在本机 IndexedDB 中。
 */
export const FONT_OPTIONS = [
  { value: 'default', title: '跟随应用默认', stack: '' },
  {
    value: 'harmonyos',
    title: 'HarmonyOS Sans',
    stack: "'HarmonyOS Sans SC', 'HarmonyOS Sans', 'HarmonyOS Sans SC Regular'",
  },
  { value: 'songti', title: '宋体', stack: "'Songti SC', 'SimSun', '宋体', 'STSong', serif" },
  { value: 'kaiti', title: '楷体', stack: "'Kaiti SC', 'KaiTi', '楷体', 'STKaiti', serif" },
  {
    value: 'inkfree',
    title: 'Ink Free（手写）',
    stack: "'Ink Free', 'Inkfree', 'Segoe Print', 'Kaiti SC', 'KaiTi', '楷体'",
  },
  { value: 'dengxian', title: '等线', stack: "'DengXian', '等线', 'Microsoft YaHei', 'PingFang SC'" },
  { value: 'yahei', title: '微软雅黑', stack: "'Microsoft YaHei', '微软雅黑', 'PingFang SC'" },
  {
    value: 'mono',
    title: '等宽数字',
    stack: "'JetBrains Mono', 'Cascadia Mono', 'Consolas', 'Menlo', monospace",
  },
]

const FONT_TARGETS = [
  { key: 'font.homework', cssVar: '--cw-font-homework', bodyClass: 'font-homework-custom' },
  { key: 'font.timecard', cssVar: '--cw-font-timecard', bodyClass: 'font-timecard-custom' },
  { key: 'font.other', cssVar: '--cw-font-other', bodyClass: 'font-other-custom' },
]

const CUSTOM_PREFIX = 'custom:'
const DB_NAME = 'classworks-fonts'
const STORE_NAME = 'fonts'

const customFonts = []
const customFaces = new Map()

function familyFor(id) {
  return `CWFont_${String(id).replace(/[^a-zA-Z0-9]/g, '')}`
}

function openFontDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('字体数据库打开失败'))
  })
}

function readAllFonts() {
  return openFontDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const request = tx.objectStore(STORE_NAME).getAll()
        request.onsuccess = () => resolve(request.result || [])
        request.onerror = () => reject(request.error)
        tx.oncomplete = () => db.close()
      }),
  )
}

async function registerFace(record) {
  if (!record || !record.data) return
  const family = familyFor(record.id)
  if (customFaces.has(family)) return
  try {
    const face = new window.FontFace(family, record.data)
    await face.load()
    document.fonts.add(face)
    customFaces.set(family, face)
  } catch (error) {
    console.warn('自定义字体加载失败：', record.name, error)
  }
}

/** 启动时加载全部自定义字体并注册到 document.fonts */
export async function loadCustomFonts() {
  if (customFonts.length) return customFonts
  try {
    const records = await readAllFonts()
    for (const record of records) {
      customFonts.push({ id: record.id, name: record.name })
      await registerFace(record)
    }
  } catch (error) {
    console.warn('读取自定义字体失败：', error)
  }
  return customFonts
}

export function listCustomFonts() {
  return [...customFonts]
}

/** 内置字体 + 已导入的自定义字体 */
export function getFontOptions() {
  return [
    ...FONT_OPTIONS.map((item) => ({ value: item.value, title: item.title })),
    ...customFonts.map((font) => ({ value: CUSTOM_PREFIX + font.id, title: `${font.name}（自定义）` })),
  ]
}

export async function importCustomFont(file) {
  if (!file) throw new Error('请选择字体文件')
  if (!/\.(ttf|otf|woff2?|ttc)$/i.test(file.name)) {
    throw new Error('仅支持 ttf / otf / woff / woff2 字体文件')
  }
  const buffer = await file.arrayBuffer()
  const id = `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const name = file.name.replace(/\.(ttf|otf|woff2?|ttc)$/i, '')
  const record = { id, name, data: buffer, addedAt: Date.now() }

  const db = await openFontDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => reject(tx.error)
  })

  customFonts.push({ id, name })
  await registerFace(record)
  return { id, name }
}

export async function removeCustomFont(id) {
  const db = await openFontDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(id)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => reject(tx.error)
  })
  const family = familyFor(id)
  const face = customFaces.get(family)
  if (face) {
    document.fonts.delete(face)
    customFaces.delete(family)
  }
  const index = customFonts.findIndex((font) => font.id === id)
  if (index >= 0) customFonts.splice(index, 1)

  // 正在使用该字体的设置回退到默认
  const value = CUSTOM_PREFIX + id
  for (const target of FONT_TARGETS) {
    if (getSetting(target.key) === value) setSetting(target.key, 'default')
  }
  applyFontSettings()
}

export function isCustomFont(value) {
  return typeof value === 'string' && value.startsWith(CUSTOM_PREFIX)
}

export function fontStackFor(value) {
  if (isCustomFont(value)) {
    const family = familyFor(value.slice(CUSTOM_PREFIX.length))
    return `'${family}', 'Microsoft YaHei', 'PingFang SC', sans-serif`
  }
  const option = FONT_OPTIONS.find((item) => item.value === value)
  return option ? option.stack : ''
}

export function fontTitleFor(value) {
  if (isCustomFont(value)) {
    const id = value.slice(CUSTOM_PREFIX.length)
    const font = customFonts.find((item) => item.id === id)
    return font ? `${font.name}（自定义）` : '跟随应用默认'
  }
  const option = FONT_OPTIONS.find((item) => item.value === value)
  return option ? option.title : '跟随应用默认'
}

/** 把三个字体设置应用到 CSS 变量与 body 类上 */
export function applyFontSettings() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  for (const target of FONT_TARGETS) {
    const stack = fontStackFor(getSetting(target.key))
    if (stack) {
      root.style.setProperty(target.cssVar, stack)
      document.body.classList.add(target.bodyClass)
    } else {
      root.style.removeProperty(target.cssVar)
      document.body.classList.remove(target.bodyClass)
    }
  }
}

export function setFontSetting(key, value) {
  setSetting(key, value)
  applyFontSettings()
}
