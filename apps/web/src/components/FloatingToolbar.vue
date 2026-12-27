<template>
  <div class="floating-toolbar-layer">
    <!-- 折叠后的恢复按钮 -->
    <v-slide-y-transition>
      <v-btn
        v-if="collapsed"
        class="toolbar-restore"
        :style="floatStyle"
        color="primary"
        elevation="6"
        icon="mdi-tune-variant"
        rounded="circle"
        size="small"
        title="展开工具栏（可拖动）"
        @pointerdown="startDrag($event, true)"
      />
    </v-slide-y-transition>

    <v-slide-y-transition>
      <glass-panel v-show="!collapsed" class="toolbar-glass-shell" :style="floatStyle">
        <v-card
          :class="{ 'toolbar--liquid': themeStyle === 'liquid', 'toolbar-dragging': dragging }"
          class="floating-toolbar"
          elevation="4"
          rounded="xl"
        >
          <div class="drag-handle" title="拖动可移动，双击恢复默认位置" @pointerdown="startDrag" @dblclick="resetPosition">
            <v-icon icon="mdi-drag-vertical" size="18" />
          </div>

          <v-btn-group class="toolbar-buttons" variant="text">
            <v-btn
              v-ripple
              title="查看昨天"
              class="toolbar-btn"
              icon="mdi-chevron-left"
              variant="text"
              @click="$emit('prev-day')"
            />
            <v-btn
              v-ripple
              :title="compact ? '关闭紧凑模式' : '紧凑模式'"
              class="toolbar-btn"
              :color="compact ? 'primary' : undefined"
              :icon="compact ? 'mdi-arrow-expand-vertical' : 'mdi-arrow-collapse-vertical'"
              variant="text"
              @click="$emit('toggle-compact')"
            />
            <v-menu :close-on-content-click="false" :location="menuLocation">
              <template #activator="{ props }">
                <v-btn
                  v-ripple
                  v-bind="props"
                  title="切换主题"
                  class="toolbar-btn"
                  icon="mdi-palette"
                  variant="text"
                />
              </template>
              <v-list class="theme-menu" density="compact">
                <v-list-item
                  :active="themeStyle === 'classic'"
                  color="primary"
                  @click="$emit('set-theme', 'classic')"
                >
                  <template #prepend>
                    <v-icon> mdi-book-open-page-variant </v-icon>
                  </template>
                  <v-list-item-title>Classworks 经典</v-list-item-title>
                  <v-list-item-subtitle>保持原版主题</v-list-item-subtitle>
                </v-list-item>
                <v-list-item
                  :active="themeStyle === 'liquid'"
                  color="primary"
                  @click="$emit('set-theme', 'liquid')"
                >
                  <template #prepend>
                    <v-icon> mdi-liquid-spot </v-icon>
                  </template>
                  <v-list-item-title>Liquid Glass 液态玻璃</v-list-item-title>
                  <v-list-item-subtitle>macOS 26 风格毛玻璃</v-list-item-subtitle>
                </v-list-item>
                <v-divider class="my-1" />
                <div class="px-4 py-2">
                  <div class="text-caption mb-2">深浅色</div>
                  <v-btn-toggle
                    :model-value="themeMode"
                    color="primary"
                    density="comfortable"
                    divided
                    mandatory
                    variant="outlined"
                    @update:model-value="setThemeMode"
                  >
                    <v-btn value="dark" size="small">
                      <v-icon start icon="mdi-moon-waning-crescent" />
                      深色
                    </v-btn>
                    <v-btn value="light" size="small">
                      <v-icon start icon="mdi-white-balance-sunny" />
                      浅色
                    </v-btn>
                  </v-btn-toggle>
                </div>
                <v-divider class="my-1" />
                <v-list-item @click="setEnergySaving(!energySaving)">
                  <template #prepend>
                    <v-icon> mdi-leaf </v-icon>
                  </template>
                  <v-list-item-title>节能模式</v-list-item-title>
                  <v-list-item-subtitle>关闭动态玻璃与动画，适合低配一体机</v-list-item-subtitle>
                  <template #append>
                    <v-switch
                      :model-value="energySaving"
                      color="primary"
                      density="compact"
                      hide-details
                      @click.stop
                      @update:model-value="setEnergySaving"
                    />
                  </template>
                </v-list-item>
                <v-divider class="my-1" />
                <v-list-item @click="$emit('toggle-performance-monitor')">
                  <template #prepend>
                    <v-icon> mdi-speedometer </v-icon>
                  </template>
                  <v-list-item-title>性能监测</v-list-item-title>
                  <v-list-item-subtitle>帧率 / 内存 / 长任务</v-list-item-subtitle>
                </v-list-item>
                <v-divider class="my-1" />
                <v-list-item @click="setHandwriting(!handwriting)">
                  <template #prepend>
                    <v-icon> mdi-fountain-pen-tip </v-icon>
                  </template>
                  <v-list-item-title>一言手写字体</v-list-item-title>
                  <v-list-item-subtitle>英文 Inkfree · 中文华文行楷</v-list-item-subtitle>
                  <template #append>
                    <v-switch
                      :model-value="handwriting"
                      color="primary"
                      density="compact"
                      hide-details
                      @click.stop
                      @update:model-value="setHandwriting"
                    />
                  </template>
                </v-list-item>
                <v-divider class="my-1" />
                <div class="px-4 py-2">
                  <div class="text-caption mb-2">文本字体</div>
                  <v-select
                    v-for="field in fontFields"
                    :key="field.key"
                    v-model="fontValues[field.key]"
                    :items="fontOptions"
                    :label="field.label"
                    class="mb-2"
                    density="compact"
                    hide-details
                    variant="outlined"
                    @update:model-value="setFont(field.key, $event)"
                  />
                </div>
                <v-divider class="my-1" />
                <div class="px-3 py-2">
                  <div class="text-caption mb-2">强调色</div>
                  <div class="d-flex flex-wrap align-center" style="gap: 6px">
                    <button
                      v-for="color in accentPresets"
                      :key="color"
                      class="accent-dot"
                      :style="{ background: color }"
                      :title="color"
                      type="button"
                      @click.stop="setAccent(color)"
                    />
                    <label class="accent-custom" title="自定义颜色">
                      <input v-model="accentColor" type="color" @change="setAccent(accentColor)" />
                    </label>
                    <v-btn
                      density="comfortable"
                      prepend-icon="mdi-eyedropper"
                      size="small"
                      variant="text"
                      @click.stop="pickAccent"
                    >
                      从壁纸取色
                    </v-btn>
                  </div>
                </div>
              </v-list>
            </v-menu>
            <v-btn
              v-ripple
              :disabled="fontSize <= 16"
              title="减小字号"
              class="toolbar-btn toolbar-font-btn"
              variant="text"
              @click="$emit('zoom', 'out')"
            >
              A-
            </v-btn>
            <v-btn
              v-ripple
              :disabled="fontSize >= 34"
              title="增大字号"
              class="toolbar-btn toolbar-font-btn"
              variant="text"
              @click="$emit('zoom', 'up')"
            >
              A+
            </v-btn>
            <v-btn
              v-ripple
              title="隐藏工具栏"
              class="toolbar-btn toolbar-collapse-btn"
              icon="mdi-eye-off-outline"
              variant="text"
              @click="collapsed = true"
            />
            <v-menu :close-on-content-click="false" :location="menuLocation">
              <template #activator="{ props }">
                <v-btn
                  v-ripple
                  v-bind="props"
                  title="选择日期"
                  class="toolbar-btn"
                  icon="mdi-calendar"
                  variant="text"
                />
              </template>
              <v-card border class="date-picker-card">
                <v-date-picker
                  :model-value="selectedDate"
                  color="primary"
                  @update:model-value="handleDateSelect"
                />
              </v-card>
            </v-menu>
            <v-btn
              v-ripple
              :loading="loading"
              title="刷新数据"
              class="toolbar-btn"
              icon="mdi-refresh"
              variant="text"
              @click="$emit('refresh')"
            />
            <v-btn
              v-if="!isToday"
              v-ripple
              title="查看明天"
              class="toolbar-btn"
              icon="mdi-chevron-right"
              variant="text"
              @click="$emit('next-day')"
            />
          </v-btn-group>
        </v-card>
      </glass-panel>
    </v-slide-y-transition>

    <!-- Side Action Button -->
    <v-slide-x-reverse-transition>
      <v-btn
        v-if="!isToday && managing"
        :loading="copyToTodayLoading"
        :disabled="copyToTodayLoading"
        class="side-action-btn"
        color="primary"
        elevation="4"
        prepend-icon="mdi-content-copy"
        rounded="xl"
        size="large"
        text="复制作业内容到今天"
        @click="$emit('copy-to-today')"
      >
        复制到今天
      </v-btn>
    </v-slide-x-reverse-transition>
  </div>
</template>

<script>
import GlassPanel from '@/components/glass/GlassPanel.vue'
import { getSetting, setSetting, watchSettings } from '@/utils/settings'
import { getFontOptions, loadCustomFonts, setFontSetting } from '@/utils/fonts'

const POS_KEY = 'classworks-floating-toolbar-pos-v2'
const AUTO_MINIMIZE_DELAY = 60 * 1000

export default {
  name: 'FloatingToolbar',
  components: { GlassPanel },
  props: {
    loading: {
      type: Boolean,
      default: false,
    },
    unreadCount: {
      type: Number,
      default: 0,
    },
    selectedDate: {
      type: [String, Date],
      required: true,
    },
    isToday: {
      type: Boolean,
      required: true,
    },
    copyToTodayLoading: {
      type: Boolean,
      default: false,
    },
    themeStyle: {
      type: String,
      default: 'classic',
    },
    compact: {
      type: Boolean,
      default: false,
    },
    fontSize: {
      type: Number,
      default: 28,
    },
    autoFont: {
      type: Boolean,
      default: false,
    },
    managing: {
      type: Boolean,
      default: false,
    },
  },
  emits: [
    'set-theme',
    'prev-day',
    'zoom',
    'toggle-compact',
    'date-select',
    'refresh',
    'next-day',
    'copy-to-today',
    'toggle-performance-monitor',
    'set-font-size',
    'toggle-auto-font',
  ],
  data() {
    return {
      collapsed: false,
      dragging: false,
      dragMoved: false,
      expandOnClick: false,
      pos: { x: null, y: null },
      dragStart: { x: 0, y: 0 },
      origin: { x: 0, y: 0 },
      size: { width: 0, height: 0 },
      resizeObserver: null,
      accentColor: getSetting('theme.accentColor') || '#1976d2',
      themeMode: getSetting('theme.mode') || 'dark',
      accentPresets: ['#1976d2', '#7c4dff', '#00a86b', '#ff7043', '#e91e63', '#00acc1'],
      autoMinimize: getSetting('display.toolbarAutoMinimize') === true,
      handwriting: getSetting('hitokoto.handwriting') === true,
      energySaving: getSetting('performance.energySaving') === true,
      autoMinimized: false,
      rememberedPos: null,
      idleTimer: null,
      unwatchSettings: null,
      fontOptions: getFontOptions(),
      fontFields: [
        { key: 'font.homework', label: '作业文本' },
        { key: 'font.timecard', label: '时间卡片' },
        { key: 'font.other', label: '其他文本' },
      ],
      fontValues: {
        'font.homework': getSetting('font.homework'),
        'font.timecard': getSetting('font.timecard'),
        'font.other': getSetting('font.other'),
      },
    }
  },
  computed: {
    floatStyle() {
      if (this.pos.x == null || this.pos.y == null) return {}
      return {
        left: `${this.pos.x}px`,
        top: `${this.pos.y}px`,
        bottom: 'auto',
        transform: 'none',
      }
    },
    effectiveSize() {
      if (this.collapsed) return { width: 40, height: 40 }
      return this.size
    },
    // 浮窗靠近右侧时，菜单改为右对齐展开，避免超出屏幕
    menuLocation() {
      if (this.pos.x == null) return 'bottom'
      const width = this.effectiveSize.width || 300
      return this.pos.x + width / 2 > window.innerWidth / 2 ? 'bottom end' : 'bottom start'
    },
  },
  watch: {
    collapsed() {
      this.$nextTick(() => {
        this.measure()
        if (this.pos.x != null) {
          this.pos = this.clampPosition(this.pos.x, this.pos.y)
          // 自动收起时保留吸附位置，不覆盖隐藏前记录的坐标
          if (!this.autoMinimized) this.savePosition()
        }
      })
      if (this.collapsed) this.clearIdleTimer()
      else this.startIdleTimer()
    },
  },
  mounted() {
    this.restorePosition()
    this.$nextTick(() => {
      this.measure()
      this.observeSize()
    })
    window.addEventListener('resize', this.onResize)
    window.addEventListener('pointerdown', this.onUserActivity, true)
    window.addEventListener('keydown', this.onUserActivity, true)
    this.unwatchSettings = watchSettings(() => {
      this.energySaving = getSetting('performance.energySaving') === true
      const next = getSetting('display.toolbarAutoMinimize') === true
      if (next === this.autoMinimize) return
      this.autoMinimize = next
      if (next) this.startIdleTimer()
      else this.clearIdleTimer()
    })
    this.startIdleTimer()
    loadCustomFonts().then(() => {
      this.fontOptions = getFontOptions()
    })
  },
  beforeUnmount() {
    this.clearIdleTimer()
    if (this.unwatchSettings) this.unwatchSettings()
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('pointerdown', this.onUserActivity, true)
    window.removeEventListener('keydown', this.onUserActivity, true)
    window.removeEventListener('pointermove', this.onDragMove)
    window.removeEventListener('pointerup', this.endDrag)
    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
      this.resizeObserver = null
    }
  },
  methods: {
    onUserActivity() {
      if (!this.autoMinimize || this.collapsed) return
      this.startIdleTimer()
    },
    startIdleTimer() {
      this.clearIdleTimer()
      if (!this.autoMinimize || this.collapsed) return
      this.idleTimer = setTimeout(() => {
        this.autoMinimizeNow()
      }, AUTO_MINIMIZE_DELAY)
    },
    clearIdleTimer() {
      if (this.idleTimer) {
        clearTimeout(this.idleTimer)
        this.idleTimer = null
      }
    },
    autoMinimizeNow() {
      if (this.collapsed || this.dragging) return
      this.measure()
      this.rememberedPos = { x: this.pos.x, y: this.pos.y }
      this.autoMinimized = true
      this.collapsed = true
      // 收起后吸附到左下角，避免遮挡主界面内容
      this.pos = { x: 0, y: Math.max(0, window.innerHeight - 48) }
    },
    restoreAfterAutoMinimize() {
      if (!this.autoMinimized) return
      this.autoMinimized = false
      if (this.rememberedPos) {
        this.pos = this.clampPosition(this.rememberedPos.x, this.rememberedPos.y)
        this.savePosition()
      }
      this.rememberedPos = null
    },
    handleDateSelect(newDate) {
      this.$emit('date-select', newDate)
    },
    setAccent(color) {
      if (!/^#[0-9a-fA-F]{6}$/.test(color)) return
      this.accentColor = color
      setSetting('theme.accentColor', color)
    },
    setHandwriting(value) {
      this.handwriting = value === true
      setSetting('hitokoto.handwriting', this.handwriting)
    },
    setEnergySaving(value) {
      this.energySaving = value === true
      setSetting('performance.energySaving', this.energySaving)
    },
    setFont(key, value) {
      this.fontValues[key] = value
      setFontSetting(key, value)
    },
    setThemeMode(value) {
      if (!value) return
      this.themeMode = value
      setSetting('theme.mode', value)
    },
    pickAccent() {
      window.dispatchEvent(new CustomEvent('classworks-pick-accent'))
      setTimeout(() => {
        this.accentColor = getSetting('theme.accentColor') || this.accentColor
      }, 400)
    },
    observeSize() {
      if (typeof ResizeObserver === 'undefined') return
      const el = this.$el?.querySelector('.floating-toolbar')
      if (!el || this.resizeObserver) return
      this.resizeObserver = new ResizeObserver(() => {
        this.measure()
        if (this.pos.x != null) {
          this.pos = this.clampPosition(this.pos.x, this.pos.y)
          this.savePosition()
        }
      })
      this.resizeObserver.observe(el)
    },
    measure() {
      if (this.collapsed) {
        this.size = { width: 40, height: 40 }
        return
      }
      const el = this.$el?.querySelector('.floating-toolbar')
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        this.size = { width: rect.width, height: rect.height }
      }
      if (this.pos.x == null || this.pos.y == null) this.resetPosition()
    },
    defaultPosition() {
      const width = this.effectiveSize.width || 300
      const height = this.effectiveSize.height || 48
      return {
        x: Math.max(8, Math.round((window.innerWidth - width) / 2)),
        // 默认停在页面底部，保持原来工具栏的位置
        y: Math.max(8, window.innerHeight - height - 24),
      }
    },
    resetPosition() {
      this.pos = this.defaultPosition()
      this.savePosition()
    },
    clampPosition(x, y) {
      const width = this.effectiveSize.width || 300
      const height = this.effectiveSize.height || 48
      const maxX = Math.max(0, window.innerWidth - width)
      const maxY = Math.max(0, window.innerHeight - height)
      let nextX = Math.min(Math.max(0, x), maxX)
      let nextY = Math.min(Math.max(0, y), maxY)
      // 贴近边缘时吸附，保证可以完全停靠在最右侧 / 最底部
      if (maxX - nextX <= 10) nextX = maxX
      if (nextX <= 10) nextX = 0
      if (maxY - nextY <= 10) nextY = maxY
      if (nextY <= 10) nextY = 0
      return { x: nextX, y: nextY }
    },
    restorePosition() {
      try {
        const raw = localStorage.getItem(POS_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Number.isFinite(parsed?.x) && Number.isFinite(parsed?.y)) {
            this.pos = parsed
            return
          }
        }
      } catch {
        /* ignore */
      }
      this.pos = { x: null, y: null }
    },
    savePosition() {
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(this.pos))
      } catch {
        /* ignore */
      }
    },
    startDrag(event, expandOnClick = false) {
      if (event.button != null && event.button !== 0) return
      this.measure()
      this.dragging = true
      this.dragMoved = false
      this.expandOnClick = expandOnClick
      this.dragStart = { x: event.clientX, y: event.clientY }
      this.origin = { x: this.pos.x || 0, y: this.pos.y || 0 }
      window.addEventListener('pointermove', this.onDragMove)
      window.addEventListener('pointerup', this.endDrag)
      window.addEventListener('pointercancel', this.endDrag)
      event.preventDefault()
    },
    onDragMove(event) {
      if (!this.dragging) return
      const dx = event.clientX - this.dragStart.x
      const dy = event.clientY - this.dragStart.y
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) this.dragMoved = true
      this.pos = this.clampPosition(this.origin.x + dx, this.origin.y + dy)
    },
    endDrag() {
      this.dragging = false
      window.removeEventListener('pointermove', this.onDragMove)
      window.removeEventListener('pointerup', this.endDrag)
      window.removeEventListener('pointercancel', this.endDrag)
      this.savePosition()
      if (this.expandOnClick && !this.dragMoved) {
        this.collapsed = false
        this.restoreAfterAutoMinimize()
      }
      this.expandOnClick = false
    },
    onResize() {
      this.measure()
      if (this.pos.x != null) this.pos = this.clampPosition(this.pos.x, this.pos.y)
      this.savePosition()
    },
  },
}
</script>

<style scoped>
.floating-toolbar-layer {
  position: fixed;
  inset: 0;
  z-index: 100;
  pointer-events: none;
}

.toolbar-glass-shell {
  position: fixed;
  border-radius: 16px;
  pointer-events: auto;
  transition: box-shadow 0.2s ease;
  max-width: calc(100vw - 16px);
}

.floating-toolbar {
  position: relative;
  background: rgba(255, 255, 255, 0.72) !important;
  backdrop-filter: blur(18px) saturate(180%);
  -webkit-backdrop-filter: blur(18px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.4);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.16) !important;
  display: flex;
  align-items: center;
  padding: 2px 4px 2px 0;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
}

.toolbar-dragging {
  cursor: grabbing;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.26) !important;
}

.drag-handle {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  height: 36px;
  cursor: grab;
  color: rgba(var(--v-theme-on-surface), 0.45);
  border-right: 1px solid rgba(var(--v-border-color), 0.12);
  touch-action: none;
}

.drag-handle:active {
  cursor: grabbing;
}

.toolbar--liquid {
  background: rgba(18, 24, 38, 0.45) !important;
  border-color: rgba(255, 255, 255, 0.22) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.25),
    0 10px 30px rgba(0, 0, 0, 0.32) !important;
  color: #fff;
}

.toolbar-buttons {
  display: flex;
  align-items: center;
}

.toolbar-btn {
  margin: 0 1px;
}

.toolbar-font-btn {
  min-width: 42px !important;
  padding: 0 8px !important;
  font-size: 0.92rem;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.toolbar-btn:hover {
  background: rgba(var(--v-theme-primary), 0.08) !important;
  transform: scale(1.05);
}

.toolbar-btn:active {
  transform: scale(0.95);
}

.accent-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.75);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  cursor: pointer;
  padding: 0;
}

.accent-custom {
  display: inline-flex;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid rgba(255, 255, 255, 0.75);
  cursor: pointer;
}

.accent-custom input {
  width: 150%;
  height: 150%;
  margin: -25%;
  padding: 0;
  border: 0;
  cursor: pointer;
}

.toolbar-restore {
  position: fixed;
  pointer-events: auto;
  z-index: 101;
  opacity: 0.95;
  touch-action: none;
  cursor: grab;
}

.toolbar-restore:active {
  cursor: grabbing;
}

/* Liquid 主题：去掉玻璃外层多余白色包边 */
.toolbar-glass-shell :deep(.liquid-glass) {
  border-color: transparent !important;
  box-shadow: none !important;
}

.toolbar-glass-shell :deep(.liquid-glass__tint) {
  box-shadow: none !important;
}

.toolbar--liquid {
  border: 0 !important;
  box-shadow: none !important;
}

.side-action-btn {
  position: fixed;
  bottom: 24px;
  right: 24px;
  pointer-events: auto;
  z-index: 101;
  background: rgb(var(--v-theme-primary)) !important;
  color: rgb(var(--v-theme-on-primary)) !important;
  backdrop-filter: blur(12px);
  border: 1px solid rgba(var(--v-theme-primary), 0.35);
}

.date-picker-card {
  border-radius: 16px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.94) !important;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

@media (max-width: 600px) {
  .toolbar-glass-shell {
    max-width: calc(100vw - 12px);
  }

  .floating-toolbar {
    padding: 1px;
  }

  .drag-handle {
    padding: 0 2px;
  }

  .toolbar-btn {
    margin: 0;
    min-width: 38px;
  }

  .side-action-btn {
    bottom: 76px;
    right: 12px;
  }
}

/* Dark mode support */
@media (prefers-color-scheme: dark) {
  .floating-toolbar {
    background: rgba(28, 28, 32, 0.82) !important;
    border: 1px solid rgba(255, 255, 255, 0.12);
  }

  .date-picker-card {
    background: rgba(28, 28, 32, 0.94) !important;
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .side-action-btn {
    background: rgb(var(--v-theme-primary)) !important;
    border: 1px solid rgba(var(--v-theme-primary), 0.35);
    color: rgb(var(--v-theme-on-primary)) !important;
  }
}

/* 主题面板加大，避免字号 / 字体选择过于局促 */
.theme-menu {
  min-width: 340px;
  max-width: min(420px, 92vw);
}
</style>
