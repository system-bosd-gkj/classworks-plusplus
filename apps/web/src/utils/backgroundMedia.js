/**
 * 动态背景媒体（视频）本地存储
 * 视频体积通常超过 localStorage 配额，统一存到 IndexedDB，设置中只保存 id。
 */
const DB_NAME = 'classworks-bg-media'
const STORE = 'media'
const DB_VERSION = 1

let dbPromise = null
const urlCache = new Map()

function openDb() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return dbPromise
}

export async function saveBackgroundVideo(file) {
  const db = await openDb()
  const id = `bgv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const record = {
    id,
    blob: file,
    type: file.type || 'video/mp4',
    name: file.name || '',
    size: file.size || 0,
    updatedAt: Date.now(),
  }
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
  return id
}

export async function getBackgroundVideoRecord(id) {
  if (!id) return null
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(id)
    request.onsuccess = () => resolve(request.result || null)
    request.onerror = () => reject(request.error)
  })
}

export async function getBackgroundVideoUrl(id) {
  if (!id) return ''
  if (urlCache.has(id)) return urlCache.get(id)
  const record = await getBackgroundVideoRecord(id)
  if (!record || !record.blob) return ''
  const url = URL.createObjectURL(record.blob)
  urlCache.set(id, url)
  return url
}

export async function deleteBackgroundVideo(id) {
  if (!id) return
  const cached = urlCache.get(id)
  if (cached) {
    URL.revokeObjectURL(cached)
    urlCache.delete(id)
  }
  const db = await openDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}
