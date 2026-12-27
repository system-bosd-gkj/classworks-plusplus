<template>
  <div class="d-flex flex-wrap align-center mt-4 home-actions">
    <v-btn
      v-for="action in barActions"
      :key="action.id"
      :color="action.color"
      :loading="action.id === 'upload' && loadingUpload"
      :prepend-icon="action.icon"
      class="ml-2"
      rounded="xl"
      size="large"
      @click="run(action)"
    >
      {{ action.title }}
    </v-btn>
    <v-btn
      class="ml-2"
      color="blue-grey"
      prepend-icon="mdi-dots-grid"
      rounded="xl"
      size="large"
      @click="openMore"
    >
      更多
    </v-btn>
  </div>

  <!-- 更多：Mac 启动台式图标网格，支持滚轮 / 触摸滑动翻页 -->
  <v-dialog v-model="moreOpen" fullscreen transition="fade-transition">
    <div
      class="launchpad"
      @wheel.prevent="onWheel"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <div class="launchpad__head">
        <div class="launchpad__title">全部功能</div>
        <div class="launchpad__hint">滚轮或左右滑动翻页 · 按使用次数排序</div>
        <v-spacer />
        <v-btn
          prepend-icon="mdi-playlist-edit"
          size="small"
          variant="text"
          @click="openEditor"
        >
          编辑排序
        </v-btn>
        <v-btn icon="mdi-close" size="large" variant="text" @click="moreOpen = false" />
      </div>

      <div class="launchpad__viewport">
        <div
          v-for="(pageItems, pageIndex) in pages"
          v-show="pageIndex === page"
          :key="pageIndex"
          class="launchpad__grid"
        >
          <button
            v-for="action in pageItems"
            :key="action.id"
            class="launchpad__item"
            :class="{ 'launchpad__item--disabled': action.disabled }"
            type="button"
            @click="run(action)"
          >
            <span class="launchpad__icon">
              <v-icon :class="`text-${action.color}`" :icon="action.icon" size="32" />
            </span>
            <span class="launchpad__label">{{ action.title }}</span>
            <span v-if="usage[action.id]" class="launchpad__usage">{{ usage[action.id] }} 次</span>
          </button>
        </div>
      </div>

      <div v-if="pages.length > 1" class="launchpad__dots">
        <button
          v-for="(_, pageIndex) in pages"
          :key="pageIndex"
          class="launchpad__dot"
          :class="{ 'launchpad__dot--active': pageIndex === page }"
          type="button"
          @click="page = pageIndex"
        />
      </div>
    </div>
  </v-dialog>

  <!-- 导入 / 导出方式选择 -->
  <v-dialog v-model="importExportOpen" max-width="480">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-swap-horizontal </v-icon>
        导入 / 导出
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="importExportOpen = false" />
      </v-card-title>
      <v-card-text>
        <div class="text-caption text-medium-emphasis mb-2">请选择要执行的导入或导出方式</div>
        <v-list density="comfortable">
          <template v-if="showUafTransferButton">
            <v-list-item
              prepend-icon="mdi-file-import-outline"
              title="导入 UAF"
              :disabled="uafTransferLoading"
              @click="runImportExport('open-uaf-import')"
            />
            <v-list-item
              prepend-icon="mdi-file-export-outline"
              title="导出 UAF"
              :disabled="uafTransferLoading"
              @click="runImportExport('open-uaf-export')"
            />
            <v-divider class="my-1" />
          </template>
          <v-list-item
            prepend-icon="mdi-file-image-outline"
            title="导出 PNG"
            @click="runImportExport('export-board', 'png')"
          />
          <v-list-item
            prepend-icon="mdi-file-document-outline"
            title="导出 TXT"
            @click="runImportExport('export-board', 'txt')"
          />
          <v-list-item
            prepend-icon="mdi-file-delimited-outline"
            title="导出 CSV"
            @click="runImportExport('export-board', 'csv')"
          />
          <v-list-item
            prepend-icon="mdi-file-word-outline"
            title="导出 RTF"
            @click="runImportExport('export-board', 'rtf')"
          />
          <v-list-item
            prepend-icon="mdi-image-outline"
            title="导出 JPEG"
            @click="runImportExport('export-board', 'jpeg')"
          />
        </v-list>
      </v-card-text>
    </v-card>
  </v-dialog>

  <!-- 自定义快捷栏：仿苹果列表编辑（拖动排序 / 加号添加 / 减号移除） -->
  <v-dialog v-model="editorOpen" max-width="560">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-playlist-edit </v-icon>
        自定义快捷栏
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="editorOpen = false" />
      </v-card-title>
      <v-card-subtitle>拖动右侧三横线调整顺序；点击减号移除，点击加号添加</v-card-subtitle>
      <v-card-text class="action-editor__body">
        <div class="action-editor__section-title">快捷栏（按显示顺序）</div>
        <div v-if="!editorAddedActions.length" class="action-editor__empty">
          快捷栏为空，可从下方添加功能
        </div>
        <div
          v-for="(action, index) in editorAddedActions"
          :key="action.id"
          :data-editor-index="index"
          class="action-editor__row"
          :class="{ 'action-editor__row--dragging': editorDragIndex === index }"
        >
          <v-btn
            color="error"
            icon="mdi-minus-circle"
            size="small"
            title="从快捷栏移除"
            variant="text"
            @click="removeFromBar(action.id)"
          />
          <v-icon :class="`text-${action.color}`" :icon="action.icon" size="22" />
          <span class="action-editor__label">{{ action.title }}</span>
          <v-spacer />
          <span
            class="action-editor__handle"
            title="拖动排序"
            @pointerdown.prevent="startEditorDrag(index, $event)"
            @touchmove.prevent
          >
            <v-icon icon="mdi-menu" size="20" />
          </span>
        </div>

        <v-divider class="my-3" />

        <div class="action-editor__section-title">可添加的功能</div>
        <div v-if="!editorAvailableActions.length" class="action-editor__empty">已全部添加</div>
        <div v-for="action in editorAvailableActions" :key="action.id" class="action-editor__row">
          <v-btn
            color="success"
            icon="mdi-plus-circle"
            size="small"
            title="添加到快捷栏"
            variant="text"
            @click="addToBar(action.id)"
          />
          <v-icon :class="`text-${action.color}`" :icon="action.icon" size="22" />
          <span class="action-editor__label">{{ action.title }}</span>
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn variant="text" @click="resetBarOrder">恢复默认排序</v-btn>
        <v-spacer />
        <v-btn color="primary" variant="text" @click="editorOpen = false">完成</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="helpOpen" max-width="620" scrollable>
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-help-circle-outline </v-icon>
        使用帮助
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="helpOpen = false" />
      </v-card-title>
      <v-card-text class="text-body-2 help-body">
        <p><b>编辑作业</b>：点击科目卡片，按行输入作业内容；回车换行，保存后自动同步。</p>
        <p><b>同步</b>：底部「上传」把本机修改同步到云端；显示「同步完成」表示已是最新。</p>
        <p><b>更多</b>：点击「更多」打开启动台，滚轮或左右滑动可翻页。</p>
        <p><b>未完成统计</b>：在「更多 → 未完成统计」中按作业本添加，学号用空格分隔；每本作业本会作为一张卡片显示在作业板中，并云同步至 KV。</p>
        <p><b>导出</b>：在启动台中选择导出 CSV / TXT / RTF / PNG / JPEG，导出当前日期的作业；RTF 可直接用 Word 打开，JPEG 体积比 PNG 小。</p>
        <p><b>外观</b>：右下角悬浮工具栏可切换主题、字号、字体与强调色。</p>
        <p><b>快捷键</b>：F11 全屏；桌面版 F12 打开开发者工具。</p>
        <p><b>数据</b>：本机缓存保存在浏览器/桌面版数据目录中，卸载程序不会删除作业数据。</p>
        <p><b>桌面版</b>：更多 → CWD 下载，直接下载单文件 EXE（Windows 便携版）。</p>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn color="primary" variant="text" @click="helpOpen = false">知道了</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-card
    v-if="showAntiScreenBurnCard"
    border
    class="mt-4 anti-burn-card"
    color="primary"
    variant="tonal"
  >
    <v-card-title class="text-subtitle-1">
      <v-icon icon="mdi-shield-check" size="small" start />
      屏幕保护技术已启用
    </v-card-title>
    <v-card-text class="text-body-2">
      <p>为防止OLED/LCD屏幕烧屏，界面元素会定期微调位置。</p>
      <p class="text-caption text-grey">此功能不会影响正常使用，仅在长时间静止显示时生效。</p>
      <p class="text-caption text-grey">建议在放学后关闭显示器以节约能源。</p>
    </v-card-text>
  </v-card>
</template>

<script>
const CWD_DOWNLOAD_URL =
  'https://classworks-cwd.pages.dev/gh/cwd-202612-beta4/ClassworksDesktop-Setup-1.2.0.exe'

const USAGE_KEY = 'classworks-home-action-usage'
const BAR_ORDER_KEY = 'classworks-home-action-order-v1'
const DEFAULT_BAR_ORDER = [
  'fullscreen',
  'upload',
  'import-export',
  'cwd-download',
  'unfinished-stats',
  'future-homework',
]
const LEGACY_EXPORT_ACTION_IDS = [
  'uaf-export',
  'uaf-import',
  'export-png',
  'export-txt',
  'export-csv',
  'export-rtf',
  'export-jpeg',
]

function readUsage() {
  try {
    const raw = localStorage.getItem(USAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function readBarOrder() {
  try {
    const raw = localStorage.getItem(BAR_ORDER_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) {
      const list = parsed.filter((id) => typeof id === 'string')
      let hasImportExport = list.includes('import-export')
      return list
        .map((id) => {
          if (!LEGACY_EXPORT_ACTION_IDS.includes(id)) return id
          if (hasImportExport) return null
          hasImportExport = true
          return 'import-export'
        })
        .filter(Boolean)
    }
  } catch {
    /* ignore */
  }
  return [...DEFAULT_BAR_ORDER]
}

export default {
  name: 'HomeActions',
  props: {
    synced: Boolean,
    loadingUpload: Boolean,
    showRandomPickerButton: Boolean,
    showExamScheduleButton: Boolean,
    showListCardButton: Boolean,
    showFullscreenButton: Boolean,
    isFullscreen: Boolean,
    showAntiScreenBurnCard: Boolean,
    showTestCardButton: Boolean,
    showUafTransferButton: Boolean,
    uafTransferLoading: Boolean,
    showChangeLessonButton: Boolean,
    showUnfinishedStatsButton: Boolean,
    showFutureHomeworkButton: {
      type: Boolean,
      default: true,
    },
  },
  emits: [
    'upload',
    'show-sync-message',
    'open-random-picker',
    'toggle-fullscreen',
    'add-test-card',
    'add-exam-card',
    'open-uaf-export',
    'open-uaf-import',
    'open-change-lessons',
    'open-pwa',
    'open-unfinished-stats',
    'open-future-homework',
    'export-board',
  ],
  data() {
    return {
      moreOpen: false,
      helpOpen: false,
      usage: readUsage(),
      barOrder: readBarOrder(),
      importExportOpen: false,
      editorOpen: false,
      editorDragIndex: -1,
      page: 0,
      pageSize: 18,
      wheelLockUntil: 0,
      pointerStartX: 0,
      pointerStartY: 0,
      pointerActive: false,
    }
  },
  computed: {
    // CWD 桌面端内不展示网页版的下载 / PWA 入口
    isDesktopApp() {
      return typeof window !== 'undefined' && Boolean(window.classworksDesktop?.isDesktop)
    },
    allActions() {
      const list = [
        this.synced
          ? {
              id: 'upload',
              title: '同步完成',
              icon: 'mdi-cloud-check',
              color: 'success',
              run: () => this.$emit('show-sync-message'),
            }
          : {
              id: 'upload',
              title: '上传',
              icon: 'mdi-cloud-upload',
              color: 'error',
              run: () => this.$emit('upload'),
            },
      ]
      if (this.showFullscreenButton) {
        list.push({
          id: 'fullscreen',
          title: this.isFullscreen ? '退出全屏' : '全屏',
          icon: this.isFullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen',
          color: 'blue',
          run: () => this.$emit('toggle-fullscreen'),
        })
      }
      if (this.showRandomPickerButton) {
        list.push({
          id: 'random-picker',
          title: '随机点名',
          icon: 'mdi-account-question',
          color: 'amber',
          run: () => this.$emit('open-random-picker'),
        })
      }
      if (this.showExamScheduleButton) {
        list.push({
          id: 'exam-schedule',
          title: '考试看板',
          icon: 'mdi-calendar-check',
          color: 'green',
          run: () => this.$emit('add-exam-card'),
        })
      }
      if (this.showListCardButton) {
        list.push({
          id: 'list',
          title: '列表',
          icon: 'mdi-list-box',
          color: 'primary-darken-1',
          run: () => this.$router.push('/list'),
        })
      }
      if (this.showFutureHomeworkButton) {
        list.push({
          id: 'future-homework',
          title: '布置未来作业',
          icon: 'mdi-calendar-plus',
          color: 'deep-purple-darken-1',
          run: () => this.$emit('open-future-homework'),
        })
      }
      if (this.showChangeLessonButton) {
        list.push({
          id: 'change-lesson',
          title: '换课',
          icon: 'mdi-calendar-refresh',
          color: 'cyan-darken-2',
          run: () => this.$emit('open-change-lessons'),
        })
      }
      if (this.showUnfinishedStatsButton) {
        list.push({
          id: 'unfinished-stats',
          title: '未完成统计',
          icon: 'mdi-clipboard-alert-outline',
          color: 'orange-darken-2',
          run: () => this.$emit('open-unfinished-stats'),
        })
      }
      list.push({
        id: 'import-export',
        title: '导入/导出',
        icon: 'mdi-swap-horizontal',
        color: 'teal-darken-1',
        run: () => {
          this.importExportOpen = true
        },
      })
      if (!this.isDesktopApp) {
        list.push({
          id: 'pwa',
          title: 'PWA 版本',
          icon: 'mdi-update',
          color: 'blue-grey',
          run: () => this.$emit('open-pwa'),
        })
      }
      if (this.showTestCardButton) {
        list.push({
          id: 'test-card',
          title: '测试卡片',
          icon: 'mdi-test-tube',
          color: 'purple',
          run: () => this.$emit('add-test-card'),
        })
      }
      if (!this.isDesktopApp) {
        list.push({
          id: 'cwd-download',
          title: 'CWD 下载',
          icon: 'mdi-download',
          color: 'indigo-darken-2',
          run: () => this.downloadCwd(),
        })
      }
      list.push({
        id: 'help',
        title: '帮助',
        icon: 'mdi-help-circle-outline',
        color: 'grey-darken-1',
        run: () => {
          this.helpOpen = true
        },
      })
      return list
    },
    sortedActions() {
      const indexOf = new Map(this.allActions.map((action, index) => [action.id, index]))
      return [...this.allActions].sort((a, b) => {
        const diff = (this.usage[b.id] || 0) - (this.usage[a.id] || 0)
        return diff === 0 ? indexOf.get(a.id) - indexOf.get(b.id) : diff
      })
    },
    barActions() {
      const map = new Map(this.allActions.map((action) => [action.id, action]))
      return this.barOrder.map((id) => map.get(id)).filter(Boolean)
    },
    editorAddedActions() {
      return this.barActions
    },
    editorAvailableActions() {
      return this.allActions.filter((action) => !this.barOrder.includes(action.id))
    },
    pages() {
      const size = Math.max(1, this.pageSize)
      const result = []
      for (let index = 0; index < this.sortedActions.length; index += size) {
        result.push(this.sortedActions.slice(index, index + size))
      }
      return result.length ? result : [[]]
    },
  },
  watch: {
    moreOpen(value) {
      if (value) {
        this.page = 0
        this.$nextTick(() => {
          this.updatePageSize()
          // 弹窗过渡结束后网格尺寸才稳定，再测量一次
          setTimeout(() => this.updatePageSize(), 320)
        })
      }
    },
  },
  mounted() {
    this.updatePageSize()
    window.addEventListener('resize', this.updatePageSize)
  },
  beforeUnmount() {
    window.removeEventListener('resize', this.updatePageSize)
    this.endEditorDrag()
  },
  methods: {
    saveBarOrder() {
      try {
        localStorage.setItem(BAR_ORDER_KEY, JSON.stringify(this.barOrder))
      } catch {
        /* ignore */
      }
    },
    openEditor() {
      this.moreOpen = false
      this.editorOpen = true
    },
    runImportExport(eventName, payload) {
      this.importExportOpen = false
      if (payload === undefined) this.$emit(eventName)
      else this.$emit(eventName, payload)
    },
    addToBar(id) {
      if (this.barOrder.includes(id)) return
      this.barOrder = [...this.barOrder, id]
      this.saveBarOrder()
    },
    removeFromBar(id) {
      this.barOrder = this.barOrder.filter((item) => item !== id)
      this.saveBarOrder()
    },
    resetBarOrder() {
      this.barOrder = [...DEFAULT_BAR_ORDER]
      this.saveBarOrder()
    },
    startEditorDrag(index, event) {
      this.editorDragIndex = index
      try {
        event.currentTarget?.setPointerCapture?.(event.pointerId)
      } catch {
        /* ignore */
      }
      window.addEventListener('pointermove', this.onEditorDragMove)
      window.addEventListener('pointerup', this.endEditorDrag)
      window.addEventListener('pointercancel', this.endEditorDrag)
      window.addEventListener('touchmove', this.onEditorTouchMove, { passive: false })
    },
    endEditorDrag() {
      this.editorDragIndex = -1
      window.removeEventListener('pointermove', this.onEditorDragMove)
      window.removeEventListener('pointerup', this.endEditorDrag)
      window.removeEventListener('pointercancel', this.endEditorDrag)
      window.removeEventListener('touchmove', this.onEditorTouchMove)
    },
    onEditorTouchMove(event) {
      if (this.editorDragIndex >= 0 && event.cancelable) event.preventDefault()
    },
    onEditorDragMove(event) {
      if (this.editorDragIndex < 0) return
      const point = event.touches?.[0] || event
      const el = document.elementFromPoint(point.clientX, point.clientY)
      const row = el?.closest?.('[data-editor-index]')
      if (!row) return
      const targetIndex = Number(row.dataset.editorIndex)
      if (!Number.isInteger(targetIndex) || targetIndex === this.editorDragIndex) return
      const visibleIds = this.editorAddedActions.map((action) => action.id)
      if (this.editorDragIndex >= visibleIds.length || targetIndex < 0) return
      const [moved] = visibleIds.splice(this.editorDragIndex, 1)
      visibleIds.splice(Math.min(targetIndex, visibleIds.length), 0, moved)
      const rest = this.barOrder.filter((id) => !visibleIds.includes(id))
      this.barOrder = [...visibleIds, ...rest]
      this.editorDragIndex = targetIndex
      this.saveBarOrder()
    },
    updatePageSize() {
      const width = window.innerWidth || 1280
      const height = window.innerHeight || 800
      // 与 CSS 网格 minmax(128px) + 间距对齐；打开时优先用真实网格尺寸测量
      const grid = this.moreOpen ? this.$el?.querySelector?.('.launchpad__grid') : null
      const gridWidth = grid?.clientWidth || width - 80
      const gridHeight = grid?.clientHeight || height - 170
      const columns = Math.max(3, Math.min(10, Math.floor((gridWidth + 8) / 136)))
      const rows = Math.max(2, Math.min(5, Math.floor((gridHeight + 10) / 142)))
      this.pageSize = columns * rows
      if (this.page >= this.pages.length) this.page = 0
    },
    openMore() {
      this.moreOpen = true
    },
    // CWD（Classworks++ Desktop）单文件便携版，从 GitHub Release 直接下载一个 EXE
    downloadCwd() {
      const link = document.createElement('a')
      link.href = CWD_DOWNLOAD_URL
      link.rel = 'noopener'
      link.download = 'ClassworksDesktop.exe'
      document.body.appendChild(link)
      link.click()
      link.remove()
    },
    flip(delta) {
      const next = this.page + delta
      if (next < 0 || next >= this.pages.length) return
      this.page = next
    },
    onWheel(event) {
      if (this.pages.length <= 1) return
      const now = Date.now()
      if (now < this.wheelLockUntil) return
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      if (Math.abs(delta) < 12) return
      this.wheelLockUntil = now + 420
      this.flip(delta > 0 ? 1 : -1)
    },
    onPointerDown(event) {
      this.pointerActive = true
      this.pointerStartX = event.clientX
      this.pointerStartY = event.clientY
    },
    onPointerUp(event) {
      if (!this.pointerActive) return
      this.pointerActive = false
      const dx = event.clientX - this.pointerStartX
      const dy = event.clientY - this.pointerStartY
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return
      this.flip(dx < 0 ? 1 : -1)
    },
    recordUsage(id) {
      this.usage = { ...this.usage, [id]: (this.usage[id] || 0) + 1 }
      try {
        localStorage.setItem(USAGE_KEY, JSON.stringify(this.usage))
      } catch {
        /* 忽略配额错误 */
      }
    },
    run(action) {
      if (!action || action.disabled) return
      this.recordUsage(action.id)
      this.moreOpen = false
      action.run()
    },
  },
}
</script>

<style scoped>
.launchpad {
  height: 100vh;
  width: 100vw;
  padding: 22px 40px 18px;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(120% 90% at 20% 0%, rgba(76, 194, 255, 0.16), transparent 55%),
    radial-gradient(90% 80% at 100% 100%, rgba(0, 103, 192, 0.22), transparent 60%),
    rgba(14, 18, 26, 0.82);
  backdrop-filter: blur(28px) saturate(140%);
  -webkit-backdrop-filter: blur(28px) saturate(140%);
  color: #f3f6fb;
  user-select: none;
  touch-action: pan-y;
}

.launchpad__head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 14px;
}

.launchpad__title {
  font-size: 1.35rem;
  font-weight: 700;
}

.launchpad__hint {
  font-size: 0.85rem;
  color: rgba(233, 241, 255, 0.6);
}

.launchpad__viewport {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: flex-start;
  overflow: hidden;
}

.launchpad__grid {
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
  grid-auto-rows: 132px;
  gap: 10px 8px;
  align-content: start;
  justify-items: center;
  padding: 8px 0;
  overflow: hidden;
}

.launchpad__item {
  width: 100%;
  padding: 10px 6px;
  border: none;
  border-radius: 16px;
  background: transparent;
  color: inherit;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition:
    background 0.18s ease,
    transform 0.18s ease;
}

.launchpad__item:hover {
  background: rgba(255, 255, 255, 0.08);
  transform: translateY(-2px);
}

.launchpad__item--disabled {
  opacity: 0.45;
  pointer-events: none;
}

.launchpad__icon {
  width: 64px;
  height: 64px;
  border-radius: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.28),
    0 8px 18px rgba(0, 0, 0, 0.32);
}

.launchpad__label {
  font-size: 0.9rem;
  font-weight: 600;
  text-align: center;
  line-height: 1.25;
  word-break: break-word;
}

.launchpad__usage {
  font-size: 0.7rem;
  color: rgba(233, 241, 255, 0.55);
}

.launchpad__dots {
  display: flex;
  justify-content: center;
  gap: 8px;
  padding-top: 10px;
}

.launchpad__dot {
  width: 8px;
  height: 8px;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.3);
  cursor: pointer;
  padding: 0;
}

.launchpad__dot--active {
  background: #4cc2ff;
  transform: scale(1.25);
}

.help-body p {
  margin: 0 0 10px;
}

.action-editor__body {
  max-height: 60vh;
  overflow-y: auto;
}

.action-editor__section-title {
  margin-bottom: 6px;
  font-size: 0.82rem;
  color: rgba(var(--v-theme-on-surface), 0.65);
}

.action-editor__empty {
  padding: 8px 0;
  font-size: 0.85rem;
  color: rgba(var(--v-theme-on-surface), 0.55);
}

.action-editor__row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 2px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.14);
  transition: background 0.15s ease;
}

.action-editor__row:last-child {
  border-bottom: none;
}

.action-editor__row--dragging {
  background: rgba(var(--v-theme-primary), 0.1);
  border-radius: 10px;
}

.action-editor__label {
  font-size: 0.95rem;
  font-weight: 500;
}

.action-editor__handle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 8px;
  cursor: grab;
  touch-action: none;
  color: rgba(var(--v-theme-on-surface), 0.55);
}

.action-editor__handle:active {
  cursor: grabbing;
  background: rgba(var(--v-theme-primary), 0.12);
}
</style>
