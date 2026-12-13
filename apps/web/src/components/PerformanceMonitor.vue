<template>
  <v-card v-if="modelValue" class="perf-monitor" elevation="10" rounded="xl" width="270">
    <v-card-title class="d-flex align-center py-2">
      <v-icon class="mr-2" color="primary" icon="mdi-speedometer" size="small" />
      <span class="text-subtitle-1">性能监测</span>
      <v-spacer />
      <v-btn icon="mdi-close" size="x-small" variant="text" @click="close" />
    </v-card-title>
    <v-divider />
    <v-card-text class="py-2">
      <div class="metric">
        <span>帧率</span>
        <strong :class="fpsClass">{{ fps }} FPS</strong>
      </div>
      <div class="metric">
        <span>帧耗时</span>
        <strong>{{ frameMs }} ms</strong>
      </div>
      <div class="metric">
        <span>JS 堆内存</span>
        <strong>{{ heapText }}</strong>
      </div>
      <div class="metric">
        <span>DOM 节点</span>
        <strong>{{ domNodes }}</strong>
      </div>
      <div class="metric">
        <span>长任务（近 1 分钟）</span>
        <strong>{{ longTasks }}</strong>
      </div>
      <div class="metric">
        <span>网络</span>
        <strong>{{ online ? '在线' : '离线' }}</strong>
      </div>
      <div class="metric">
        <span>WebGL</span>
        <strong>{{ webglText }}</strong>
      </div>
    </v-card-text>
  </v-card>
</template>

<script>
export default {
  name: 'PerformanceMonitor',
  props: {
    modelValue: Boolean,
  },
  emits: ['update:modelValue'],
  data() {
    return {
      fps: 0,
      frameMs: 0,
      heapText: '不可用',
      domNodes: 0,
      longTasks: 0,
      online: navigator.onLine,
      webglText: '检测中',
      raf: null,
      timer: null,
      lastFrame: 0,
      frames: 0,
      windowStart: 0,
      longTaskEntries: [],
    }
  },
  computed: {
    fpsClass() {
      if (this.fps >= 50) return 'text-success'
      if (this.fps >= 30) return 'text-warning'
      return 'text-error'
    },
  },
  watch: {
    modelValue(value) {
      if (value) this.start()
      else this.stop()
    },
  },
  mounted() {
    if (this.modelValue) this.start()
  },
  beforeUnmount() {
    this.stop()
  },
  methods: {
    close() {
      this.$emit('update:modelValue', false)
    },
    start() {
      this.stop()
      this.online = navigator.onLine
      this.lastFrame = performance.now()
      this.windowStart = this.lastFrame
      this.frames = 0
      this.detectWebgl()

      const loop = (now) => {
        this.raf = requestAnimationFrame(loop)
        const delta = now - this.lastFrame
        this.lastFrame = now
        if (delta > 0 && delta < 1000) {
          this.frames++
          this.frameMs = delta.toFixed(1)
        }
        const elapsed = now - this.windowStart
        if (elapsed >= 500) {
          this.fps = Math.round((this.frames * 1000) / elapsed)
          this.frames = 0
          this.windowStart = now
        }
      }
      this.raf = requestAnimationFrame(loop)

      this.timer = setInterval(() => {
        this.domNodes = document.getElementsByTagName('*').length
        const memory = performance.memory
        this.heapText = memory
          ? `${(memory.usedJSHeapSize / 1024 / 1024).toFixed(1)} / ${(
              memory.jsHeapSizeLimit /
              1024 /
              1024
            ).toFixed(0)} MB`
          : '不可用'
        this.online = navigator.onLine
      }, 1000)

      this.onLongTask = (entries) => {
        const cutoff = performance.now() - 60000
        this.longTaskEntries.push(...entries)
        this.longTaskEntries = this.longTaskEntries.filter((entry) => entry.startTime >= cutoff)
        this.longTasks = this.longTaskEntries.length
      }
      try {
        this.longTaskObserver = new window.PerformanceObserver(this.onLongTask)
        this.longTaskObserver.observe({ entryTypes: ['longtask'] })
      } catch {
        this.longTasks = 0
      }
    },
    stop() {
      if (this.raf) {
        cancelAnimationFrame(this.raf)
        this.raf = null
      }
      if (this.timer) {
        clearInterval(this.timer)
        this.timer = null
      }
      if (this.longTaskObserver) {
        this.longTaskObserver.disconnect()
        this.longTaskObserver = null
      }
    },
    detectWebgl() {
      try {
        const canvas = document.createElement('canvas')
        const gl = canvas.getContext('webgl')
        this.webglText = gl ? gl.getParameter(gl.VERSION) : '不可用'
      } catch {
        this.webglText = '不可用'
      }
    },
  },
}
</script>

<style scoped>
.perf-monitor {
  position: fixed;
  top: 72px;
  right: 16px;
  z-index: 120;
  background: rgba(20, 26, 40, 0.86) !important;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #eef2ff;
}

.metric {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.8rem;
  padding: 3px 0;
  opacity: 0.92;
}

.metric strong {
  font-variant-numeric: tabular-nums;
}
</style>
