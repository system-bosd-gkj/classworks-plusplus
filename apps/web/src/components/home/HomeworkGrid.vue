<template>
  <!-- 卡片管理：拖动排序 / 拖到顶部删除 / 拖到右侧保持数秒移到明天 -->
  <div v-if="managing" class="card-manage-bar">
    <v-icon class="mr-2" icon="mdi-gesture-swipe" size="18" />
    <span class="text-caption">拖动卡片排序 · 拖到顶部删除 · 拖到右侧保持 2 秒移到明天</span>
    <v-spacer />
    <v-btn size="small" variant="text" @click="exitManage">完成</v-btn>
  </div>

  <div class="grid-masonry" :class="{ 'grid-compact': compact }" ref="gridContainer">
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
        :class="{
          'grid-item-manageable': managing && isManageable(item),
          'grid-item-dragging': manageDragKey === item.key,
        }"
        @contextmenu="onCardContextMenu($event, item)"
        @pointerdown="onCardPointerDown($event, item)"
        @pointerup="cancelLongPress"
        @pointermove="cancelLongPressOnMove"
        @pointercancel="cancelLongPress"
        @touchmove="onCardTouchMove"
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

        <!-- 未完成统计卡片（每本作业本一张） -->
        <unfinished-card
          v-else-if="item.type === 'unfinished'"
          :book="item.data.book"
          :content-style="contentStyle"
          @toggle-collapse="$emit('toggle-unfinished-collapse', item.data.index)"
          @remove-book="$emit('remove-unfinished-book', item.data.index)"
          @remove-id="$emit('remove-unfinished-id', { index: item.data.index, id: $event })"
          @add-ids="$emit('add-unfinished-ids', { index: item.data.index, ids: $event })"
        />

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
          <v-card-text class="empty-subject-body">
            <template v-if="isReadOnlyToken">
              <v-icon color="grey" size="24"> mdi-cancel </v-icon>
              <div class="text-caption text-grey">当日无作业</div>
            </template>
            <template v-else>
              <v-icon color="grey" size="24"> mdi-plus </v-icon>
              <div class="text-caption text-grey">点击添加作业</div>
            </template>
          </v-card-text>
        </v-card>
      </TransitionGroup>
    </div>
  </div>

  <!-- 右键 / 长按菜单 -->
  <div
    v-if="menuVisible"
    class="card-menu-backdrop"
    @pointerdown="closeMenu"
    @contextmenu.prevent="closeMenu"
  />
  <v-card
    v-if="menuVisible"
    class="card-menu"
    :style="menuStyle"
    elevation="12"
    rounded="lg"
  >
    <v-list density="compact" nav>
      <v-list-item prepend-icon="mdi-tune" @click="enterManage">
        <v-list-item-title>管理卡片</v-list-item-title>
      </v-list-item>
      <v-list-item prepend-icon="mdi-history" @click="openHistory">
        <v-list-item-title>作业历史记录</v-list-item-title>
      </v-list-item>
      <v-list-item base-color="error" prepend-icon="mdi-delete-outline" @click="deleteMenuItem">
        <v-list-item-title>删除此卡片</v-list-item-title>
      </v-list-item>
    </v-list>
  </v-card>

  <!-- 管理拖拽落点 -->
  <div
    v-if="manageDragKey"
    class="manage-drop-top"
    :class="{ 'manage-drop-active': dropZone === 'top' }"
  >
    <v-icon class="mr-2" icon="mdi-delete-alert" />
    松手删除此卡片
  </div>
  <div
    v-if="manageDragKey"
    class="manage-drop-right"
    :class="{ 'manage-drop-active': dropZone === 'right' }"
  >
    <v-icon class="mb-1" icon="mdi-arrow-right-bold" />
    <div class="text-caption">移到明天</div>
    <v-progress-linear
      class="mt-2"
      color="primary"
      height="4"
      :model-value="tomorrowProgress"
      rounded
    />
  </div>
  <div v-if="manageDragKey" class="manage-drag-ghost" :style="ghostStyle">
    {{ dragItemName }}
  </div>

  <!-- 作业历史记录（仅本地，类回收站） -->
  <v-dialog v-model="historyOpen" max-width="560">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-history </v-icon>
        作业历史记录
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="historyOpen = false" />
      </v-card-title>
      <v-card-text>
        <div class="text-caption text-medium-emphasis mb-3">
          仅保存在本机，删除卡片后可在这里找回；随时可清空。
        </div>
        <v-alert v-if="!historyItems.length" density="compact" type="info" variant="tonal">
          还没有删除记录
        </v-alert>
        <div v-for="entry in historyItems" :key="entry.id" class="history-row">
          <div class="history-main">
            <div class="text-subtitle-2 font-weight-bold">{{ entry.subject }}</div>
            <div class="history-content">{{ entry.content }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatHistoryTime(entry.deletedAt) }}</div>
          </div>
          <div class="d-flex flex-column ga-1">
            <v-btn size="small" variant="tonal" @click="restoreHistory(entry)"> 恢复 </v-btn>
            <v-btn size="small" variant="text" color="error" @click="forgetHistory(entry)">
              移除
            </v-btn>
          </div>
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn
          v-if="historyItems.length"
          color="error"
          prepend-icon="mdi-delete-sweep"
          variant="text"
          @click="clearHistoryAll"
        >
          清空历史
        </v-btn>
        <v-spacer />
        <v-btn variant="text" @click="historyOpen = false">关闭</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import HitokotoCard from '@/components/HitokotoCard.vue'
import TimeCard from '@/components/TimeCard.vue'
import ConciseExamCard from '@/components/home/ConciseExamCard.vue'
import UnfinishedCard from '@/components/home/UnfinishedCard.vue'
import GlassPanel from '@/components/glass/GlassPanel.vue'
import { getSetting, watchSettings } from '@/utils/settings.js'
import { getHomeworkDeadlineLines } from '@/utils/timetable.js'
import {
  addHomeworkHistory,
  clearHomeworkHistory,
  loadCardOrder,
  loadHomeworkHistory,
  removeHomeworkHistory,
  saveCardOrder,
} from '@/utils/homeworkActions.js'

export default {
  name: 'HomeworkGrid',
  components: {
    HitokotoCard,
    TimeCard,
    ConciseExamCard,
    UnfinishedCard,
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
  emits: [
    'open-dialog',
    'open-attendance',
    'disabled-click',
    'delete-card',
    'move-card-tomorrow',
    'restore-card',
    'toggle-unfinished-collapse',
    'remove-unfinished-book',
    'remove-unfinished-id',
    'add-unfinished-ids',
    'managing-change',
  ],
  data() {
    return {
      isReadOnlyToken: false,
      resizeRaf: null,
      unwatchSettings: null,
      deadlineTick: 0,
      deadlineTimer: null,
      // 右键 / 长按菜单
      menuVisible: false,
      menuOpenedAt: 0,
      menuPos: { x: 0, y: 0 },
      menuItem: null,
      longPressTimer: null,
      longPressStart: { x: 0, y: 0 },
      longPressFired: false,
      lastTouchPointerAt: 0,
      // 卡片管理
      managing: false,
      cardOrder: loadCardOrder(),
      manageOrder: [],
      manageDragKey: '',
      dragItemName: '',
      dragPointer: { x: 0, y: 0 },
      dropZone: 'none',
      tomorrowTimer: null,
      tomorrowProgress: 0,
      // 历史记录
      historyOpen: false,
      historyItems: [],
    }
  },
  computed: {
    // 紧凑模式去掉时间卡片，把空间留给作业
    visibleItems() {
      const items = this.compact
        ? this.sortedItems.filter((item) => item.type !== 'time')
        : this.sortedItems
      if (!this.cardOrder.length) return items
      // 只重排作业 / 自定义卡片，考试、时间、一言等卡片保持原位置
      const slots = []
      items.forEach((item, index) => {
        if (item.type === 'homework' || item.type === 'custom') slots.push(index)
      })
      if (!slots.length) return items
      const movable = slots.map((index) => items[index])
      const originalIndex = new Map(items.map((item, index) => [item.key, index]))
      movable.sort((a, b) => {
        const ia = this.cardOrder.indexOf(a.key)
        const ib = this.cardOrder.indexOf(b.key)
        const ra = ia < 0 ? Number.MAX_SAFE_INTEGER : ia
        const rb = ib < 0 ? Number.MAX_SAFE_INTEGER : ib
        if (ra !== rb) return ra - rb
        return originalIndex.get(a.key) - originalIndex.get(b.key)
      })
      const result = [...items]
      slots.forEach((slot, index) => {
        result[slot] = movable[index]
      })
      // CSS Grid 的 order 会覆盖 DOM 顺序，按新顺序重新编号
      return result.map((item, index) => ({ ...item, order: index }))
    },
    menuStyle() {
      const width = 220
      const height = 168
      const maxX = Math.max(8, window.innerWidth - width - 8)
      const maxY = Math.max(8, window.innerHeight - height - 8)
      return {
        left: `${Math.min(Math.max(8, this.menuPos.x), maxX)}px`,
        top: `${Math.min(Math.max(8, this.menuPos.y), maxY)}px`,
      }
    },
    ghostStyle() {
      return {
        left: `${this.dragPointer.x + 12}px`,
        top: `${this.dragPointer.y + 12}px`,
      }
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

    // 卡片间距变化后重新计算瀑布流跨行数
    this.unwatchSettings = watchSettings((_, event) => {
      const key = event?.detail?.key
      if (!key || key === 'layout.cardGap' || key === 'layout.compact') {
        this.$nextTick(() => this.scheduleResizeAllGridItems())
      }
    })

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
    this.cancelLongPress()
    this.detachManageDrag()
    this.stopTomorrowTimer()
    if (this.unwatchSettings) {
      this.unwatchSettings()
      this.unwatchSettings = null
    }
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
    // ---------- 右键 / 长按菜单 ----------
    isManageable(item) {
      return item && (item.type === 'homework' || item.type === 'custom')
    },
    onCardContextMenu(event, item) {
      if (!this.isManageable(item) || this.isEditingDisabled) return
      event.preventDefault()
      this.cancelLongPress()
      if (Date.now() - this.lastTouchPointerAt < 1500) this.markLongPressFired()
      // 触屏长按触发的原生 contextmenu 坐标可能为 0,0，优先使用长按起点
      const x = event.clientX || this.longPressStart.x
      const y = event.clientY || this.longPressStart.y
      this.openMenuAt(x, y, item)
    },
    markLongPressFired() {
      this.longPressFired = true
      setTimeout(() => {
        this.longPressFired = false
      }, 1000)
    },
    onCardPointerDown(event, item) {
      if (this.isEditingDisabled || !this.isManageable(item)) return
      if (this.managing) {
        if (event.button != null && event.button !== 0) return
        this.beginManageDrag(event, item)
        return
      }
      // 鼠标用右键菜单，触屏用长按
      if (event.pointerType === 'mouse') return
      this.lastTouchPointerAt = Date.now()
      this.cancelLongPress()
      this.longPressStart = { x: event.clientX, y: event.clientY }
      this.longPressTimer = setTimeout(() => {
        this.longPressTimer = null
        this.markLongPressFired()
        this.openMenuAt(this.longPressStart.x, this.longPressStart.y, item)
      }, 600)
    },
    onCardTouchMove(event) {
      if (this.managing && this.manageDragKey && event.cancelable) {
        event.preventDefault()
      }
    },
    cancelLongPress() {
      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer)
        this.longPressTimer = null
      }
    },
    cancelLongPressOnMove(event) {
      if (!this.longPressTimer) return
      const dx = event.clientX - this.longPressStart.x
      const dy = event.clientY - this.longPressStart.y
      if (Math.hypot(dx, dy) > 14) this.cancelLongPress()
    },
    openMenuAt(x, y, item) {
      this.menuItem = item
      this.menuPos = { x, y }
      this.menuOpenedAt = Date.now()
      this.menuVisible = true
    },
    closeMenu() {
      // 防止长按抬手时的合成点击立刻把菜单关掉
      if (Date.now() - this.menuOpenedAt < 300) return
      this.menuVisible = false
    },
    deleteMenuItem() {
      const item = this.menuItem
      this.menuVisible = false
      if (item) this.deleteCard(item)
    },
    // ---------- 卡片管理 ----------
    enterManage() {
      this.menuVisible = false
      this.managing = true
      this.$emit('managing-change', true)
      this.manageOrder = this.visibleItems
        .filter((item) => this.isManageable(item))
        .map((item) => item.key)
    },
    exitManage() {
      this.managing = false
      this.$emit('managing-change', false)
      this.manageDragKey = ''
      this.dropZone = 'none'
      this.stopTomorrowTimer()
      this.detachManageDrag()
    },
    findItem(key) {
      return this.visibleItems.find((item) => item.key === key) || null
    },
    deleteCard(item) {
      if (!item) return
      // 计入本地历史，供「作业历史记录」找回
      addHomeworkHistory({ subject: item.name || item.key, content: item.content || '' })
      this.$emit('delete-card', { key: item.key, name: item.name || item.key })
    },
    moveCardToTomorrow(item) {
      if (!item) return
      this.$emit('move-card-tomorrow', {
        key: item.key,
        name: item.name || item.key,
        content: item.content || '',
      })
    },
    beginManageDrag(event, item) {
      if (!this.manageOrder.length) {
        this.manageOrder = this.visibleItems
          .filter((entry) => this.isManageable(entry))
          .map((entry) => entry.key)
      }
      event.preventDefault()
      try {
        event.currentTarget?.setPointerCapture?.(event.pointerId)
      } catch {
        /* 部分触屏浏览器不支持指针捕获 */
      }
      this.manageDragKey = item.key
      this.dragItemName = item.name || item.key
      this.dragPointer = { x: event.clientX, y: event.clientY }
      this.dropZone = 'none'
      this.tomorrowProgress = 0
      window.addEventListener('pointermove', this.onManagePointerMove)
      window.addEventListener('pointerup', this.endManageDrag)
      window.addEventListener('pointercancel', this.endManageDrag)
      window.addEventListener('touchmove', this.onManageTouchMove, { passive: false })
    },
    detachManageDrag() {
      window.removeEventListener('pointermove', this.onManagePointerMove)
      window.removeEventListener('pointerup', this.endManageDrag)
      window.removeEventListener('pointercancel', this.endManageDrag)
      window.removeEventListener('touchmove', this.onManageTouchMove)
    },
    onManageTouchMove(event) {
      if (this.manageDragKey && event.cancelable) event.preventDefault()
    },
    onManagePointerMove(event) {
      if (!this.manageDragKey) return
      if (event.cancelable) event.preventDefault()
      this.dragPointer = { x: event.clientX, y: event.clientY }
      const inTopZone = event.clientY < 72
      const inRightZone = event.clientX > window.innerWidth - 120
      const zone = inTopZone ? 'top' : inRightZone ? 'right' : 'none'

      if (zone !== this.dropZone) {
        this.dropZone = zone
        if (zone === 'right') this.startTomorrowTimer()
        else this.stopTomorrowTimer()
      }

      if (zone === 'none') this.reorderByPoint(event.clientX, event.clientY)
    },
    reorderByPoint(x, y) {
      const el = document.elementFromPoint(x, y)
      const gridItem = el?.closest?.('.grid-item')
      const key = gridItem?.dataset?.key
      if (!key || key === this.manageDragKey) return
      const from = this.manageOrder.indexOf(this.manageDragKey)
      const to = this.manageOrder.indexOf(key)
      if (from < 0 || to < 0 || from === to) return
      this.manageOrder.splice(from, 1)
      this.manageOrder.splice(to, 0, this.manageDragKey)
      this.cardOrder = [...this.manageOrder]
    },
    startTomorrowTimer() {
      if (this.tomorrowTimer) return
      this.tomorrowProgress = 0
      this.tomorrowTimer = setInterval(() => {
        this.tomorrowProgress = Math.min(100, this.tomorrowProgress + 5)
        if (this.tomorrowProgress >= 100) {
          this.stopTomorrowTimer()
          const item = this.findItem(this.manageDragKey)
          this.finishManageDrag()
          this.moveCardToTomorrow(item)
        }
      }, 100)
    },
    stopTomorrowTimer() {
      if (this.tomorrowTimer) {
        clearInterval(this.tomorrowTimer)
        this.tomorrowTimer = null
      }
      if (this.tomorrowProgress !== 0 && this.dropZone !== 'right') this.tomorrowProgress = 0
    },
    endManageDrag() {
      if (!this.manageDragKey) return
      const item = this.findItem(this.manageDragKey)
      const zone = this.dropZone
      const progress = this.tomorrowProgress
      this.finishManageDrag()
      if (zone === 'top') {
        this.deleteCard(item)
      } else if (zone === 'right' && progress >= 100) {
        this.moveCardToTomorrow(item)
      } else {
        saveCardOrder(this.cardOrder)
      }
    },
    finishManageDrag() {
      this.detachManageDrag()
      this.stopTomorrowTimer()
      this.tomorrowProgress = 0
      this.manageDragKey = ''
      this.dropZone = 'none'
    },
    // ---------- 历史记录 ----------
    openHistory() {
      this.menuVisible = false
      this.historyItems = loadHomeworkHistory()
      this.historyOpen = true
    },
    restoreHistory(entry) {
      this.$emit('restore-card', { subject: entry.subject, content: entry.content })
      this.historyItems = removeHomeworkHistory(entry.id)
    },
    forgetHistory(entry) {
      this.historyItems = removeHomeworkHistory(entry.id)
    },
    clearHistoryAll() {
      clearHomeworkHistory()
      this.historyItems = []
    },
    formatHistoryTime(timestamp) {
      if (!timestamp) return ''
      try {
        return new Date(timestamp).toLocaleString('zh-CN')
      } catch {
        return ''
      }
    },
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
      const rowSpan = Math.ceil((contentHeight + rowGap) / (rowHeight + rowGap))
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
      // 长按刚打开菜单时不要同时触发卡片编辑
      if (this.longPressFired || this.menuVisible) {
        this.longPressFired = false
        return
      }
      if (this.managing) return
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
/* 空科目卡片：保持横向矩形，避免占用过多纵向空间 */
.empty-subject-card {
  display: flex;
  flex-direction: column;
  min-height: 104px;
}

.empty-subject-body {
  display: flex;
  flex: 1;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 4px 16px 16px !important;
}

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

/* 紧凑模式：隐藏时间卡片，压缩但不贴字：保留最小呼吸间距 */
.grid-compact {
  gap: calc(var(--cw-card-gap, 10px) * 0.5) !important;
  padding: 0 2px;
}

.grid-compact .grid-item {
  margin: 0 !important;
}

.grid-compact :deep(.v-card-text) {
  padding: 6px 10px;
}

.grid-compact :deep(.v-card-title) {
  padding: 6px 10px 2px;
  font-size: 0.86rem;
  line-height: 1.25;
}

.grid-compact .homework-item {
  min-height: 1.3em;
  padding-block: 1px;
}

.grid-compact :deep(.v-list-item) {
  min-height: 1.3em;
  padding-block: 2px;
}

.grid-compact :deep(.v-list-item__content) {
  line-height: 1.35;
}

.grid-compact .homework-index {
  width: 1.2em;
  height: 1.2em;
  font-size: 0.66em;
  margin-block-start: 0.1em;
  margin-inline-end: 0.35em;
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

/* ================= 卡片右键 / 长按菜单与管理 ================= */
.card-manage-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
  padding: 6px 12px;
  border-radius: 12px;
  background: rgba(var(--v-theme-primary), 0.1);
  color: rgb(var(--v-theme-primary));
}

.card-menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
}

.card-menu {
  position: fixed;
  z-index: 2001;
  width: 220px;
}

.grid-item {
  -webkit-touch-callout: none;
}

.grid-item-manageable,
.grid-item-manageable * {
  touch-action: none;
  cursor: grab;
  -webkit-user-select: none;
  user-select: none;
}

.grid-item-dragging {
  opacity: 0.45;
  outline: 2px dashed rgb(var(--v-theme-primary));
  outline-offset: -2px;
  border-radius: 14px;
}

.manage-drop-top {
  position: fixed;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2100;
  display: flex;
  align-items: center;
  padding: 10px 20px;
  border-radius: 999px;
  font-weight: 700;
  color: #fff;
  background: rgba(211, 47, 47, 0.9);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  pointer-events: none;
  opacity: 0.75;
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.manage-drop-top.manage-drop-active {
  opacity: 1;
  transform: translateX(-50%) scale(1.06);
}

.manage-drop-right {
  position: fixed;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2100;
  width: 96px;
  padding: 14px 8px;
  border-radius: 16px 0 0 16px;
  text-align: center;
  color: #fff;
  background: rgba(25, 118, 210, 0.85);
  box-shadow: -6px 0 24px rgba(0, 0, 0, 0.24);
  pointer-events: none;
  opacity: 0.7;
  transition: opacity 0.2s ease;
}

.manage-drop-right.manage-drop-active {
  opacity: 1;
}

.manage-drag-ghost {
  position: fixed;
  z-index: 2200;
  max-width: 180px;
  padding: 6px 12px;
  border-radius: 10px;
  font-size: 0.85rem;
  font-weight: 700;
  color: #fff;
  background: rgba(33, 33, 33, 0.85);
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.history-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.18);
}

.history-row:last-child {
  border-bottom: none;
}

.history-main {
  flex: 1;
  min-width: 0;
}

.history-content {
  margin: 2px 0 4px;
  font-size: 0.82rem;
  color: rgba(var(--v-theme-on-surface), 0.75);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 3.6em;
  overflow: hidden;
}
</style>
