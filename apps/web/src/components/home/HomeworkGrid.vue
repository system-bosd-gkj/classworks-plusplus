<template>
  <div ref="gridContainer" class="grid-masonry" :class="{ 'grid-compact': compact }">
    <TransitionGroup name="grid">
      <div
        v-for="item in visibleItems"
        :key="item.key"
        ref="items"
        :data-key="item.key"
        :style="{
          order: item.order,
        }"
        class="grid-item"
      >
        <!-- 时间卡片 -->
        <div v-if="item.type === 'time'">
          <time-card />
        </div>

        <!-- 一言卡片 -->
        <div v-else-if="item.type === 'hitokoto'">
          <hitokoto-card />
        </div>

        <!-- 考试卡片 -->
        <div v-else-if="item.type === 'exam'">
          <concise-exam-card
            :exam-id="item.data.examId"
            :content-style="contentStyle"
            @click="$emit('open-exam-detail', item.data.examId)"
          />
        </div>

        <!-- 出勤卡片 -->
        <v-card
          v-else-if="item.type === 'attendance'"
          :class="{
            'glow-highlight': highlightedCards[item.key],
            'cursor-not-allowed': isEditingDisabled,
            'cursor-pointer': !isEditingDisabled,
          }"
          border
          class="glow-track"
          @click="handleCardClick('attendance', null)"
          @mousemove="handleMouseMove"
          @touchmove="handleTouchMove"
        >
          <v-card-title class="d-flex align-center">
            <v-icon class="mr-2" color="primary" icon="mdi-account-group" />
            出勤统计
          </v-card-title>
          <v-card-text>
            <div class="d-flex justify-space-between align-center mb-2">
              <span>应到/实到</span>
              <span class="text-h6">
                {{ item.data.total - item.data.exclude.length }}/{{
                  item.data.total -
                  item.data.absent.length -
                  !getSetting('display.lateStudentsArePresent') * item.data.late.length -
                  item.data.exclude.length
                }}
              </span>
            </div>
            <v-divider class="mb-2" />

            <div v-if="item.data.absent.length > 0" class="mb-2">
              <div class="text-error text-caption mb-1">请假 ({{ item.data.absent.length }})</div>
              <div class="d-flex flex-wrap" style="gap: 4px">
                <v-chip
                  v-for="name in item.data.absent"
                  :key="name"
                  color="error"
                  size="x-small"
                  variant="flat"
                >
                  {{ name }}
                </v-chip>
              </div>
            </div>

            <div v-if="item.data.late.length > 0" class="mb-2">
              <div class="text-warning text-caption mb-1">迟到 ({{ item.data.late.length }})</div>
              <div class="d-flex flex-wrap" style="gap: 4px">
                <v-chip
                  v-for="name in item.data.late"
                  :key="name"
                  color="warning"
                  size="x-small"
                  variant="flat"
                >
                  {{ name }}
                </v-chip>
              </div>
            </div>

            <div v-if="item.data.exclude.length > 0" class="mb-2">
              <div class="text-grey text-caption mb-1">不参与 ({{ item.data.exclude.length }})</div>
              <div class="d-flex flex-wrap" style="gap: 4px">
                <v-chip
                  v-for="name in item.data.exclude"
                  :key="name"
                  color="grey"
                  size="x-small"
                  variant="flat"
                >
                  {{ name }}
                </v-chip>
              </div>
            </div>

            <div
              v-if="
                item.data.absent.length === 0 &&
                item.data.late.length === 0 &&
                item.data.exclude.length === 0
              "
              class="text-success text-center mt-2"
            >
              全勤
            </div>
          </v-card-text>
        </v-card>

        <!-- 自定义/测试卡片 -->
        <v-card
          v-else-if="item.type === 'custom'"
          :class="{
            'glow-highlight': highlightedCards[item.key],
            'cursor-not-allowed': isEditingDisabled,
            'cursor-pointer': !isEditingDisabled,
          }"
          border
          class="glow-track"
          @click="handleCardClick('dialog', item.key)"
          @mousemove="handleMouseMove"
          @touchmove="handleTouchMove"
        >
          <v-card-title class="text-primary">
            <v-icon class="mr-2" icon="mdi-card-text-outline" size="small" />
            {{ item.name }}
          </v-card-title>
          <v-card-text :style="contentStyle">
            {{ item.content }}
          </v-card-text>
        </v-card>

        <!-- 普通作业卡片 -->
        <glass-panel v-else class="glass-card-shell">
          <v-card
            :class="[
              {
                'glow-highlight': highlightedCards[item.key],
                'cursor-not-allowed': isEditingDisabled,
                'cursor-pointer': !isEditingDisabled,
                'glass-card': true,
              },
              deadlineClass(item.content),
            ]"
            border
            class="glow-track"
            rounded="xl"
            @click="handleCardClick('dialog', item.key)"
            @mousemove="handleMouseMove"
            @touchmove="handleTouchMove"
          >
            <v-card-title>{{ item.name }}</v-card-title>
            <v-card-text :style="contentStyle">
              <v-list class="homework-list">
                <v-list-item
                  v-for="line in renderLines(item)"
                  :key="line.index"
                  :class="[
                    'homework-item',
                    {
                      'hw-line-active': line.deadline === 'active',
                      'hw-line-ended': line.deadline === 'ended',
                    },
                  ]"
                >
                  <template #prepend>
                    <span class="homework-index" aria-hidden="true">{{ line.number }}</span>
                  </template>
                  <span class="homework-text">{{ line.text }}</span>
                </v-list-item>
              </v-list>
            </v-card-text>
          </v-card>
        </glass-panel>
      </div>
    </TransitionGroup>
  </div>

  <!-- 单独显示空科目 -->
  <div class="empty-subjects mt-4">
    <!-- 移动端优化视图 -->
    <div v-if="isMobile" class="d-flex flex-wrap justify-center">
      <v-chip
        v-for="subject in unusedSubjects"
        :key="subject.name"
        class="ma-1"
        color="primary"
        variant="tonal"
        @click="handleCardClick('dialog', subject.name)"
      >
        <v-icon start size="small">
          {{ isReadOnlyToken ? 'mdi-cancel' : 'mdi-plus' }}
        </v-icon>
        {{ subject.name }}
      </v-chip>
    </div>

    <template v-else-if="emptySubjectDisplay === 'button'">
      <v-btn-group divided variant="tonal">
        <v-btn
          v-for="subject in unusedSubjects"
          :key="subject.name"
          @click="handleCardClick('dialog', subject.name)"
        >
          <v-icon start>
            {{ isReadOnlyToken ? 'mdi-cancel' : 'mdi-plus' }}
          </v-icon>
          {{ subject.name }}
        </v-btn>
      </v-btn-group>
    </template>
    <div v-else class="empty-subjects-grid">
      <TransitionGroup name="v-list">
        <v-card
          v-for="subject in unusedSubjects"
          :key="subject.name"
          border
          rounded="xl"
          class="empty-subject-card"
          @click="handleCardClick('dialog', subject.name)"
        >
          <v-card-title class="text-subtitle-1">
            {{ subject.name }}
          </v-card-title>
          <v-card-text class="text-center">
            <template v-if="isReadOnlyToken">
              <v-icon color="grey" size="small"> mdi-cancel </v-icon>
              <div class="text-caption text-grey">当日无作业</div>
            </template>
            <template v-else>
              <v-icon color="grey" size="small"> mdi-plus </v-icon>
              <div class="text-caption text-grey">点击添加作业</div>
            </template>
          </v-card-text>
        </v-card>
      </TransitionGroup>
    </div>
  </div>
</template>

<script>
import HitokotoCard from '@/components/HitokotoCard.vue'
import TimeCard from '@/components/TimeCard.vue'
import ConciseExamCard from '@/components/home/ConciseExamCard.vue'
import GlassPanel from '@/components/glass/GlassPanel.vue'
import { getSetting } from '@/utils/settings.js'
import { getHomeworkDeadlineLines } from '@/utils/timetable.js'

export default {
  name: 'HomeworkGrid',
  components: {
    HitokotoCard,
    TimeCard,
    ConciseExamCard,
    GlassPanel,
  },
  props: {
    sortedItems: {
      type: Array,
      required: true,
    },
    unusedSubjects: {
      type: Array,
      required: true,
    },
    emptySubjectDisplay: {
      type: String,
      default: 'button',
    },
    isMobile: {
      type: Boolean,
      default: false,
    },
    isEditingDisabled: {
      type: Boolean,
      default: false,
    },
    compact: {
      type: Boolean,
      default: false,
    },
    contentStyle: {
      type: Object,
      default: () => ({}),
    },
    highlightedCards: {
      type: Object,
      default: () => ({}),
    },
  },
  emits: ['open-dialog', 'open-attendance', 'disabled-click'],
  data() {
    return {
      isReadOnlyToken: false,
      resizeRaf: null,
      deadlineTick: 0,
      deadlineTimer: null,
    }
  },
  computed: {
    // 紧凑模式去掉时间卡片，把空间留给作业
    visibleItems() {
      return this.compact ? this.sortedItems.filter((item) => item.type !== 'time') : this.sortedItems
    },
  },
  async mounted() {
    this.resizeObserver = new ResizeObserver(() => {
      this.scheduleResizeAllGridItems()
    })

    // 上交时间提醒：定时刷新红框 / 删除线状态
    this.deadlineTimer = setInterval(() => {
      this.deadlineTick++
    }, 30 * 1000)

    // Observe the grid container for width changes
    if (this.$refs.gridContainer) {
      this.resizeObserver.observe(this.$refs.gridContainer)
    }

    // Initial resize
    this.$nextTick(() => {
      this.resizeAllGridItems()
      // 字体加载完成后高度会变化，再补测一次
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => this.scheduleResizeAllGridItems())
      }
      // Observe all items
      if (this.$refs.items) {
        this.$refs.items.forEach((item) => {
          // Observe the content inside the grid item
          if (item.firstElementChild) {
            this.resizeObserver.observe(item.firstElementChild)
          }
        })
      }
    })

    // 检查只读状态
    await this.checkReadOnlyStatus()
  },
  updated() {
    // When items change, re-observe new items
    this.$nextTick(() => {
      if (this.$refs.items) {
        this.$refs.items.forEach((item) => {
          if (item.firstElementChild) {
            this.resizeObserver.observe(item.firstElementChild)
          }
        })
      }
      this.scheduleResizeAllGridItems()
    })
  },
  beforeUnmount() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
    }
    if (this.deadlineTimer) {
      clearInterval(this.deadlineTimer)
      this.deadlineTimer = null
    }
    if (this.resizeRaf) {
      cancelAnimationFrame(this.resizeRaf)
      this.resizeRaf = null
    }
  },
  methods: {
    getSetting,
    // 根据「上交时间 → 课程」映射返回卡片红框（划线只作用于命中的作业行）
    deadlineClass(content) {
      // 依赖 tick 让组件每 30 秒重新计算
      void this.deadlineTick
      if (getSetting('timetable.deadlineReminder') === false) return {}
      const { cardState } = getHomeworkDeadlineLines(content)
      return cardState === 'active' ? { 'deadline-active': true } : {}
    },
    // ResizeObserver 回调内同步改布局会触发循环警告，统一放到下一帧合并处理
    scheduleResizeAllGridItems() {
      if (this.resizeRaf) return
      this.resizeRaf = requestAnimationFrame(() => {
        this.resizeRaf = null
        this.resizeAllGridItems()
      })
    },
    async checkReadOnlyStatus() {
      // 尝试获取父组件中的StudentNameManager引用
      try {
        // 在Vue 2中，通过$parent或$root访问父组件
        let manager = null

        // 首先尝试直接访问父组件的引用
        if (this.$parent && this.$parent.$refs && this.$parent.$refs.studentNameManager) {
          manager = this.$parent.$refs.studentNameManager
        } else if (this.$root && this.$root.$refs && this.$root.$refs.studentNameManager) {
          manager = this.$root.$refs.studentNameManager
        }

        if (manager && typeof manager.isReadOnly !== 'undefined') {
          this.isReadOnlyToken = manager.isReadOnly
        } else {
          // 如果无法直接访问manager，尝试通过全局设置获取token信息
          // 这里需要使用utils/settings中的函数
          const { getSetting } = await import('@/utils/settings')
          const token = getSetting('server.kvToken')

          if (token) {
            // 通过API获取token信息来判断是否只读
            const { default: axios } = await import('@/axios/axios')
            const serverUrl = getSetting('server.domain')

            if (serverUrl) {
              try {
                const tokenResponse = await axios.get(`${serverUrl}/kv/_token`, {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                })

                if (tokenResponse.data && typeof tokenResponse.data.isReadOnly !== 'undefined') {
                  this.isReadOnlyToken = tokenResponse.data.isReadOnly
                }
              } catch (err) {
                console.error('获取Token信息失败:', err)
              }
            }
          }
        }
      } catch (error) {
        console.error('检查只读状态失败:', error)
      }
    },
    resizeGridItem(item, rowHeight, rowGap) {
      if (!this.$refs.gridContainer) return

      // Find the content element (v-card or glass wrapper)
      const content = item.firstElementChild
      if (!content) return

      // 测量内容自身高度。卡片高度必须随内容自适应（不能固定为 100%），
      // 否则字体放大后测量到的仍是旧网格高度，导致卡片重叠/布局错乱。
      const rectHeight = content.getBoundingClientRect().height
      const scrollHeight = content.scrollHeight || 0
      const card = content.querySelector?.('.v-card')
      const cardHeight = card ? card.getBoundingClientRect().height : 0
      const contentHeight = Math.max(rectHeight, scrollHeight, cardHeight)

      if (contentHeight <= 0) return

      // Formula: span = ceil((contentHeight + gap) / (rowHeight + gap))
      // 额外留 12px 余量，吸收外边距/字体加载造成的测量误差，避免卡片重叠
      const rowSpan = Math.ceil((contentHeight + rowGap + 12) / (rowHeight + rowGap))
      const nextRowEnd = `span ${rowSpan}`

      // 只在跨度真正变化时写入，避免 ResizeObserver 反复触发导致卡片抖动
      if (item.style.gridRowEnd !== nextRowEnd) {
        item.style.gridRowEnd = nextRowEnd
      }
    },
    resizeAllGridItems() {
      const items = this.$refs.items
      const grid = this.$refs.gridContainer
      if (!items || !grid) return

      const gridStyle = window.getComputedStyle(grid)
      const rowHeight = parseFloat(gridStyle.getPropertyValue('grid-auto-rows')) || 1
      const rowGap = parseFloat(gridStyle.getPropertyValue('gap')) || 0
      items.forEach((item) => this.resizeGridItem(item, rowHeight, rowGap))
    },
    handleCardClick(type, key) {
      if (this.isEditingDisabled) {
        this.$emit('disabled-click')
        return
      }

      if (type === 'attendance') {
        this.$emit('open-attendance')
      } else if (type === 'dialog') {
        this.$emit('open-dialog', key)
      }
    },
    splitPoint(content) {
      const leadingNumber =
        /^\s*(?:[（(]\s*\d{1,3}\s*[)）]|\d{1,3}\s*(?:[.．](?!\d)|[、)）])|[①-⑳])\s*/
      return content
        .split('\n')
        .map((text) => text.replace(leadingNumber, '').trim())
        .filter((text) => text)
    },
    // 全角标点自动转半角，只影响显示，不改动云端数据
    toHalfWidth(text) {
      const map = {
        '，': ', ',
        '。': '. ',
        '！': '! ',
        '？': '? ',
        '：': ': ',
        '；': '; ',
        '（': '(',
        '）': ')',
        '【': '[',
        '】': ']',
        '《': '<',
        '》': '>',
        '“': '"',
        '”': '"',
        '‘': "'",
        '’': "'",
        '、': ', ',
        '～': '~',
        '％': '%',
        '＃': '#',
        '＠': '@',
        '＆': '&',
        '＊': '*',
        '＋': '+',
        '＝': '=',
        '／': '/',
        '＼': '\\',
        '｜': '|',
      }
      return String(text || '')
        .replace(/[，。！？：；（）【】《》“”‘’、～％＃＠＆＊＋＝／＼｜]/g, (ch) => map[ch] || ch)
        .replace(/\s{2,}/g, ' ')
        .trim()
    },
    // 课代表名缩略：给张三 -> 给张
    shortenRepresentative(text) {
      return String(text || '').replace(/给([\u4e00-\u9fa5]{2,})/g, (_, name) => `给${name.slice(0, 1)}`)
    },
    // 紧凑模式下隐藏已完成 / 过久未处理的作业
    isStaleLine(text) {
      return /(已做|已完成|已交|已订正|已检查|超时|过期)/.test(String(text || ''))
    },
    renderLines(item) {
      const { states } =
        getSetting('timetable.deadlineReminder') === false
          ? { states: [] }
          : getHomeworkDeadlineLines(item.content)
      const lines = this.splitPoint(item.content)
        .map((text, index) => {
          const normalized = this.toHalfWidth(text)
          return {
            index,
            text: this.compact ? this.shortenRepresentative(normalized) : normalized,
            deadline: states[index] || '',
          }
        })
        .filter((line) => line.text)
      const visible = this.compact ? lines.filter((line) => !this.isStaleLine(line.text)) : lines
      return visible.map((line, i) => ({ ...line, number: i + 1 }))
    },
    handleMouseMove(e) {
      const card = e.currentTarget
      const rect = card.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width) * 100
      const y = ((e.clientY - rect.top) / rect.height) * 100
      card.style.setProperty('--x', `${x}%`)
      card.style.setProperty('--y', `${y}%`)
    },
    handleTouchMove(e) {
      if (e.touches.length === 1) {
        const touch = e.touches[0]
        const card = e.currentTarget
        const rect = card.getBoundingClientRect()
        const x = ((touch.clientX - rect.left) / rect.width) * 100
        const y = ((touch.clientY - rect.top) / rect.height) * 100
        card.style.setProperty('--x', `${x}%`)
        card.style.setProperty('--y', `${y}%`)
      }
    },
  },
}
</script>

<style scoped>
.homework-list {
  padding: 0;
}

/* 上交时间提醒：只对命中的那一行划线，不再影响整科作业 */
.deadline-active {
  border: 2px solid #e53935 !important;
  box-shadow: 0 0 0 2px rgba(229, 57, 53, 0.18) !important;
}

.hw-line-active .homework-text {
  color: #e53935;
  font-weight: 700;
}

.hw-line-ended .homework-text {
  color: rgba(var(--v-theme-on-surface), 0.5);
  text-decoration: line-through;
}

.glass-card-shell {
  border-radius: 16px;
}

.homework-item {
  padding-inline: 0;
  min-height: 1.6em;
  align-items: flex-start;
}

/* 序号始终与文本首行顶部对齐，文本换行后也不会跑到多行中央 */
.homework-item :deep(.v-list-item__content) {
  align-self: flex-start;
  padding-block: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.homework-item :deep(.v-list-item__prepend) {
  margin-inline-end: 0;
  align-self: flex-start;
}

.homework-item :deep(.v-list-item__prepend > .v-icon) {
  margin-inline-end: 0;
}

.homework-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  /* 使用 em 让序号随文本字号同步缩放 */
  width: 1.5em;
  height: 1.5em;
  margin-inline-end: 0.45em;
  margin-block-start: 0.12em;
  border-radius: 50%;
  /* 浅色模式：浅蓝底 + 黑字；深色模式见下方覆盖 */
  background: #d7ebff;
  color: #0b1524;
  font-size: 0.78em;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  flex: none;
  border: 1px solid rgba(13, 71, 161, 0.18);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
  text-shadow: none;
}

/* 深色模式下的序号配色在 App.vue 全局样式中覆盖 */

/* 紧凑模式：隐藏时间卡片，最大限度压缩卡片间距、行高与内边距 */
.grid-compact {
  gap: 4px !important;
  padding: 0;
}

.grid-compact .grid-item {
  margin: 0 !important;
}

.grid-compact :deep(.v-card-text) {
  padding: 2px 8px;
}

.grid-compact :deep(.v-card-title) {
  padding: 2px 8px;
  font-size: 0.82rem;
  line-height: 1.1;
}

.grid-compact .homework-item {
  min-height: 1.05em;
}

.grid-compact :deep(.v-list-item) {
  min-height: 1.05em;
  padding-block: 0;
}

.grid-compact :deep(.v-list-item__content) {
  line-height: 1.15;
}

.grid-compact .homework-index {
  width: 1.05em;
  height: 1.05em;
  font-size: 0.62em;
  margin-block-start: 0.02em;
  margin-inline-end: 0.28em;
}

.cursor-not-allowed {
  cursor: not-allowed !important;
}

.cursor-pointer {
  cursor: pointer;
}

.v-card.cursor-not-allowed:hover {
  transform: none !important;
}
</style>
