/**
 * 液态玻璃滚动同步器
 *
 * 问题：每块玻璃各自监听 scroll 会在同一帧里触发大量重绘，低端一体机上滚动明显掉帧；
 * 而且原先滚动时会把整屏壁纸的模糊纹理标记为脏，导致每帧都要重做两遍高斯模糊。
 *
 * 做法：
 * - 全局只保留一个捕获阶段的 scroll 监听，按帧广播 { scrolling, lowPower }；
 * - 滚动期间低端设备降频重绘（30fps）并跳过高成本的浮层镜像；
 * - 滚动停止后广播一次，让所有玻璃补一帧完整质量的渲染。
 */
import { getSetting } from '@/utils/settings'

const IDLE_MS = 160
const LOW_POWER_FRAME_MS = 33

const subscribers = new Set()

let scrolling = false
let lowPower = null
let lastScrollAt = 0
let raf = 0
let notifiedScrolling = false

function detectLowPower() {
  if (typeof window === 'undefined') return false
  if (getSetting('performance.energySaving') === true) return true
  const cores = Number(navigator.hardwareConcurrency) || 8
  const memory = Number(navigator.deviceMemory) || 8
  let reducedMotion = false
  try {
    reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true
  } catch {
    reducedMotion = false
  }
  return cores <= 4 || memory <= 4 || reducedMotion
}

export function isLowPowerDevice() {
  if (lowPower === null) lowPower = detectLowPower()
  return lowPower
}

/** 设置变化后重新判定设备档位 */
export function refreshLowPower() {
  const next = detectLowPower()
  if (next === lowPower) return
  lowPower = next
  notify()
}

export function getGlassScrollState() {
  return { scrolling, lowPower: isLowPowerDevice() }
}

function notify() {
  const state = { scrolling, lowPower: isLowPowerDevice() }
  for (const listener of subscribers) {
    try {
      listener(state)
    } catch (error) {
      console.warn('glass scroll listener failed:', error)
    }
  }
}

function frame() {
  raf = 0
  if (!scrolling) return
  if (performance.now() - lastScrollAt > IDLE_MS) {
    scrolling = false
    notifiedScrolling = false
    notify()
    return
  }
  notify()
  raf = requestAnimationFrame(frame)
}

function onScroll() {
  lastScrollAt = performance.now()
  if (!scrolling) {
    scrolling = true
  }
  if (!notifiedScrolling) {
    notifiedScrolling = true
    notify()
  }
  if (!raf) raf = requestAnimationFrame(frame)
}

if (typeof window !== 'undefined') {
  window.addEventListener('scroll', onScroll, { capture: true, passive: true })
  window.addEventListener('wheel', onScroll, { capture: true, passive: true })
  window.addEventListener('touchmove', onScroll, { capture: true, passive: true })
  window.addEventListener('resize', () => {
    lowPower = null
    notify()
  })
}

/**
 * 订阅滚动状态；回调会立即收到一次当前状态。
 * @param {(state: {scrolling: boolean, lowPower: boolean}) => void} listener
 * @returns {() => void} 取消订阅
 */
export function subscribeGlassScroll(listener) {
  subscribers.add(listener)
  listener(getGlassScrollState())
  return () => subscribers.delete(listener)
}

/** 低端设备滚动时建议的帧间隔（毫秒） */
export const GLASS_LOW_POWER_FRAME_MS = LOW_POWER_FRAME_MS
