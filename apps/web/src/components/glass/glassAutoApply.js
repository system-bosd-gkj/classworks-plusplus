/**
 * 把液态玻璃 WebGL 合成器自动挂到所有界面控件上。
 * 只负责「哪些元素是玻璃控件」，渲染细节在 glassCompositor.js。
 */
import { getGlassCompositor } from './glassCompositor'

// 会被重绘成真实液态玻璃的控件
const GLASS_SELECTOR = [
  '.v-card:not(.glass-card)',
  '.v-sheet.cw-glass-surface',
  '.v-chip',
  '.v-field',
  '.v-list:not(.homework-list)',
  '.v-alert',
  '.v-toolbar',
  '.v-app-bar',
  '.v-navigation-drawer',
  '.v-expansion-panel',
  '.v-expansion-panel-title',
  '.v-tabs',
  '.v-snackbar__wrapper',
  '.time-card',
  '.timetable-bar',
  '.v-data-table',
  '.v-dialog .v-card',
].join(',')

const SKIP_SELECTOR = ['.liquid-glass', '.glass-card', '.cw-glass-owner'].join(',')

let compositor = null
let observer = null
let registered = new Map()
let scanTimer = null
let started = false

function shouldSkip(el) {
  if (!el.isConnected) return true
  if (el.closest(SKIP_SELECTOR)) return true
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden') return true
  return false
}

function scan() {
  scanTimer = null
  if (!compositor || !started) return

  for (const [el, dispose] of registered) {
    if (!el.isConnected) {
      dispose()
      registered.delete(el)
    }
  }

  const nodes = document.querySelectorAll(GLASS_SELECTOR)
  let index = 0
  for (const el of nodes) {
    if (registered.has(el)) continue
    if (shouldSkip(el)) continue
    if (index++ > 200) break
    const dispose = compositor.register(el)
    registered.set(el, dispose)
  }
}

function scheduleScan() {
  if (scanTimer) return
  scanTimer = setTimeout(scan, 120)
}

export function enableGlassAutoApply() {
  if (started) return
  compositor = getGlassCompositor()
  if (!compositor) return
  started = true
  compositor.start()
  scan()
  observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.addedNodes.length || mutation.removedNodes.length) {
        scheduleScan()
        return
      }
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
  window.addEventListener('resize', scheduleScan)
}

export function disableGlassAutoApply() {
  if (!started) return
  started = false
  if (observer) observer.disconnect()
  observer = null
  window.removeEventListener('resize', scheduleScan)
  if (scanTimer) clearTimeout(scanTimer)
  scanTimer = null
  for (const dispose of registered.values()) dispose()
  registered = new Map()
  if (compositor) compositor.stop()
  compositor = null
}

export function refreshGlassSurfaces() {
  if (!started) return
  for (const [el, dispose] of registered) {
    if (!el.isConnected) {
      dispose()
      registered.delete(el)
    }
  }
  if (compositor) compositor.invalidate()
  scheduleScan()
}

export function glassSurfaceCount() {
  return registered.size
}
