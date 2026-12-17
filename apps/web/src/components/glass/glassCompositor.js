/**
 * 液态玻璃合成器（真实 WebGL 折射，不是 CSS 毛玻璃）
 *
 * 架构：
 * - 一个全屏 WebGL 画布固定在壁纸之上、页面内容之下（z-index: -2）；
 * - 先把壁纸按 object-fit: cover 上传为纹理，做两遍可分离高斯模糊；
 * - 然后为每个注册的控件按其真实圆角矩形做一次「透镜折射 + 边缘高光 + 色散」绘制；
 * - 弹窗 / 菜单等浮层在页面之上，无法被全屏画布覆盖，因此为它们单独挂一张 2D 画布，
 *   把同一 WebGL 上下文渲染出的该区域像素拷贝进浮层内部（仍然是着色器输出）。
 */
import VERT from './shaders/liquidGlass.vert.glsl?raw'
import BLUR_H_FRAG from './shaders/glassBlurH.frag.glsl?raw'
import BLUR_V_FRAG from './shaders/glassBlurV.frag.glsl?raw'
import SURFACE_FRAG from './shaders/glassSurface.frag.glsl?raw'
import { ensureGlassWallpaper, getGlassState, onGlassImage } from './glassContext'
import {
  GLASS_LOW_POWER_FRAME_MS,
  isLowPowerDevice,
  subscribeGlassScroll,
} from './glassScrollSync'

const KERNEL_MAX_RADIUS = 64
const BLUR_RADIUS_PX = 18
const MAX_SURFACES = 260
const OVERLAY_ROOT = '.v-overlay-container'

function compileShader(gl, type, source) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Failed to create shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error'
    gl.deleteShader(shader)
    throw new Error(log)
  }
  return shader
}

function createProgram(gl, vertSrc, fragSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc)
  const program = gl.createProgram()
  if (!program) throw new Error('Failed to create program')
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.bindAttribLocation(program, 0, 'a_pos')
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'Unknown program link error'
    throw new Error(log)
  }
  return program
}

function buildKernel(radiusPx) {
  const r = Math.max(0, radiusPx)
  const radius = Math.min(KERNEL_MAX_RADIUS, Math.max(1, Math.floor(r) + 1))
  const sigma = Math.max(r * 0.5, 0.001)
  const kernel = new Float32Array(KERNEL_MAX_RADIUS)
  let sum = 0
  for (let i = 0; i < radius; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma))
    kernel[i] = w
    sum += i === 0 ? w : 2 * w
  }
  if (sum > 0) {
    for (let i = 0; i < radius; i++) kernel[i] /= sum
  }
  return { radius, kernel }
}

function parseRadius(value) {
  const list = String(value || '')
    .trim()
    .split(/\s+/)
    .map((item) => {
      if (item.endsWith('%')) return Number.parseFloat(item) / 100
      const n = Number.parseFloat(item)
      return Number.isFinite(n) ? n : 0
    })
  if (!list.length) return 0
  if (list.some((item) => item > 0 && item <= 1)) return -1 // 百分比，交给调用方用尺寸换算
  return Math.max(...list.filter((n) => Number.isFinite(n)))
}

export function createGlassCompositor() {
  const canvas = document.createElement('canvas')
  canvas.className = 'cw-glass-canvas'
  canvas.setAttribute('aria-hidden', 'true')

  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  if (!gl) throw new Error('WebGL not supported')

  const blurProgramH = createProgram(gl, VERT, BLUR_H_FRAG)
  const blurProgramV = createProgram(gl, VERT, BLUR_V_FRAG)
  const surfaceProgram = createProgram(gl, VERT, SURFACE_FRAG)

  const loc = {
    hImage: gl.getUniformLocation(blurProgramH, 'u_image'),
    hViewport: gl.getUniformLocation(blurProgramH, 'u_viewportPx'),
    hImageSize: gl.getUniformLocation(blurProgramH, 'u_imageSizePx'),
    hDirection: gl.getUniformLocation(blurProgramH, 'u_directionPx'),
    hRadius: gl.getUniformLocation(blurProgramH, 'u_radius'),
    hKernel: gl.getUniformLocation(blurProgramH, 'u_kernel[0]'),
    vTex: gl.getUniformLocation(blurProgramV, 'u_tex'),
    vViewport: gl.getUniformLocation(blurProgramV, 'u_viewportPx'),
    vDirection: gl.getUniformLocation(blurProgramV, 'u_directionPx'),
    vRadius: gl.getUniformLocation(blurProgramV, 'u_radius'),
    vKernel: gl.getUniformLocation(blurProgramV, 'u_kernel[0]'),
    sBlurTex: gl.getUniformLocation(surfaceProgram, 'u_blurTex'),
    sViewport: gl.getUniformLocation(surfaceProgram, 'u_viewportPx'),
    sRectOrigin: gl.getUniformLocation(surfaceProgram, 'u_rectOriginPx'),
    sRectSize: gl.getUniformLocation(surfaceProgram, 'u_rectSizePx'),
    sEdgeStart: gl.getUniformLocation(surfaceProgram, 'u_edgeMapStartPx'),
    sEdgeMax: gl.getUniformLocation(surfaceProgram, 'u_edgeMapMaxPx'),
    sRadius: gl.getUniformLocation(surfaceProgram, 'u_borderRadiusPx'),
    sPress: gl.getUniformLocation(surfaceProgram, 'u_press'),
    sVelocity: gl.getUniformLocation(surfaceProgram, 'u_velocity'),
    sAlpha: gl.getUniformLocation(surfaceProgram, 'u_surfaceAlpha'),
  }

  const vbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  )
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  function makeTexture(unit) {
    const tex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    return tex
  }

  function makeTarget(tex) {
    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return fbo
  }

  const imageTex = makeTexture(0)
  const tempTex = makeTexture(1)
  const blurTex = makeTexture(2)
  const tempFbo = makeTarget(tempTex)
  const blurFbo = makeTarget(blurTex)

  gl.useProgram(blurProgramH)
  gl.uniform1i(loc.hImage, 0)
  gl.useProgram(blurProgramV)
  gl.uniform1i(loc.vTex, 1)
  gl.useProgram(surfaceProgram)
  gl.uniform1i(loc.sBlurTex, 2)

  const state = {
    image: null,
    imageVersion: -1,
    width: 0,
    height: 0,
    dpr: 1,
    blurW: 0,
    blurH: 0,
    blurDirty: true,
    raf: null,
    springRaf: null,
    running: false,
    frameCount: 0,
    lowPower: false,
    scrolling: false,
    skipMirrors: false,
    lastRenderAt: 0,
    scrollUnsub: null,
  }

  const surfaces = new Map()

  function schedule() {
    if (!state.running || state.raf) return
    state.raf = requestAnimationFrame(() => {
      state.raf = null
      render()
    })
  }

  function ensureSize() {
    const width = Math.max(1, window.innerWidth)
    const height = Math.max(1, window.innerHeight)
    // 低端设备滚动时降低采样倍率，减少每帧像素量
    const maxDpr = state.lowPower ? 1.5 : 2
    const dpr = Math.min(maxDpr, window.devicePixelRatio || 1)
    if (width === state.width && height === state.height && dpr === state.dpr) return false
    state.width = width
    state.height = height
    state.dpr = dpr
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    state.blurW = Math.max(1, Math.round((width * dpr) / 2))
    state.blurH = Math.max(1, Math.round((height * dpr) / 2))
    for (const tex of [tempTex, blurTex]) {
      gl.activeTexture(gl.TEXTURE0 + (tex === tempTex ? 1 : 2))
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        state.blurW,
        state.blurH,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      )
    }
    state.blurDirty = true
    return true
  }

  function uploadImage() {
    const glassState = getGlassState()
    if (!glassState.image) return false
    if (state.image === glassState.image && state.imageVersion === glassState.version) return false
    state.image = glassState.image
    state.imageVersion = glassState.version
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, imageTex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, state.image)
    } catch (error) {
      console.warn('液态玻璃壁纸纹理上传失败：', error)
      return false
    }
    state.blurDirty = true
    return true
  }

  function updateBlur() {
    if (!state.blurDirty) return
    if (!state.image) return
    state.blurDirty = false

    const { radius, kernel } = buildKernel(BLUR_RADIUS_PX)

    gl.bindFramebuffer(gl.FRAMEBUFFER, tempFbo)
    gl.viewport(0, 0, state.blurW, state.blurH)
    gl.disable(gl.BLEND)
    gl.useProgram(blurProgramH)
    gl.uniform2f(loc.hViewport, state.width, state.height)
    gl.uniform2f(loc.hImageSize, state.image.naturalWidth || 1, state.image.naturalHeight || 1)
    gl.uniform2f(loc.hDirection, 1, 0)
    gl.uniform1i(loc.hRadius, radius)
    gl.uniform1fv(loc.hKernel, kernel)
    gl.drawArrays(gl.TRIANGLES, 0, 6)

    gl.bindFramebuffer(gl.FRAMEBUFFER, blurFbo)
    gl.viewport(0, 0, state.blurW, state.blurH)
    gl.useProgram(blurProgramV)
    gl.uniform2f(loc.vViewport, state.width, state.height)
    gl.uniform2f(loc.vDirection, 0, 1)
    gl.uniform1i(loc.vRadius, radius)
    gl.uniform1fv(loc.vKernel, kernel)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  function readRadius(rec, rect) {
    if (rec.radiusOverride > 0) return rec.radiusOverride
    const cached = rec.radius
    if (cached !== null) return cached
    let value = 18
    try {
      const style = window.getComputedStyle(rec.el)
      const raw = parseRadius(style.borderTopLeftRadius)
      value = raw < 0 ? rect.width * 0.5 : raw
    } catch {
      /* ignore */
    }
    rec.radius = value
    return value
  }

  function drawSurface(rec, rect) {
    const radius = readRadius(rec, rect)
    const edgeStart = Math.max(1, Math.min(radius, 24))
    const edgeMax = Math.max(6, Math.min(radius * 1.4, 32))

    gl.viewport(
      Math.round(rect.x * state.dpr),
      Math.round((state.height - rect.y - rect.height) * state.dpr),
      Math.max(1, Math.round(rect.width * state.dpr)),
      Math.max(1, Math.round(rect.height * state.dpr)),
    )
    gl.useProgram(surfaceProgram)
    gl.uniform2f(loc.sViewport, state.width, state.height)
    gl.uniform2f(loc.sRectOrigin, rect.x, rect.y)
    gl.uniform2f(loc.sRectSize, rect.width, rect.height)
    gl.uniform1f(loc.sEdgeStart, edgeStart)
    gl.uniform1f(loc.sEdgeMax, edgeMax)
    gl.uniform1f(loc.sRadius, radius)
    gl.uniform1f(loc.sPress, Math.max(0, Math.min(1, rec.press)))
    gl.uniform2f(loc.sVelocity, rec.velocity.x, rec.velocity.y)
    gl.uniform1f(loc.sAlpha, rec.alpha)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }

  function visibleRect(rec) {
    const el = rec.el
    if (!el || !el.isConnected) return null
    if (rec.kind === 'mirror' && rec.canvas && rec.canvas.parentNode !== el) {
      // 浮层内容被 Vue 重新渲染后，把镜像画布重新挂回容器
      el.insertBefore(rec.canvas, el.firstChild)
    }
    const rect = el.getBoundingClientRect()
    if (rect.width < 6 || rect.height < 6) return null
    if (rect.bottom < -40 || rect.top > state.height + 40) return null
    if (rect.right < -40 || rect.left > state.width + 40) return null
    return rect
  }

  function blitMirror(rec) {
    const rect = rec.rect
    if (!rect) return
    const w = Math.max(1, Math.round(rect.width * state.dpr))
    const h = Math.max(1, Math.round(rect.height * state.dpr))
    if (rec.canvas.width !== w || rec.canvas.height !== h) {
      rec.canvas.width = w
      rec.canvas.height = h
    }
    const ctx = rec.ctx2d
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(
      canvas,
      Math.round(rect.x * state.dpr),
      Math.round(rect.y * state.dpr),
      w,
      h,
      0,
      0,
      w,
      h,
    )
  }

  function render() {
    if (!state.running) return
    ensureSize()
    uploadImage()
    updateBlur()

    state.lastRenderAt = performance.now()
    state.frameCount += 1
    if (state.frameCount % 30 === 0) {
      // 圆角缓存定期失效，避免样式变化后一直用旧值
      for (const rec of surfaces.values()) rec.radius = null
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.disable(gl.BLEND)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    const mirrors = []
    for (const rec of surfaces.values()) {
      const rect = visibleRect(rec)
      rec.rect = rect
      if (!rect) continue
      drawSurface(rec, rect)
      if (rec.kind === 'mirror') mirrors.push(rec)
    }
    // 低端设备滚动期间跳过浮层镜像拷贝（滚动结束后会补一帧完整渲染）
    if (!state.skipMirrors) {
      for (const rec of mirrors) blitMirror(rec)
    }

    // 只有真正完成一次带壁纸的着色器绘制后，才让 CSS 把控件底色交给 WebGL；
    // 否则保留 CSS 回退样式，避免出现没有玻璃的透明卡片。
    if (state.image && !document.body.classList.contains('cw-webgl-glass')) {
      document.body.classList.add('cw-webgl-glass')
    }
  }

  // ---- 按压 / 指针弹簧（液态玻璃的形变反馈） ----
  function stepSpring(now) {
    state.springRaf = null
    const dt = Math.min(0.032, Math.max(0.001, (now - (state.springLast || now)) / 1000))
    state.springLast = now
    let active = false
    for (const rec of surfaces.values()) {
      const stiffness = 170
      const damping = 20
      const accel = stiffness * (rec.pressTarget - rec.press) - damping * rec.pressVelocity
      rec.pressVelocity += accel * dt
      rec.press += rec.pressVelocity * dt
      if (rec.press < 0) {
        rec.press = 0
        rec.pressVelocity = 0
      }
      const decay = Math.exp(-6 * dt)
      rec.velocity.x *= decay
      rec.velocity.y *= decay
      if (
        Math.abs(rec.pressTarget - rec.press) > 0.002 ||
        Math.abs(rec.pressVelocity) > 0.02 ||
        Math.abs(rec.velocity.x) > 0.02 ||
        Math.abs(rec.velocity.y) > 0.02
      ) {
        active = true
      } else {
        rec.press = rec.pressTarget
        rec.pressVelocity = 0
        rec.velocity.x = 0
        rec.velocity.y = 0
      }
    }
    schedule()
    if (active) state.springRaf = requestAnimationFrame(stepSpring)
  }

  function startSpring() {
    if (state.springRaf) return
    state.springLast = performance.now()
    state.springRaf = requestAnimationFrame(stepSpring)
  }

  let pressed = null
  let lastPointer = { x: 0, y: 0 }

  function onPointerDown(event) {
    pressed = null
    for (const rec of surfaces.values()) {
      if (rec.el === event.target || rec.el.contains?.(event.target)) {
        pressed = rec
        rec.pressTarget = 1
      }
    }
    lastPointer = { x: event.clientX, y: event.clientY }
    if (pressed) startSpring()
  }

  function onPointerMove(event) {
    if (!pressed) return
    pressed.velocity.x = (event.clientX - lastPointer.x) * 0.05
    pressed.velocity.y = (event.clientY - lastPointer.y) * 0.05
    lastPointer = { x: event.clientX, y: event.clientY }
    startSpring()
  }

  function onPointerUp() {
    let any = false
    for (const rec of surfaces.values()) {
      if (rec.pressTarget !== 0) {
        rec.pressTarget = 0
        any = true
      }
    }
    pressed = null
    if (any) startSpring()
  }

  function onResize() {
    // 只有尺寸变化才需要重做整屏模糊；滚动时壁纸位置不变，复用模糊纹理即可
    state.blurDirty = true
    schedule()
  }

  function onGlassScrollChange({ scrolling, lowPower }) {
    state.scrolling = scrolling
    state.lowPower = lowPower
    state.skipMirrors = scrolling && lowPower
    if (scrolling && lowPower) {
      // 低端设备滚动期间按 30fps 上限重绘，避免每帧都刷全部玻璃
      if (state.lastRenderAt && performance.now() - state.lastRenderAt < GLASS_LOW_POWER_FRAME_MS) {
        return
      }
    }
    schedule()
  }

  function start() {
    if (state.running) return
    state.running = true
    const host = document.querySelector('.v-application') || document.body
    host.appendChild(canvas)
    state.unsubscribeImage = onGlassImage(() => {
      state.blurDirty = true
      schedule()
    })
    state.lowPower = isLowPowerDevice()
    state.scrollUnsub = subscribeGlassScroll(onGlassScrollChange)
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      document.body.classList.remove('cw-webgl-glass')
    })
    window.addEventListener('resize', onResize)
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerup', onPointerUp, { passive: true })
    window.addEventListener('pointercancel', onPointerUp, { passive: true })
    ensureGlassWallpaper()
    schedule()
    // 首帧后壁纸可能还没加载完，再补一帧
    setTimeout(schedule, 400)
    setTimeout(schedule, 1600)
  }

  function stop() {
    if (!state.running) return
    state.running = false
    if (state.raf) cancelAnimationFrame(state.raf)
    if (state.springRaf) cancelAnimationFrame(state.springRaf)
    state.raf = null
    state.springRaf = null
    if (state.unsubscribeImage) {
      state.unsubscribeImage()
      state.unsubscribeImage = null
    }
    if (state.scrollUnsub) {
      state.scrollUnsub()
      state.scrollUnsub = null
    }
    window.removeEventListener('resize', onResize)
    window.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)
    document.body.classList.remove('cw-webgl-glass')
    for (const rec of surfaces.values()) detach(rec)
    surfaces.clear()
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas)
  }

  function detach(rec) {
    if (rec.ro) {
      rec.ro.disconnect()
      rec.ro = null
    }
    if (rec.kind === 'mirror') {
      rec.canvas.remove()
      rec.el?.classList?.remove('cw-glass-owner')
    }
  }

  function register(el, options = {}) {
    if (!el || surfaces.has(el) || surfaces.size >= MAX_SURFACES) return () => {}
    if (el.closest('.liquid-glass')) return () => {}
    const inOverlay = Boolean(el.closest(OVERLAY_ROOT))
    const rec = {
      el,
      kind: inOverlay ? 'mirror' : 'main',
      canvas: null,
      ctx2d: null,
      rect: null,
      radius: null,
      radiusOverride: Number(options.radius) || 0,
      alpha: options.alpha ?? 1,
      press: 0,
      pressTarget: 0,
      pressVelocity: 0,
      velocity: { x: 0, y: 0 },
    }
    if (inOverlay) {
      const mirror = document.createElement('canvas')
      mirror.className = 'cw-glass-mirror'
      mirror.setAttribute('aria-hidden', 'true')
      el.insertBefore(mirror, el.firstChild)
      el.classList.add('cw-glass-owner')
      rec.canvas = mirror
      rec.ctx2d = mirror.getContext('2d')
    }
    // 卡片内容变化（如一言文字变长、展开详情）时高度会变，需要立即重绘玻璃
    if (typeof ResizeObserver !== 'undefined') {
      rec.ro = new ResizeObserver(() => schedule())
      rec.ro.observe(el)
    }
    surfaces.set(el, rec)
    schedule()
    return () => unregister(el)
  }

  function unregister(el) {
    const rec = surfaces.get(el)
    if (!rec) return
    detach(rec)
    surfaces.delete(el)
    schedule()
  }

  function setWallpaperChanged() {
    state.blurDirty = true
    schedule()
  }

  function invalidate() {
    state.blurDirty = true
    for (const rec of surfaces.values()) rec.radius = null
    schedule()
  }

  return {
    start,
    stop,
    register,
    unregister,
    invalidate,
    setWallpaperChanged,
    get running() {
      return state.running
    },
    get surfaceCount() {
      return surfaces.size
    },
  }
}

let singleton = null

export function getGlassCompositor() {
  if (singleton) return singleton
  try {
    singleton = createGlassCompositor()
  } catch (error) {
    console.warn('液态玻璃 WebGL 合成器初始化失败：', error)
    singleton = null
  }
  return singleton
}
