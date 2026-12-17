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
import { subscribeGlassScroll } from './glassScrollSync'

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
      press: 0,
      pressTarget: 0,
      pressVelocity: 0,
      pointerVelocity: { x: 0, y: 0 },
      pointerActive: false,
      pointerX: 0,
      pointerY: 0,
      springRaf: null,
      springLast: 0,
      scrollStalled: false,
      lowPower: false,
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

      // 低端设备滚动期间暂停折射重绘，滚动结束后补一帧，避免拖动时掉帧
      this.unsubscribeScroll = subscribeGlassScroll(({ scrolling, lowPower }) => {
        this.lowPower = lowPower
        this.scrollStalled = scrolling && lowPower
        if (this.scrollStalled) return
        this.requestRender()
      })
      window.addEventListener('resize', this.handleViewportChange)

      this.onPointerDown = this.handlePointerDown
      this.onPointerMove = this.handlePointerMove
      this.onPointerUp = this.handlePointerUp
      this.$refs.root.addEventListener('pointerdown', this.onPointerDown, { passive: true })
      window.addEventListener('pointermove', this.onPointerMove, { passive: true })
      window.addEventListener('pointerup', this.onPointerUp, { passive: true })
      window.addEventListener('pointercancel', this.onPointerUp, { passive: true })

      this.requestRender()
    },

    teardown() {
      if (this.raf) {
        cancelAnimationFrame(this.raf)
        this.raf = null
      }
      if (this.springRaf) {
        cancelAnimationFrame(this.springRaf)
        this.springRaf = null
      }
      if (this.$refs.root && this.onPointerDown) {
        this.$refs.root.removeEventListener('pointerdown', this.onPointerDown)
      }
      if (this.onPointerMove) window.removeEventListener('pointermove', this.onPointerMove)
      if (this.onPointerUp) {
        window.removeEventListener('pointerup', this.onPointerUp)
        window.removeEventListener('pointercancel', this.onPointerUp)
      }
      if (this.unsubscribeImage) this.unsubscribeImage()
      if (this.unsubscribeScroll) {
        this.unsubscribeScroll()
        this.unsubscribeScroll = null
      }
      if (this.ro) this.ro.disconnect()
      if (this.io) this.io.disconnect()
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

    handlePointerDown(event) {
      this.pointerActive = true
      this.pointerX = event.clientX
      this.pointerY = event.clientY
      this.pressTarget = 1
      this.startSpring()
    },

    handlePointerMove(event) {
      if (!this.pointerActive) return
      const dx = event.clientX - this.pointerX
      const dy = event.clientY - this.pointerY
      this.pointerX = event.clientX
      this.pointerY = event.clientY
      this.pointerVelocity.x = dx * 0.06
      this.pointerVelocity.y = dy * 0.06
      this.startSpring()
    },

    handlePointerUp() {
      if (!this.pointerActive && this.pressTarget === 0) return
      this.pointerActive = false
      this.pressTarget = 0
      this.startSpring()
    },

    startSpring() {
      if (this.springRaf || this.fallback) return
      this.springLast = performance.now()
      this.springRaf = requestAnimationFrame(this.stepSpring)
    },

    stepSpring(now) {
      this.springRaf = null
      const dt = Math.min(0.032, Math.max(0.001, (now - this.springLast) / 1000))
      this.springLast = now

      const stiffness = 180
      const damping = 22
      const accel =
        stiffness * (this.pressTarget - this.press) - damping * this.pressVelocity
      this.pressVelocity += accel * dt
      this.press += this.pressVelocity * dt
      if (this.press < 0) {
        this.press = 0
        this.pressVelocity = 0
      }

      const decay = Math.exp(-7 * dt)
      this.pointerVelocity.x *= decay
      this.pointerVelocity.y *= decay

      this.requestRender()

      const settled =
        Math.abs(this.pressTarget - this.press) < 0.002 &&
        Math.abs(this.pressVelocity) < 0.02 &&
        Math.abs(this.pointerVelocity.x) < 0.02 &&
        Math.abs(this.pointerVelocity.y) < 0.02

      if (!settled) {
        this.springRaf = requestAnimationFrame(this.stepSpring)
      } else {
        this.press = this.pressTarget
        this.pressVelocity = 0
        this.pointerVelocity.x = 0
        this.pointerVelocity.y = 0
        this.requestRender()
      }
    },

    requestRender() {
      // 低端设备滚动中不重绘，滚动结束的广播会再次调用这里
      if (this.scrollStalled) return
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

      const dpr = Math.min(this.lowPower ? 1.5 : 2, window.devicePixelRatio || 1)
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
        press: this.press,
        velocity: this.pointerVelocity,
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
