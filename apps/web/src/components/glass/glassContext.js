export const DEFAULT_GLASS_WALLPAPER = `${import.meta.env.BASE_URL}wallpapers/macos26-dark.svg`

const state = {
  image: null,
  src: '',
  version: 0,
  loading: false,
}

const listeners = new Set()

export function initGlassWallpaper(src = DEFAULT_GLASS_WALLPAPER) {
  if (!src) return
  if (state.src === src && (state.image || state.loading)) return

  state.src = src
  state.loading = true

  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    state.image = img
    state.version += 1
    state.loading = false
    listeners.forEach((listener) => {
      try {
        listener(img)
      } catch (error) {
        console.warn('glass wallpaper listener failed:', error)
      }
    })
  }
  img.onerror = () => {
    state.loading = false
    console.warn('Liquid Glass 壁纸加载失败:', src)
  }
  img.src = src
}

export function getGlassState() {
  return state
}

export function onGlassImage(callback) {
  listeners.add(callback)
  if (state.image) callback(state.image)
  return () => listeners.delete(callback)
}
