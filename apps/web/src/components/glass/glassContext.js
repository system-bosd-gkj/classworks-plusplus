export const DEFAULT_GLASS_WALLPAPER = `${import.meta.env.BASE_URL}wallpapers/macos26-dark.svg`

const state = {
  image: null,
  src: '',
  url: '',
  version: 0,
  loading: false,
}

const listeners = new Set()
const urlListeners = new Set()
let pending = null

function notifyUrl() {
  urlListeners.forEach((listener) => {
    try {
      listener(state.url)
    } catch (error) {
      console.warn('glass wallpaper url listener failed:', error)
    }
  })
}

/**
 * 加载液态玻璃壁纸纹理。
 * WebGL 纹理要求跨域图片带 CORS 头，加载失败时回退到内置壁纸，
 * 保证 CSS 背景与 WebGL 折射采样用的是同一张图。
 */
export function loadGlassWallpaper(src = DEFAULT_GLASS_WALLPAPER) {
  const target = src || DEFAULT_GLASS_WALLPAPER
  if (state.src === target && state.image) return Promise.resolve(state.url)
  if (pending && state.src === target) return pending

  state.src = target
  state.loading = true

  const attempt = (url, allowFallback) =>
    new Promise((resolve) => {
      const img = new Image()
      if (!/^data:/i.test(url)) img.crossOrigin = 'anonymous'
      img.decoding = 'async'
      img.onload = () => {
        state.image = img
        state.url = url
        state.version += 1
        state.loading = false
        pending = null
        listeners.forEach((listener) => {
          try {
            listener(img)
          } catch (error) {
            console.warn('glass wallpaper listener failed:', error)
          }
        })
        notifyUrl()
        resolve(url)
      }
      img.onerror = () => {
        if (allowFallback) {
          attempt(DEFAULT_GLASS_WALLPAPER, false).then(resolve)
          return
        }
        state.loading = false
        pending = null
        console.warn('Liquid Glass 壁纸加载失败:', url)
        resolve(state.url || '')
      }
      img.src = url
    })

  pending = attempt(target, target !== DEFAULT_GLASS_WALLPAPER)
  return pending
}

/** 确保已有一张可用的壁纸纹理 */
export function ensureGlassWallpaper() {
  if (state.image) return Promise.resolve(state.url)
  return loadGlassWallpaper(state.src || DEFAULT_GLASS_WALLPAPER)
}

/** 兼容旧调用：仅在还没有纹理时加载默认壁纸 */
export function initGlassWallpaper(src = DEFAULT_GLASS_WALLPAPER) {
  if (state.image) return
  loadGlassWallpaper(src)
}

export function getGlassState() {
  return state
}

export function onGlassImage(callback) {
  listeners.add(callback)
  if (state.image) callback(state.image)
  return () => listeners.delete(callback)
}

export function onGlassWallpaperUrl(callback) {
  urlListeners.add(callback)
  if (state.url) callback(state.url)
  return () => urlListeners.delete(callback)
}
