<template>
  <div ref="root" class="liquid-glass" :class="{ 'liquid-glass--fallback': fallback }">
    <canvas ref="canvas" class="liquid-glass__canvas" />
    <div class="liquid-glass__tint" />
    <div class="liquid-glass__content">
      <slot />
    </div>
  </div>
</template>

<script>
import { createLiquidGlassRenderer } from './liquidGlassRenderer'
import { initGlassWallpaper, onGlassImage } from './glassContext'

function parseRadiusPair(value, width, height) {
  const parts = String(value || '')
    .trim()
    .split(/\s+/)
  const rxRaw = parts[0] ?? '0'
  const ryRaw = parts[1] ?? rxRaw

  const toPx = (raw, ref) => {
    const s = String(raw || '').trim()
    if (s.endsWith('%')) {
      const pct = Number.parseFloat(s.slice(0, -1))
      return Number.isFinite(pct) ? (pct / 100) * ref : 0
    }
    const n = Number.parseFloat(s)
    return Number.isFinite(n) ? n : 0
  }

  const rx = toPx(rxRaw, width)
  const ry = toPx(ryRaw, height)
  return Math.min(rx, ry)
}

export default {
  name: 'LiquidGlass',
  props: {
    blurRadiusPx: {
      type: Number,
      default: 14,
    },
    edgeMapStart: {
      type: Number,
      default: 0.9,
    },
    edgeMapMaxPx: {
      type: Number,
      default: 28,
    },
  },
  data() {
    return {
      fallback: false,
      visible: true,
    }
  },
  mounted() {
    initGlassWallpaper()
    this.setup()
  },
  beforeUnmount() {
    this.teardown()
  },
  methods: {
    setup() {
      const canvas = this.$refs.canvas
      if (!canvas) return

      try {
        this.renderer = createLiquidGlassRenderer(canvas)
      } catch (error) {
        console.warn('Liquid Glass WebGL 初始化失败，使用 CSS 回退：', error)
        this.fallback = true
        return
      }

      this.onContextLost = (event) => {
        event.preventDefault()
        this.fallback = true
      }
      canvas.addEventListener('webglcontextlost', this.onContextLost)

      this.unsubscribeImage = onGlassImage((img) => {
        if (!this.renderer) return
        this.renderer.setImage(img)
        this.requestRender()
      })

      this.ro = new ResizeObserver(() => this.requestRender())
      this.ro.observe(this.$refs.root)

      this.io = new IntersectionObserver(
        (entries) => {
          this.visible = entries[0]?.isIntersecting ?? true
          if (this.visible) this.requestRender()
        },
        { threshold: 0 },
      )
      this.io.observe(this.$refs.root)

      window.addEventListener('scroll', this.handleViewportChange, true)
      window.addEventListener('resize', this.handleViewportChange)
      this.requestRender()
    },

    teardown() {
      if (this.raf) {
        cancelAnimationFrame(this.raf)
        this.raf = null
      }
      if (this.unsubscribeImage) this.unsubscribeImage()
      if (this.ro) this.ro.disconnect()
      if (this.io) this.io.disconnect()
      window.removeEventListener('scroll', this.handleViewportChange, true)
      window.removeEventListener('resize', this.handleViewportChange)
      if (this.$refs.canvas && this.onContextLost) {
        this.$refs.canvas.removeEventListener('webglcontextlost', this.onContextLost)
      }
      if (this.renderer) {
        this.renderer.dispose()
        this.renderer = null
      }
    },

    handleViewportChange() {
      this.requestRender()
    },

    requestRender() {
      if (this.raf || this.fallback) return
      this.raf = requestAnimationFrame(() => {
        this.raf = null
        if (!this.visible) return
        this.renderNow()
      })
    },

    renderNow() {
      const root = this.$refs.root
      if (!this.renderer || !root) return

      const rect = root.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const style = window.getComputedStyle(root)
      const rTL = parseRadiusPair(style.borderTopLeftRadius, rect.width, rect.height)
      const rTR = parseRadiusPair(style.borderTopRightRadius, rect.width, rect.height)
      const rBR = parseRadiusPair(style.borderBottomRightRadius, rect.width, rect.height)
      const rBL = parseRadiusPair(style.borderBottomLeftRadius, rect.width, rect.height)
      const borderRadiusPx = Math.max(0, Math.min(rTL, rTR, rBR, rBL))

      const edgeRatio = Math.max(0, Math.min(1, this.edgeMapStart))
      const edgeMapStartPx = Math.min(borderRadiusPx, edgeRatio * borderRadiusPx)

      this.renderer.resize(rect.width, rect.height, dpr)
      this.renderer.render({
        dpr,
        containerSizePx: { x: window.innerWidth, y: window.innerHeight },
        capsuleTopLeftPx: { x: rect.left, y: rect.top },
        capsuleSizePx: { x: rect.width, y: rect.height },
        blurRadiusPx: this.blurRadiusPx,
        edgeMapStartPx,
        edgeMapMaxPx: this.edgeMapMaxPx,
        borderRadiusPx,
      })
    },
  },
}
</script>

<style scoped>
.liquid-glass {
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.28),
    inset 0 -1px 0 rgba(255, 255, 255, 0.06),
    0 10px 34px rgba(0, 0, 0, 0.35);
  isolation: isolate;
}

.liquid-glass__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
}

.liquid-glass__tint {
  position: absolute;
  inset: 0;
  pointer-events: none;
  /* Apple Liquid Glass：顶部高光 + 轻微色散边缘 + 冷调底色 */
  background:
    radial-gradient(130% 90% at 18% 0%, rgba(255, 255, 255, 0.3) 0%, transparent 52%),
    radial-gradient(90% 70% at 100% 100%, rgba(120, 190, 255, 0.16) 0%, transparent 60%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.02) 40%),
    rgba(16, 22, 36, 0.22);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.42),
    inset 0 -1px 0 rgba(255, 255, 255, 0.08);
  z-index: 1;
}

.liquid-glass::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
  box-shadow:
    inset 0 0 24px rgba(160, 210, 255, 0.1),
    inset 0 0 1px rgba(255, 255, 255, 0.6);
  z-index: 1;
}

.liquid-glass__content {
  position: relative;
  z-index: 2;
  width: 100%;
  height: 100%;
}

.liquid-glass--fallback {
  background: rgba(18, 24, 38, 0.45);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
}

.liquid-glass--fallback .liquid-glass__canvas {
  display: none;
}
</style>
