<template>
  <v-app :class="appClasses" :style="vAppStyle">
    <!-- Liquid Glass 主题壁纸 -->
    <template v-if="isLiquid">
      <div class="liquid-wallpaper" :style="liquidWallpaperStyle" />
      <div class="liquid-wallpaper-overlay" />
    </template>

    <!-- 自定义背景层 -->
    <template v-if="bgEnabled && !isLiquid">
      <div class="app-background-image">
        <video
          v-if="bgLoadedSrc && bgIsVideo"
          :key="bgLoadedSrc"
          :src="bgLoadedSrc"
          class="app-background-img"
          :style="bgImageStyle"
          autoplay
          loop
          muted
          playsinline
          disablepictureinpicture
          @error="handleBgImageError"
        />
        <img
          v-else-if="bgLoadedSrc"
          :src="bgLoadedSrc"
          alt=""
          class="app-background-img"
          :style="bgImageStyle"
          @error="handleBgImageError"
        />
      </div>
      <div class="app-background-overlay" :style="bgOverlayStyle" />
    </template>

    <!-- 正常路由 -->
    <router-view v-slot="{ Component, route }">
      <transition mode="out-in" name="md3">
        <component :is="Component" :key="route.path" />
      </transition>
    </router-view>
    <global-message />
    <system-notice-banner />
    <rate-limit-modal />
    <update-log-dialog
      v-model="updateLogOpen"
      :changelog="updateLogItems"
      :version="updateLogVersion"
      @disable="disableUpdateLog"
    />

    <!-- Liquid Glass 性能回退提示 -->
    <v-snackbar v-model="perfSnackbar" :timeout="15000" color="warning" location="top">
      <div class="d-flex align-center">
        <v-icon class="mr-2"> mdi-speedometer-slow </v-icon>
        {{ perfSnackbarText }}
      </div>
      <template #actions>
        <v-btn variant="text" @click="undoPerfFallback"> 撤回 </v-btn>
        <v-btn variant="text" @click="lockPerfFallback"> 撤回并锁定 </v-btn>
        <v-btn variant="text" @click="perfSnackbar = false"> 知道了 </v-btn>
      </template>
    </v-snackbar>
    <v-snackbar v-model="accentSnackbar" :timeout="3000" color="primary" location="bottom">
      {{ accentMessage }}
    </v-snackbar>
  </v-app>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useTheme } from 'vuetify'
import { getSetting, setSetting, watchSettings } from '@/utils/settings'
import { LATEST_CHANGELOG, recordCurrentVersion } from '@/utils/pwaVersions'
import RateLimitModal from '@/components/RateLimitModal.vue'
import SystemNoticeBanner from '@/components/SystemNoticeBanner.vue'
import UpdateLogDialog from '@/components/UpdateLogDialog.vue'
import { DEFAULT_GLASS_WALLPAPER, loadGlassWallpaper } from '@/components/glass/glassContext'
import {
  disableGlassAutoApply,
  enableGlassAutoApply,
} from '@/components/glass/glassAutoApply'
import { applyFontSettings, loadCustomFonts } from '@/utils/fonts'
import { getBackgroundVideoUrl } from '@/utils/backgroundMedia'

const theme = useTheme()

// ---- 更新日志弹窗 ----
const UPDATE_LOG_SEEN_KEY = 'classworks-update-log-seen'
const updateLogOpen = ref(false)
const updateLogItems = ref([])
const updateLogVersion = ref('')

function markUpdateLogSeen() {
  try {
    localStorage.setItem(UPDATE_LOG_SEEN_KEY, String(__CW_VERSION__))
  } catch {
    /* ignore */
  }
}

function checkUpdateLog() {
  try {
    if (getSetting('display.showUpdateLog') === false) return
    const seen = localStorage.getItem(UPDATE_LOG_SEEN_KEY)
    if (seen === String(__CW_VERSION__)) return
    if (!Array.isArray(LATEST_CHANGELOG) || !LATEST_CHANGELOG.length) return
    updateLogItems.value = [...LATEST_CHANGELOG]
    updateLogVersion.value = String(__CW_VERSION__)
    updateLogOpen.value = true
  } catch {
    /* ignore */
  }
}

function disableUpdateLog() {
  setSetting('display.showUpdateLog', false)
  markUpdateLogSeen()
}

watch(updateLogOpen, (open) => {
  if (!open) markUpdateLogSeen()
})

const BING_DAILY_WALLPAPER =
  'https://bing.biturl.top/?resolution=1920&format=image&index=0&mkt=zh-CN'

// ---- 主题风格：classic / liquid ----
const isEnergySaving = ref(getSetting('performance.energySaving') === true)
function resolveTheme(style) {
  if (isEnergySaving.value) return 'classic'
  return style === 'liquid' ? 'liquid' : 'classic'
}
const themeStyle = ref(resolveTheme(getSetting('theme.style') || 'classic'))
const isLiquid = computed(() => themeStyle.value === 'liquid')
const appClasses = computed(() => ({
  'theme-liquid': isLiquid.value,
  'energy-saving': isEnergySaving.value,
}))
// 液态玻璃的 CSS 壁纸与 WebGL 折射采样必须使用同一张图
const glassWallpaperUrl = ref('')

async function refreshGlassWallpaper() {
  const custom = bgEnabled.value
    ? bgLoadedSrc.value || getSetting('background.imageData') || getSetting('background.url')
    : ''
  // 视频背景无法作为 WebGL 折射纹理，玻璃主题回退到默认壁纸
  const usable = bgMediaKind.value === 'video' ? '' : custom
  const resolved = await loadGlassWallpaper(usable || DEFAULT_GLASS_WALLPAPER)
  glassWallpaperUrl.value = resolved || DEFAULT_GLASS_WALLPAPER
}

const liquidWallpaperStyle = computed(() => ({
  // 壁纸加载失败时用彩色渐变兜底，保证玻璃质感可见
  backgroundImage: `url("${glassWallpaperUrl.value || DEFAULT_GLASS_WALLPAPER}"), linear-gradient(135deg, #1e3c72 0%, #2a5298 45%, #6a3093 100%)`,
}))

// ---- Liquid Glass 性能监测与热回退 ----
const perfSnackbar = ref(false)
const perfSnackbarText = ref('')
let perfRaf = null
let perfLastFrame = 0
let perfFrames = 0
let perfWindowStart = 0
let perfBadSeconds = 0

function applyThemeMode() {
  // 液态玻璃壁纸为深色，为保证文字可读性强制使用暗色主题；切回经典时恢复用户设置
  theme.global.name.value = isLiquid.value ? 'dark' : getSetting('theme.mode')
}

// ---- 强调色 ----
const accentSnackbar = ref(false)
const accentMessage = ref('')

function isValidHex(color) {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)
}

function applyAccentColor(color) {
  if (!isValidHex(color)) return
  const themes = theme.themes.value
  for (const name of ['light', 'dark']) {
    if (themes[name]?.colors) themes[name].colors.primary = color
  }
}

// ---- 作业 / 时间卡片楷体 ----
function applyCardFont() {
  if (typeof document === 'undefined') return
  document.body.classList.toggle('cards-kaiti', getSetting('display.cardKaiti') === true)
}

// 作业本卡片间距：写入 CSS 变量，由 .grid-masonry 消费
function applyCardGap() {
  if (typeof document === 'undefined') return
  const gap = Number(getSetting('layout.cardGap'))
  const safeGap = Number.isFinite(gap) ? Math.min(40, Math.max(0, gap)) : 10
  document.documentElement.style.setProperty('--cw-card-gap', `${safeGap}px`)
}

function sampleColorFromImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve('')
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const size = 24
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, size, size)
        const data = ctx.getImageData(0, 0, size, size).data
        let r = 0
        let g = 0
        let b = 0
        let count = 0
        for (let i = 0; i < data.length; i += 4) {
          const max = Math.max(data[i], data[i + 1], data[i + 2])
          const min = Math.min(data[i], data[i + 1], data[i + 2])
          const saturation = max === 0 ? 0 : (max - min) / max
          const luminance = (max + min) / 510
          if (saturation > 0.18 && luminance > 0.15 && luminance < 0.85) {
            r += data[i]
            g += data[i + 1]
            b += data[i + 2]
            count++
          }
        }
        if (!count) return resolve('')
        const toHex = (value) => Math.round(value / count).toString(16).padStart(2, '0')
        resolve(`#${toHex(r)}${toHex(g)}${toHex(b)}`)
      } catch {
        resolve('')
      }
    }
    img.onerror = () => resolve('')
    img.src = src
  })
}

async function pickAccentFromBackground() {
  const custom = getSetting('background.imageData') || getSetting('background.url') || ''
  const src = isLiquid.value ? bgLoadedSrc.value || custom || BING_DAILY_WALLPAPER : bgLoadedSrc.value || custom
  const color = await sampleColorFromImage(src)
  const finalColor = color || '#4f46e5'
  setSetting('theme.accentColor', finalColor)
  applyAccentColor(finalColor)
  accentMessage.value = color ? `已从背景取色：${finalColor}` : '未能读取背景颜色，已使用默认强调色'
  accentSnackbar.value = true
}

function startPerfMonitor() {
  if (perfRaf) return
  // 用户选择“撤回并锁定”后不再做性能熔断
  if (getSetting('theme.liquidLocked')) return
  perfLastFrame = performance.now()
  perfWindowStart = perfLastFrame
  perfFrames = 0
  perfBadSeconds = 0

  const loop = (now) => {
    perfRaf = requestAnimationFrame(loop)
    const delta = now - perfLastFrame
    perfLastFrame = now
    if (delta <= 0 || delta > 1000) return
    perfFrames += 1

    const elapsed = now - perfWindowStart
    if (elapsed < 1000) return

    const fps = (perfFrames * 1000) / elapsed
    perfFrames = 0
    perfWindowStart = now

    // 页面在后台时帧率没有参考意义
    if (document.visibilityState !== 'visible' || !isLiquid.value) return

    if (fps < 30) {
      perfBadSeconds += 1
    } else {
      perfBadSeconds = Math.max(0, perfBadSeconds - 1)
    }

    // 连续约 3 秒低于 30fps，认为性能不足
    if (perfBadSeconds >= 3) {
      fallbackToClassic()
    }
  }

  perfRaf = requestAnimationFrame(loop)
}

function stopPerfMonitor() {
  if (perfRaf) {
    cancelAnimationFrame(perfRaf)
    perfRaf = null
  }
  perfBadSeconds = 0
}

function fallbackToClassic() {
  if (!isLiquid.value) return
  stopPerfMonitor()
  setSetting('theme.style', 'classic')
  themeStyle.value = 'classic'
  perfSnackbarText.value = '检测到 Liquid Glass 主题性能不足，已自动切回 Classworks 经典主题。'
  perfSnackbar.value = true
}

function undoPerfFallback() {
  perfSnackbar.value = false
  setSetting('theme.liquidLocked', false)
  setSetting('theme.style', 'liquid')
  themeStyle.value = 'liquid'
  syncThemeEffects()
}

function lockPerfFallback() {
  perfSnackbar.value = false
  setSetting('theme.liquidLocked', true)
  setSetting('theme.style', 'liquid')
  themeStyle.value = 'liquid'
  syncThemeEffects()
}

function syncThemeEffects() {
  applyThemeMode()
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('theme-liquid', isLiquid.value)
    document.body.classList.toggle('energy-saving', isEnergySaving.value)
    document.body.classList.remove('theme-fluent')
  }
  if (isLiquid.value) {
    // 真实 WebGL 液态玻璃：所有控件由合成器重绘（节能模式下不启用）
    if (!isEnergySaving.value) {
      enableGlassAutoApply()
      refreshGlassWallpaper()
    }
    startPerfMonitor()
  } else {
    disableGlassAutoApply()
    stopPerfMonitor()
  }
}

watch(themeStyle, () => {
  syncThemeEffects()
})

// Background reactive refs
const bgEnabled = ref(false)
const bgRequestedSrc = ref('')
const bgLoadedSrc = ref('')
const bgMediaKind = ref('image')
const bgBlur = ref(10)
const bgOpacity = ref(30)

const LAST_BG_KEY = 'classworks-last-bg-src'
let bgLoadToken = 0

// 动态背景：MP4 / MOV / WebM 等视频文件交给 <video> 播放，GIF 仍按图片处理
function isVideoBgSource(src) {
  if (!src) return false
  if (/^data:video\//i.test(src)) return true
  if (/^(blob|data):/i.test(src)) return false
  try {
    const u = new URL(src, window.location.href)
    return /\.(mp4|mov|m4v|webm|ogv)$/i.test(u.pathname)
  } catch {
    return /\.(mp4|mov|m4v|webm|ogv)$/i.test(src)
  }
}

const bgIsVideo = computed(() => bgMediaKind.value === 'video')

function readLastGoodBg() {
  try {
    return localStorage.getItem(LAST_BG_KEY) || ''
  } catch {
    return ''
  }
}

function writeLastGoodBg(src) {
  try {
    if (src) localStorage.setItem(LAST_BG_KEY, src)
  } catch {
    /* ignore quota errors */
  }
}

function withCacheBust(url, attempt) {
  if (!url || /^(data|blob):/i.test(url)) return url
  try {
    const u = new URL(url, window.location.href)
    u.searchParams.set('_cw_bg', `${Date.now()}_${attempt}`)
    return u.toString()
  } catch {
    const sep = url.includes('?') ? '&' : '?'
    return `${url}${sep}_cw_bg=${Date.now()}_${attempt}`
  }
}

function preloadImage(src, attempt = 0) {
  return new Promise((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = attempt === 0 ? src : withCacheBust(src, attempt)
  })
}

async function loadBackgroundSource(src, kind) {
  const token = ++bgLoadToken
  bgRequestedSrc.value = src || ''

  if (!src) {
    bgLoadedSrc.value = ''
    bgMediaKind.value = 'image'
    return
  }

  const isVideo = kind === 'video' || isVideoBgSource(src)
  bgMediaKind.value = isVideo ? 'video' : 'image'

  // 已经是当前显示的资源，无需重复加载
  if (src === bgLoadedSrc.value) return

  // 视频背景不做图片预加载，直接交给 <video> 元素播放
  if (isVideo) {
    bgLoadedSrc.value = src
    // blob: 地址只在本次会话有效，不能写进 last-good 缓存
    if (!/^blob:/i.test(src)) writeLastGoodBg(src)
    return
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    // 等待上一次图片加载的同时也要检查是否已被新的设置取代
    const ok = await preloadImage(src, attempt)
    if (token !== bgLoadToken) return
    if (ok) {
      bgLoadedSrc.value = src
      writeLastGoodBg(src)
      return
    }
    // 网络图片偶发失败时稍等后重试
    if (attempt < 2) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)))
  }

  if (token !== bgLoadToken) return
  // 所有重试都失败：保留上一张成功加载的图片，避免主界面空白
  const lastGood = readLastGoodBg()
  if (lastGood && lastGood !== bgLoadedSrc.value) {
    const ok = await preloadImage(lastGood, 0)
    if (token !== bgLoadToken) return
    if (ok) bgLoadedSrc.value = lastGood
  }
}

let bgSettingsVersion = 0

async function loadBgSettings() {
  const version = ++bgSettingsVersion
  bgEnabled.value = getSetting('background.enabled') || false
  const imageData = getSetting('background.imageData') || ''
  const url = getSetting('background.url') || ''
  const videoId = getSetting('background.videoId') || ''
  bgBlur.value = getSetting('background.blur') ?? 10
  bgOpacity.value = getSetting('background.opacity') ?? 30

  if (videoId) {
    const videoUrl = await getBackgroundVideoUrl(videoId)
    if (version !== bgSettingsVersion) return
    if (videoUrl) {
      loadBackgroundSource(videoUrl, 'video')
      return
    }
  }
  loadBackgroundSource(imageData || url)
}

function handleBgImageError() {
  // 资源自身加载失败（例如运行期间缓存失效）时尝试回退
  if (!bgEnabled.value) return
  if (bgMediaKind.value === 'video') {
    // 视频解码失败时不循环重试，留空等待用户重新选择背景
    bgLoadedSrc.value = ''
    bgMediaKind.value = 'image'
    return
  }
  const imageData = getSetting('background.imageData') || ''
  const url = getSetting('background.url') || ''
  bgLoadedSrc.value = ''
  loadBackgroundSource(imageData || url)
}

// 回到前台 / 网络恢复 / 从设置页返回时，确保网络背景重新加载
function refreshBackgroundIfNeeded() {
  if (!bgEnabled.value) return
  const imageData = getSetting('background.imageData') || ''
  const url = getSetting('background.url') || ''
  const videoId = getSetting('background.videoId') || ''
  if (!imageData && !url && !videoId) return
  if (!bgLoadedSrc.value) {
    loadBgSettings()
    return
  }
  if (bgMediaKind.value === 'image' && (imageData || url) && bgLoadedSrc.value !== (imageData || url)) {
    loadBgSettings()
  }
}

const vAppStyle = computed(() => {
  if (isLiquid.value) return { background: 'transparent' }
  if (!bgEnabled.value || !bgLoadedSrc.value) return {}
  return { background: 'transparent' }
})

const bgImageStyle = computed(() => ({
  filter: `blur(${bgBlur.value}px)`,
  // Scale slightly to hide blur edge artifacts
  transform: 'scale(1.05)',
}))

const bgOverlayStyle = computed(() => ({
  background: `rgba(0, 0, 0, ${bgOpacity.value / 100})`,
}))

let unwatchSettings = null

watch([bgEnabled, bgLoadedSrc], () => {
  if (isLiquid.value) refreshGlassWallpaper()
})

const onBeforeInstallPrompt = (e) => {
  e.preventDefault()
  window.deferredPwaPrompt = e
  window.dispatchEvent(new Event('pwa-prompt-ready'))
}

const onAppInstalled = () => {
  window.deferredPwaPrompt = null
  window.dispatchEvent(new Event('pwa-installed'))
}

const onVisibilityChange = () => {
  if (document.visibilityState === 'visible') refreshBackgroundIfNeeded()
}

onMounted(() => {
  // 应用保存的主题设置
  themeStyle.value = resolveTheme(getSetting('theme.style') || 'classic')
  syncThemeEffects()
  applyAccentColor(getSetting('theme.accentColor'))
  applyCardFont()
  applyCardGap()
  // 先加载自定义字体再应用字体设置，避免刷新后回退到默认字体
  loadCustomFonts().finally(() => applyFontSettings())
  window.addEventListener('classworks-pick-accent', pickAccentFromBackground)

  // 记录 PWA 版本并尝试保存本地快照（失败不影响使用）
  recordCurrentVersion().catch(() => {})
  checkUpdateLog()

  loadBgSettings()

  unwatchSettings = watchSettings((_, event) => {
    // If event detail is available (same-tab change), only reload on background keys
    const changedKey = event?.detail?.key
    if (!changedKey || changedKey.startsWith('background.')) {
      loadBgSettings()
      if (isLiquid.value) refreshGlassWallpaper()
    }
    if (!changedKey || changedKey.startsWith('font.')) {
      applyFontSettings()
    }
    if (!changedKey || changedKey === 'theme.mode' || changedKey === 'theme.style') {
      themeStyle.value = resolveTheme(getSetting('theme.style') || 'classic')
      applyThemeMode()
    }
    if (!changedKey || changedKey === 'theme.accentColor') {
      applyAccentColor(getSetting('theme.accentColor'))
    }
    if (!changedKey || changedKey === 'display.cardKaiti') {
      applyCardFont()
    }
    if (!changedKey || changedKey === 'layout.cardGap') {
      applyCardGap()
    }
    if (!changedKey || changedKey === 'performance.energySaving') {
      isEnergySaving.value = getSetting('performance.energySaving') === true
      if (isEnergySaving.value) {
        setSetting('theme.style', 'classic')
      }
      themeStyle.value = resolveTheme(getSetting('theme.style') || 'classic')
      syncThemeEffects()
    }
  })

  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  window.addEventListener('appinstalled', onAppInstalled)
  window.addEventListener('focus', refreshBackgroundIfNeeded)
  window.addEventListener('online', refreshBackgroundIfNeeded)
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onUnmounted(() => {
  if (unwatchSettings) unwatchSettings()
  stopPerfMonitor()
  disableGlassAutoApply()
  if (typeof document !== 'undefined') document.body.classList.remove('theme-liquid')
  if (typeof document !== 'undefined') document.body.classList.remove('energy-saving')
  if (typeof document !== 'undefined') document.body.classList.remove('theme-fluent')
  window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  window.removeEventListener('appinstalled', onAppInstalled)
  window.removeEventListener('focus', refreshBackgroundIfNeeded)
  window.removeEventListener('online', refreshBackgroundIfNeeded)
  window.removeEventListener('classworks-pick-accent', pickAccentFromBackground)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>
<style>
/* 全局样式（从 index.vue 迁移，确保全局可用且仅加载一次） */
@import '@/styles/index.scss';
@import '@/styles/transitions.scss';
@import '@/styles/global.scss';

.md3-enter-active,
.md3-leave-active {
  transition:
    opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1),
    transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.md3-enter-from {
  opacity: 0;
  transform: translateX(0.5vw);
}

.md3-leave-to {
  opacity: 0;
  transform: translateX(-0.5vw);
}

/* 自定义背景层 */
.app-background-image,
.app-background-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: -1;
  pointer-events: none;
}

.app-background-image {
  transform-origin: center center;
  overflow: hidden;
  will-change: transform, filter;
}

.app-background-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  transform-origin: center center;
}

/* ================= Liquid Glass 主题 ================= */
.liquid-wallpaper {
  position: fixed;
  inset: 0;
  z-index: -3;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  pointer-events: none;
}

.liquid-wallpaper-overlay {
  position: fixed;
  inset: 0;
  z-index: -2;
  pointer-events: none;
  /* 按文档要求：透明遮罩、模糊 0% */
  display: none;
}

body.theme-liquid {
  color: rgba(255, 255, 255, 0.92);
}

/* PWA 独立窗口（Edge 等）隐藏滚动条，避免右侧出现常驻滚动条 */
@media (display-mode: standalone) {
  html,
  body {
    scrollbar-width: none;
    -ms-overflow-style: none;
  }
  html::-webkit-scrollbar,
  body::-webkit-scrollbar,
  *::-webkit-scrollbar {
    width: 0;
    height: 0;
    display: none;
  }
}

/* 顶栏与侧栏同样玻璃化，让主题差异更明显 */
body.theme-liquid .v-app-bar {
  background: rgba(12, 16, 28, 0.55) !important;
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}

body.theme-liquid .v-navigation-drawer {
  background: rgba(12, 16, 28, 0.6) !important;
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
}

body.theme-liquid .v-container {
  background: transparent;
}

/* 浅色经典主题：纯色卡片，不使用任何高光/玻璃质感 */
body:not(.theme-liquid) .v-theme--light .v-card {
  /* 经典主题使用单一表面色，避免同一张卡片内出现渐变造成的色差 */
  background: rgb(var(--v-theme-surface)) !important;
  border-color: rgba(0, 0, 0, 0.08) !important;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

/* 深色经典主题：同样使用单一表面色，保证所有卡片颜色一致 */
body:not(.theme-liquid) .v-theme--dark .v-card {
  background: rgb(var(--v-theme-surface)) !important;
  border-color: rgba(255, 255, 255, 0.1) !important;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.24) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

/* 经典主题的作业卡片：保留约 72% 不透明度的毛玻璃，可透出壁纸但仍保证可读性 */
body:not(.theme-liquid) .glass-card {
  background: rgba(var(--v-theme-surface), 0.72) !important;
  backdrop-filter: blur(14px) saturate(140%);
  -webkit-backdrop-filter: blur(14px) saturate(140%);
  background-clip: padding-box;
  isolation: isolate;
}

body:not(.theme-liquid) .time-card,
body:not(.theme-liquid) .hitokoto-card,
body:not(.theme-liquid) .ci-bar,
body:not(.theme-liquid) .v-app-bar {
  /* 时间 / 一言 / 课程表 / 顶栏与作业卡片保持一致的透明度（72%） */
  background: rgba(var(--v-theme-surface), 0.72) !important;
  backdrop-filter: blur(14px) saturate(140%);
  -webkit-backdrop-filter: blur(14px) saturate(140%);
  background-clip: padding-box;
  isolation: isolate;
}

body:not(.theme-liquid) .v-theme--dark .time-card,
body:not(.theme-liquid) .v-theme--dark .hitokoto-card,
body:not(.theme-liquid) .v-theme--dark .ci-bar,
body:not(.theme-liquid) .v-theme--dark .v-app-bar {
  background: rgba(var(--v-theme-surface), 0.68) !important;
}

body:not(.theme-liquid) .v-theme--dark .glass-card {
  background: rgba(var(--v-theme-surface), 0.68) !important;
}

/* 下方空科目卡片与“点击添加作业”也使用主题设定的作业字体 */
body .empty-subjects,
body .empty-subjects *,
body .empty-subject-card,
body .empty-subject-card * {
  font-family: var(--cw-font-homework, inherit) !important;
}

/* 避免字号过大时内容溢出遮挡 */
body .glass-card .homework-text,
body .glass-card .homework-item {
  overflow-wrap: anywhere;
  word-break: break-word;
}

/* 百宝箱：作业卡片与时间卡片使用楷体 */
body.cards-kaiti .glass-card .homework-text,
body.cards-kaiti .glass-card .homework-item,
body.cards-kaiti .glass-card .v-card-text,
body.cards-kaiti .time-card,
body.cards-kaiti .time-card .time-display,
body.cards-kaiti .time-card .v-card-text {
  font-family: 'KaiTi', '楷体', 'STKaiti', 'Kaiti SC', 'SimKai', serif !important;
}

/* 作业卡片内部的列表/标题/正文保持透明，避免与卡片底色出现色差 */
body:not(.theme-liquid) .glass-card .v-list,
body:not(.theme-liquid) .glass-card .v-list-item,
body:not(.theme-liquid) .glass-card .v-card-title,
body:not(.theme-liquid) .glass-card .v-card-text {
  background: transparent !important;
}

/* 经典主题：清除所有液态玻璃残留（鼠标高光面、按钮立体高光、发光描边） */
body:not(.theme-liquid) .glow-track::before,
body:not(.theme-liquid) .glow-track:hover::before,
body:not(.theme-liquid) .glass-card::before,
body:not(.theme-liquid) .glass-card-shell::before {
  display: none !important;
}

body:not(.theme-liquid) .v-btn {
  box-shadow: none !important;
  text-shadow: none !important;
}

body:not(.theme-liquid) .v-btn::before {
  display: none !important;
}

/* 玻璃卡片（作业卡片由 WebGL 渲染，内部保持透明） */
body.theme-liquid .v-card:not(.glass-card),
body.theme-liquid .v-overlay-container .v-card {
  background:
    radial-gradient(120% 90% at 15% 0%, rgba(96, 165, 250, 0.18), transparent 55%),
    linear-gradient(135deg, rgba(30, 64, 110, 0.6), rgba(28, 36, 56, 0.5) 60%, rgba(58, 46, 92, 0.54)) !important;
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border-color: rgba(255, 255, 255, 0.16) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 10px 34px rgba(0, 0, 0, 0.35) !important;
}

body.theme-liquid .glass-card,
body.theme-liquid .glass-card .v-card-title,
body.theme-liquid .glass-card .v-card-text,
body.theme-liquid .glass-card .v-list {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

/* 按钮、输入框、列表等控件的玻璃化 */
body.theme-liquid .v-btn:not(.v-btn--variant-text):not(.v-btn--variant-plain) {
  background: rgba(255, 255, 255, 0.1) !important;
  backdrop-filter: blur(12px) saturate(150%);
  -webkit-backdrop-filter: blur(12px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18);
}

body.theme-liquid .v-field {
  background: rgba(18, 24, 38, 0.36) !important;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

body.theme-liquid .v-list:not(.homework-list),
body.theme-liquid .v-overlay-container .v-list {
  background: rgba(18, 24, 38, 0.4) !important;
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
}

body.theme-liquid .v-overlay-container .v-list-item:hover {
  background: rgba(255, 255, 255, 0.08);
}

/* ===== Liquid Glass：所有控件统一玻璃化（Apple 液态玻璃质感） ===== */
body.theme-liquid .v-chip,
body.theme-liquid .v-btn-toggle,
body.theme-liquid .v-tabs,
body.theme-liquid .v-alert,
body.theme-liquid .v-snackbar__wrapper,
body.theme-liquid .v-toolbar,
body.theme-liquid .v-expansion-panel,
body.theme-liquid .v-table,
body.theme-liquid .v-pagination,
body.theme-liquid .v-slider,
body.theme-liquid .v-selection-control,
body.theme-liquid .v-radio-group,
body.theme-liquid .v-checkbox,
body.theme-liquid .v-switch {
  background: rgba(255, 255, 255, 0.08) !important;
  backdrop-filter: blur(16px) saturate(170%);
  -webkit-backdrop-filter: blur(16px) saturate(170%);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

body.theme-liquid .v-chip {
  background: rgba(255, 255, 255, 0.12) !important;
  border-radius: 999px;
}

body.theme-liquid .v-btn {
  border-radius: 999px !important;
  overflow: hidden;
}

body.theme-liquid .v-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.24), transparent 45%);
  opacity: 0.7;
}

/* ===== 液态玻璃库参数对齐（liquid-glass-webgl） =====
   该库为 React / Next.js 实现，组件无法直接在 Vue 中复制；
   这里按其默认参数统一所有液态玻璃控件的模糊、饱和度、表面色与高光。 */
body.theme-liquid {
  --lg-blur: 18px;
  --lg-surface: rgba(255, 255, 255, 0.12);
  --lg-surface-strong: rgba(255, 255, 255, 0.18);
  --lg-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.22);
  --lg-shadow: 0 14px 40px rgba(0, 0, 0, 0.34);
}

body.theme-liquid .v-btn:not(.v-btn--variant-text):not(.v-btn--variant-plain),
body.theme-liquid .v-chip,
body.theme-liquid .v-field,
body.theme-liquid .v-list:not(.homework-list),
body.theme-liquid .v-alert,
body.theme-liquid .v-toolbar,
body.theme-liquid .v-app-bar,
body.theme-liquid .v-navigation-drawer,
body.theme-liquid .time-card,
body.theme-liquid .timetable-bar {
  -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(150%);
  backdrop-filter: blur(var(--lg-blur)) saturate(150%);
}

body.theme-liquid .v-tab {
  border-radius: 999px;
  color: rgba(255, 255, 255, 0.78);
}

body.theme-liquid .v-tab--selected {
  background: rgba(255, 255, 255, 0.16) !important;
  color: #fff !important;
}

body.theme-liquid .v-card:not(.glass-card),
body.theme-liquid .v-dialog .v-card:not(.glass-card),
body.theme-liquid .v-menu .v-card:not(.glass-card) {
  border-radius: 18px;
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.18) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.26),
    inset 0 -1px 0 rgba(255, 255, 255, 0.05),
    0 18px 48px rgba(0, 0, 0, 0.38) !important;
}

body.theme-liquid .v-app-bar {
  border-bottom: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

body.theme-liquid .v-overlay__scrim {
  background: rgba(6, 10, 18, 0.4) !important;
  backdrop-filter: blur(2px);
}

body.theme-liquid .v-field__outline {
  color: rgba(255, 255, 255, 0.28) !important;
}

body.theme-liquid .v-field__input,
body.theme-liquid .v-field input,
body.theme-liquid .v-field textarea {
  color: #fff !important;
}

body.theme-liquid .v-label,
body.theme-liquid .v-field-label {
  color: rgba(255, 255, 255, 0.72) !important;
}

body.theme-liquid .v-divider {
  border-color: rgba(255, 255, 255, 0.14) !important;
}

body.theme-liquid .v-divider {
  border-color: rgba(255, 255, 255, 0.14) !important;
}

body.theme-liquid .v-floating-toolbar,
body.theme-liquid .floating-toolbar {
  color: #fff;
}

/* ===== 深色主题下的组件配色（全局样式） =====
   注意：不要在 scoped 样式里写 :global(.v-theme--dark) .foo，
   该写法会被编译成裸 .v-theme--dark，导致整个应用根节点被改色。 */
.v-theme--dark .floating-toolbar {
  background: rgba(18, 18, 20, 0.72) !important;
  border-color: rgba(255, 255, 255, 0.12);
}

.v-theme--dark .toolbar-glass-shell:hover .floating-toolbar:not(.toolbar--liquid) {
  background: rgba(18, 18, 20, 0.85) !important;
}

.v-theme--dark .toolbar-btn:hover {
  background: rgba(255, 255, 255, 0.12) !important;
}

.v-theme--dark .side-action-btn {
  background: rgba(18, 18, 20, 0.9) !important;
  border-color: rgba(255, 255, 255, 0.12);
}

.v-theme--dark .homework-index {
  background: #123a6b;
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.28);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.35);
}

.v-theme--dark .timetable-bar:not(.tb-liquid):not(.tb-fluent) {
  background: linear-gradient(135deg, rgba(28, 32, 40, 0.92), rgba(20, 24, 32, 0.88)) !important;
  border-color: rgba(255, 255, 255, 0.1) !important;
  color: #eef2f8;
}

.v-theme--dark .tb-progress {
  background: rgba(96, 165, 250, 0.18);
}

.v-theme--dark .timetable-bar.tb-fluent {
  background: rgba(32, 32, 32, 0.84) !important;
}

/* ================= Fluent Design 3（Win11 风格） ================= */
body.theme-fluent {
  font-family: 'Microsoft YaHei', '微软雅黑', 'Segoe UI', 'PingFang SC', sans-serif;
}

body.theme-fluent .v-application {
  background: #f3f3f3 !important;
  color: #1b1b1b;
}

body.theme-fluent .v-theme--dark.v-application {
  background: #202020 !important;
  color: #f3f3f3;
}

body.theme-fluent .v-card:not([class*='bg-']) {
  border-radius: 8px !important;
  background: rgba(251, 251, 251, 0.92) !important;
  border: 1px solid rgba(0, 0, 0, 0.07) !important;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05) !important;
}

body.theme-fluent .v-theme--dark .v-card:not([class*='bg-']) {
  background: #2b2b2b !important;
  border-color: rgba(255, 255, 255, 0.08) !important;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3) !important;
}

body.theme-fluent .v-app-bar {
  background: rgba(243, 243, 243, 0.86) !important;
  backdrop-filter: blur(30px) saturate(180%);
  -webkit-backdrop-filter: blur(30px) saturate(180%);
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

body.theme-fluent .v-theme--dark .v-app-bar {
  background: rgba(32, 32, 32, 0.86) !important;
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

body.theme-fluent .v-navigation-drawer {
  background: rgba(243, 243, 243, 0.94) !important;
  border-right: 1px solid rgba(0, 0, 0, 0.06);
}

body.theme-fluent .v-theme--dark .v-navigation-drawer {
  background: rgba(32, 32, 32, 0.94) !important;
  border-right-color: rgba(255, 255, 255, 0.08);
}

body.theme-fluent .v-btn {
  border-radius: 4px !important;
  text-transform: none;
  letter-spacing: 0;
  font-weight: 500;
}

body.theme-fluent .v-btn--variant-flat:not(.v-btn--icon) {
  background: #0067c0 !important;
  color: #fff !important;
}

/* Fluent 主题下课程表浮窗：提高文字与进度条对比度 */
body.theme-fluent .timetable-bar {
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08) !important;
}

body.theme-fluent .timetable-bar .tb-lesson-name {
  color: #0067c0;
}

body.theme-fluent .v-theme--dark .timetable-bar .tb-lesson-name {
  color: #60cdff;
}

body.theme-fluent .timetable-bar .tb-badge {
  background: #0067c0;
}

body.theme-fluent .timetable-bar .tb-badge-next {
  background: #64748b;
}

body.theme-fluent .timetable-bar .tb-progress-fill {
  background: linear-gradient(90deg, #0067c0, #4cc2ff);
}

body.theme-fluent .timetable-bar .tb-countdown,
body.theme-fluent .timetable-bar .tb-date,
body.theme-fluent .timetable-bar .tb-weather-text {
  opacity: 0.85;
}

body.theme-fluent .v-list-item {
  border-radius: 4px;
  position: relative;
}

body.theme-fluent .settings-page .v-list-item--active {
  background: rgba(0, 103, 192, 0.09) !important;
  color: #0067c0 !important;
}

body.theme-fluent .settings-page .v-list-item--active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 18px;
  border-radius: 2px;
  background: #0067c0;
}

body.theme-fluent .v-field {
  border-radius: 4px !important;
  background: rgba(255, 255, 255, 0.7) !important;
}

body.theme-fluent .v-theme--dark .v-field {
  background: rgba(255, 255, 255, 0.06) !important;
}

body.theme-fluent .v-dialog .v-card,
body.theme-fluent .v-overlay-container .v-card {
  border-radius: 8px !important;
}

body.theme-fluent .v-chip {
  border-radius: 4px;
}

body.theme-fluent .settings-page .v-card {
  margin-bottom: 0;
}

body.theme-fluent .v-table {
  background: transparent !important;
}

/* ================= 真实 WebGL 液态玻璃（glassCompositor） ================= */
.cw-glass-canvas {
  position: fixed;
  top: 0;
  left: 0;
  z-index: -2;
  pointer-events: none;
  display: block;
}

.cw-glass-mirror {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
  z-index: -1;
  display: block;
}

/* 浮层内的玻璃容器需要建立层叠上下文，玻璃画布才能落在内容之下 */
.cw-glass-owner {
  position: relative !important;
  z-index: 0;
  isolation: isolate;
  background: transparent !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

body.theme-liquid.cw-webgl-glass .v-card:not(.glass-card),
body.theme-liquid.cw-webgl-glass .v-list:not(.homework-list),
body.theme-liquid.cw-webgl-glass .v-alert,
body.theme-liquid.cw-webgl-glass .v-toolbar,
body.theme-liquid.cw-webgl-glass .v-app-bar,
body.theme-liquid.cw-webgl-glass .v-navigation-drawer,
body.theme-liquid.cw-webgl-glass .time-card,
body.theme-liquid.cw-webgl-glass .timetable-bar,
body.theme-liquid.cw-webgl-glass .v-expansion-panel,
body.theme-liquid.cw-webgl-glass .v-expansion-panel-title,
body.theme-liquid.cw-webgl-glass .v-snackbar__wrapper,
body.theme-liquid.cw-webgl-glass .v-tabs,
body.theme-liquid.cw-webgl-glass .v-data-table,
body.theme-liquid.cw-webgl-glass .v-overlay-container .v-card {
  background: transparent !important;
  background-image: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  box-shadow: none !important;
}

body.theme-liquid.cw-webgl-glass .v-chip,
body.theme-liquid.cw-webgl-glass .v-field {
  background: transparent !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-color: rgba(255, 255, 255, 0.2) !important;
}

/* 玻璃控件内部保持透明，避免出现双重底色 */
body.theme-liquid.cw-webgl-glass .v-card .v-card-title,
body.theme-liquid.cw-webgl-glass .v-card .v-card-text,
body.theme-liquid.cw-webgl-glass .v-card .v-card-actions,
body.theme-liquid.cw-webgl-glass .v-list-item,
body.theme-liquid.cw-webgl-glass .v-toolbar__content,
body.theme-liquid.cw-webgl-glass .v-navigation-drawer .v-list {
  background: transparent !important;
}

body.theme-liquid.cw-webgl-glass .v-overlay__scrim {
  background: rgba(6, 10, 18, 0.28) !important;
  backdrop-filter: none !important;
}

/* 浮层玻璃首帧未完成前的兜底底色，避免弹窗瞬间闪白 */
body.theme-liquid .v-overlay-container .v-card {
  background-color: rgba(16, 22, 34, 0.72);
}

/* 开关 / 选择框在玻璃主题下必须完全不透明，避免出现“白框”和半透明控件 */
body.cw-webgl-glass .v-switch .v-switch__track,
body.cw-webgl-glass .v-selection-control__input,
body.cw-webgl-glass .v-checkbox .v-selection-control__input {
  opacity: 1 !important;
}

body.cw-webgl-glass .v-switch .v-switch__thumb,
body.cw-webgl-glass .v-selection-control__input > .v-icon {
  opacity: 1 !important;
}

/* 开关 / 复选：去掉玻璃主题下多出的白框与半透明轨道 */
body.theme-liquid .v-switch .v-switch__track {
  border: none !important;
  background-color: rgba(255, 255, 255, 0.24) !important;
  opacity: 1 !important;
}

body.theme-liquid .v-switch.v-switch--selected .v-switch__track {
  background-color: rgb(var(--v-theme-primary)) !important;
}

body.theme-liquid .v-switch .v-switch__thumb {
  background-color: #fff !important;
  border: none !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4) !important;
}

body.theme-liquid .v-selection-control__input {
  outline: none !important;
}

/* PWA 独立模式下去掉右侧页面滚动条 */
@media (display-mode: standalone) {
  html,
  body {
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  html::-webkit-scrollbar,
  body::-webkit-scrollbar,
  .v-application__wrap::-webkit-scrollbar {
    width: 0;
    height: 0;
    display: none;
  }
}

/* ================= 自定义文本字体 ================= */
body.font-homework-custom .glass-card .homework-text,
body.font-homework-custom .glass-card .homework-item,
body.font-homework-custom .glass-card .homework-list .v-list-item-title,
body.font-homework-custom .glass-card .v-card-text,
body.font-homework-custom .homework-edit-dialog textarea,
body.font-homework-custom .homework-edit-dialog input {
  font-family: var(--cw-font-homework) !important;
}

body.font-timecard-custom .time-card,
body.font-timecard-custom .time-card *,
body.font-timecard-custom .fullscreen-time-card,
body.font-timecard-custom .fullscreen-time-card * {
  font-family: var(--cw-font-timecard) !important;
}

body.font-other-custom,
body.font-other-custom .v-application {
  font-family: var(--cw-font-other) !important;
}


</style>
