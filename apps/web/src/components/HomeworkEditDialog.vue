# 创建新的作业编辑对话框组件
<template>
  <v-dialog
    v-model="dialogVisible"
    :fullscreen="isMobile"
    max-width="900"
    width="auto"
    @click:outside="handleClose"
  >
    <v-card border>
      <v-card-title class="d-flex align-center">
        {{ title }}
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="handleClose" />
      </v-card-title>
      <v-card-subtitle>
        {{ autoSave ? autoSavePromptText : manualSavePromptText }}
      </v-card-subtitle>
      <v-card-text>
        <div class="d-flex">
          <div class="flex-grow-1">
            <v-textarea
              ref="inputRef"
              v-model="content"
              auto-grow
              placeholder="每行一条作业，保存后自动生成序号"
              rows="5"
              :width="isMobile ? '100%' : '480'"
              @click="updateCurrentLine"
              @keyup="updateCurrentLine"
            />

            <!-- 作业属性面板：点击属性后按「作业本 + 上交时间 + 课代表」顺序追加到当前行 -->
            <div v-if="templateData || representatives.length" class="mt-4 attribute-panel">
              <div class="attribute-title">
                <v-icon size="16" color="primary"> mdi-tag-multiple-outline </v-icon>
                <span>作业属性</span>
              </div>

              <!-- 1. 作业本名 -->
              <div class="attribute-group">
                <div class="attribute-label">作业本名</div>
                <div v-if="bookOptions.length" class="d-flex flex-wrap gap-1">
                  <template v-for="book in bookOptions" :key="book">
                    <v-menu
                      v-if="bookParts(book).length > 1"
                      location="bottom start"
                      :close-on-content-click="true"
                    >
                      <template #activator="{ props }">
                        <v-chip
                          v-bind="props"
                          class="ma-1 book-chip"
                          color="primary"
                          variant="tonal"
                        >
                          {{ book }}
                        </v-chip>
                      </template>
                      <v-list density="compact" min-width="160">
                        <v-list-item
                          v-for="part in bookParts(book)"
                          :key="part"
                          :title="part"
                          @click="appendToCurrentLine(`${book} ${part}`)"
                        />
                      </v-list>
                    </v-menu>
                    <v-chip
                      v-else
                      class="ma-1 book-chip"
                      color="primary"
                      variant="tonal"
                      @click="appendToCurrentLine(book)"
                    >
                      {{ book }}
                    </v-chip>
                  </template>
                </div>
                <div v-else class="text-caption text-medium-emphasis">暂无作业本</div>
              </div>

              <!-- 2. 上交时间 -->
              <div class="attribute-group">
                <div class="attribute-label">上交时间</div>
                <div v-if="actionOptions.length" class="d-flex flex-wrap gap-1">
                  <v-chip
                    v-for="action in actionOptions"
                    :key="action"
                    class="ma-1"
                    color="info"
                    variant="tonal"
                    @click="appendToCurrentLine(action)"
                  >
                    {{ action }}
                  </v-chip>
                </div>
                <div v-else class="text-caption text-medium-emphasis">暂无上交时间</div>
              </div>

              <!-- 3. 课代表名 -->
              <div class="attribute-group">
                <div class="attribute-label">课代表名</div>
                <div v-if="representatives.length" class="d-flex flex-wrap gap-1">
                  <v-chip
                    v-for="name in representatives"
                    :key="name"
                    class="ma-1"
                    color="success"
                    variant="tonal"
                    @click="appendRepresentative(name)"
                  >
                    给{{ name }}
                  </v-chip>
                </div>
                <div v-else class="text-caption text-medium-emphasis">未配置课代表</div>
              </div>
            </div>
          </div>

          <!-- Quick Tools Section -->
          <div v-if="showQuickTools && !isMobile" class="quick-tools ml-4" style="min-width: 180px">
            <!-- Numeric Keypad -->
            <div class="numeric-keypad mb-4">
              <div class="keypad-row">
                <v-btn
                  v-for="n in 3"
                  :key="n"
                  class="keypad-btn"
                  size="small"
                  variant="tonal"
                  @click="insertAtCursor(String(n))"
                >
                  {{ n }}
                </v-btn>
              </div>
              <div class="keypad-row">
                <v-btn
                  v-for="n in 3"
                  :key="n"
                  class="keypad-btn"
                  size="small"
                  variant="tonal"
                  @click="insertAtCursor(String(n + 3))"
                >
                  {{ n + 3 }}
                </v-btn>
              </div>
              <div class="keypad-row">
                <v-btn
                  v-for="n in 3"
                  :key="n"
                  class="keypad-btn"
                  size="small"
                  variant="tonal"
                  @click="insertAtCursor(String(n + 6))"
                >
                  {{ n + 6 }}
                </v-btn>
              </div>
              <div class="keypad-row">
                <v-btn class="keypad-btn" size="small" variant="tonal" @click="insertAtCursor('-')">
                  -
                </v-btn>
                <v-btn class="keypad-btn" size="small" variant="tonal" @click="insertAtCursor('0')">
                  0
                </v-btn>
                <v-btn
                  class="keypad-btn"
                  color="error"
                  size="small"
                  variant="tonal"
                  @click="deleteLastChar"
                >
                  ←
                </v-btn>
              </div>
              <div class="keypad-row">
                <v-btn
                  class="keypad-btn space-btn"
                  size="small"
                  variant="tonal"
                  @click="insertAtCursor(' ')"
                >
                  空格
                </v-btn>
                <v-btn
                  class="keypad-btn space-btn"
                  size="small"
                  variant="tonal"
                  @click="insertAtCursor('\n')"
                >
                  换行
                </v-btn>
              </div>
            </div>

            <div class="d-flex flex-wrap gap-1">
              <v-btn
                v-for="text in quickTexts"
                :key="text"
                size="small"
                variant="flat"
                @click="insertAtCursor(text)"
              >
                {{ text }}
              </v-btn>
            </div>
          </div>
        </div>
      </v-card-text>

      <!-- 非今日编辑警告 -->
      <v-alert
        v-if="isEditingPastData"
        type="warning"
        variant="tonal"
        class="mx-4 mb-4"
        border="start"
        border-color="warning"
        prominent
      >
        <template #prepend />
        <div class="d-flex flex-column">
          <div class="text-h6 mb-1">你打算修改历史？</div>
          <div class="text-body-2">
            这是
            {{
              new Date(
                currentDateString.slice(0, 4),
                currentDateString.slice(4, 6) - 1,
                currentDateString.slice(6, 8),
              ).toLocaleDateString()
            }}
            的作业 • 请谨慎操作，确保不会覆盖重要数据
          </div>
        </div>
      </v-alert>

      <div class="text-center text-body-2 text-disabled mb-5">点击空白处完成编辑</div>
    </v-card>
  </v-dialog>
</template>

<script>
import dataProvider from '@/utils/dataProvider'
import { getSetting } from '@/utils/settings'
import { useDisplay } from 'vuetify'

// 云端尚未配置模板时使用的默认作业属性
const FALLBACK_TEMPLATE = {
  subjects: {},
  commonSubject: {
    books: { 作业本: [], 试卷: [], 练习册: [] },
  },
  actions: ['明早上交', '下节课交', '今天放学前'],
}

export default {
  name: 'HomeworkEditDialog',
  props: {
    modelValue: {
      type: Boolean,
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    initialContent: {
      type: String,
      default: '',
    },
    autoSave: {
      type: Boolean,
      default: false,
    },
    isEditingPastData: {
      type: Boolean,
      default: false,
    },
    currentDateString: {
      type: String,
      default: '',
    },
    presetRepresentatives: {
      type: Array,
      default: () => [],
    },
  },
  emits: ['update:modelValue', 'save'],
  setup() {
    const { mobile } = useDisplay()
    return { mobile }
  },
  data() {
    return {
      content: '',
      templateData: null,
      currentLine: '',
      currentLineStart: 0,
      currentLineEnd: 0,
      representatives: [],
      quickTexts: ['课', '题', '例', '变', 'T', 'P'],
    }
  },
  computed: {
    isMobile() {
      // 如果启用了强制一体机UI模式，返回false（使用桌面UI）
      const forceDesktopMode = getSetting('display.forceDesktopMode')
      if (forceDesktopMode) {
        return false
      }
      return this.mobile
    },
    dialogVisible: {
      get() {
        return this.modelValue
      },
      set(value) {
        this.$emit('update:modelValue', value)
      },
    },
    subject() {
      // 标题直接就是科目名称
      return this.title
    },
    hasTemplates() {
      return !!(this.templateData?.actions?.length || this.subjectBooks || this.commonBooks)
    },
    subjectBooks() {
      if (!this.subject || !this.templateData?.subjects?.[this.subject]?.books) {
        return null
      }
      return this.templateData.subjects[this.subject].books
    },
    commonBooks() {
      if (!this.templateData?.commonSubject?.books) {
        return null
      }
      return this.templateData.commonSubject.books
    },
    // 属性面板：作业本名（科目专属 + 公共）
    bookOptions() {
      const names = []
      for (const book of Object.keys(this.subjectBooks || {})) names.push(book)
      for (const book of Object.keys(this.commonBooks || {})) {
        if (!names.includes(book)) names.push(book)
      }
      return names
    },
    // 属性面板：上交时间（模板中的操作）
    actionOptions() {
      return Array.isArray(this.templateData?.actions) ? this.templateData.actions : []
    },
    showQuickTools() {
      return getSetting('display.showQuickTools')
    },
    showPasteButtons() {
      return getSetting('display.showPasteButtons')
    },
    autoSavePromptText() {
      return getSetting('edit.autoSavePromptText')
    },
    manualSavePromptText() {
      return getSetting('edit.manualSavePromptText')
    },
  },
  watch: {
    async modelValue(newValue) {
      if (newValue) {
        // 当对话框打开时，重置内容为初始内容；最后一行不是空行时，在文末加一个空行
        const initial = this.initialContent || ''
        this.content = initial === '' || initial.endsWith('\n') ? initial : initial + '\n'
        this.loadRepresentatives()
        // 加载模板数据
        let loaded = null
        try {
          loaded = await dataProvider.loadData('classworks-config-homework-template')
        } catch (error) {
          console.error('Failed to load homework templates:', error)
        }
        // 云端没有配置时补上默认属性，保证属性面板始终有可点击项
        const tpl = loaded && typeof loaded === 'object' ? loaded : {}
        const subjectBooks = tpl.subjects?.[this.subject]?.books
        const commonBooks = tpl.commonSubject?.books
        const hasBooks =
          (subjectBooks && Object.keys(subjectBooks).length > 0) ||
          (commonBooks && Object.keys(commonBooks).length > 0)
        this.templateData = {
          subjects: tpl.subjects || {},
          commonSubject: hasBooks
            ? { ...tpl.commonSubject, books: commonBooks || {} }
            : FALLBACK_TEMPLATE.commonSubject,
          actions:
            Array.isArray(tpl.actions) && tpl.actions.length
              ? tpl.actions
              : FALLBACK_TEMPLATE.actions,
        }
        this.$nextTick(() => {
          if (this.$refs.inputRef) {
            this.$refs.inputRef.focus()
            this.updateCurrentLine()
          }
        })
      }
    },
  },
  methods: {
    bookParts(book) {
      const subjectParts = this.subjectBooks?.[book]
      const commonParts = this.commonBooks?.[book]
      const parts = Array.isArray(subjectParts) ? subjectParts : commonParts
      return Array.isArray(parts) ? parts.filter(Boolean) : []
    },
    handleClose() {
      const trimmedContent = this.content.trim()
      if (trimmedContent !== this.initialContent.trim()) {
        this.$emit('save', trimmedContent)
      }
      this.dialogVisible = false
    },
    updateCurrentLine() {
      const textarea = this.$refs.inputRef.$el.querySelector('textarea')
      const cursorPosition = textarea.selectionStart
      const content = this.content

      let currentPos = 0
      const lines = content.split('\n')

      for (let i = 0; i < lines.length; i++) {
        const lineLength = lines[i].length
        const totalLength = currentPos + lineLength

        if (cursorPosition <= totalLength || i === lines.length - 1) {
          this.currentLine = lines[i]
          this.currentLineStart = currentPos
          this.currentLineEnd = totalLength
          break
        }

        currentPos = totalLength + 1 // +1 for the newline character
      }

      // 如果光标在文本末尾或内容为空
      if (!this.currentLine) {
        this.currentLine = ''
        this.currentLineStart = content.length
        this.currentLineEnd = content.length
      }
    },
    isBookSelected(book) {
      return this.currentLine.includes(book)
    },
    isPageSelected(book, page) {
      return this.currentLine.includes(page)
    },
    handleBookClick(book) {
      if (this.isBookSelected(book)) {
        // 删除包含该作业本的整行
        const lines = this.content.split('\n')
        const lineToDelete = lines.findIndex((line) => line.includes(book))
        if (lineToDelete !== -1) {
          lines.splice(lineToDelete, 1)
          this.content = lines.join('\n')
        }
      } else {
        // 在末尾插入新行
        const hasContent = this.content.trim().length > 0
        this.content = (hasContent ? this.content.trim() + '\n' : '') + book
      }
      this.$nextTick(() => {
        const textarea = this.$refs.inputRef.$el.querySelector('textarea')
        textarea.focus()

        if (!this.isBookSelected(book)) {
          // 找到新插入的行的末尾位置
          const lines = this.content.split('\n')
          let position = 0
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].includes(book)) {
              position += lines[i].length
              break
            }
            position += lines[i].length + 1 // +1 for newline
          }
          textarea.setSelectionRange(position, position)
        }
        this.updateCurrentLine()
      })
    },
    handlePageClick(book, page) {
      if (this.isPageSelected(book, page)) {
        // 删除当前行最后一处匹配的页码
        const start = this.currentLineStart
        const end = this.currentLineEnd
        const currentLineContent = this.content.slice(start, end)
        const lastIndex = currentLineContent.lastIndexOf(page)
        if (lastIndex !== -1) {
          const newLineContent =
            currentLineContent.slice(0, lastIndex) +
            currentLineContent.slice(lastIndex + page.length)
          this.content =
            this.content.slice(0, start) + newLineContent.trim() + this.content.slice(end)
        }
      } else {
        // 在当前行末尾插入
        const start = this.currentLineStart
        const end = this.currentLineEnd
        const currentLineContent = this.content.slice(start, end)
        this.content =
          this.content.slice(0, start) +
          currentLineContent.trim() +
          (currentLineContent.trim().length > 0 ? ' ' : '') +
          page +
          this.content.slice(end)
      }
      this.$nextTick(() => {
        const textarea = this.$refs.inputRef.$el.querySelector('textarea')
        textarea.focus()

        // 将光标移动到当前行末尾
        const lines = this.content.split('\n')
        let position = 0
        for (let i = 0; i < lines.length; i++) {
          position += lines[i].length
          if (position > this.currentLineStart) {
            break
          }
          position += 1 // +1 for newline
        }
        textarea.setSelectionRange(position, position)
        this.updateCurrentLine()
      })
    },
    insertTemplate(text) {
      const textarea = this.$refs.inputRef.$el.querySelector('textarea')
      const start = textarea.selectionStart
      const end = textarea.selectionEnd

      // 在快捷操作前添加空格
      const needsSpace =
        start > 0 && this.content[start - 1] !== ' ' && this.content[start - 1] !== '\n'
      this.content =
        this.content.slice(0, start) + (needsSpace ? ' ' : '') + text + this.content.slice(end)

      this.$nextTick(() => {
        textarea.focus()
        const newPosition = start + text.length + (needsSpace ? 1 : 0)
        textarea.setSelectionRange(newPosition, newPosition)
        this.updateCurrentLine()
      })
    },
    async loadRepresentatives() {
      // 先用首页已加载的科目配置同步渲染，避免云端读取慢时面板一直不出现
      this.representatives = this.presetRepresentatives.map((name) => String(name).trim()).filter(Boolean)
      try {
        const subjects = await dataProvider.loadData('classworks-config-subject')
        if (!Array.isArray(subjects)) return
        const current = subjects.find((item) => item.name === this.subject)
        const names = String(current?.representative || '')
          .split(/[,，、;；\s]+/)
          .map((name) => name.trim())
          .filter(Boolean)
        if (names.length) this.representatives = names
      } catch (error) {
        console.warn('Failed to load subject representatives:', error)
      }
    },
    // 在当前光标所在的整条作业末尾追加属性文本（自动补一个空格）
    appendToCurrentLine(text) {
      if (!text) return
      const textarea = this.$refs.inputRef?.$el.querySelector('textarea')
      const cursor =
        textarea && typeof textarea.selectionStart === 'number'
          ? textarea.selectionStart
          : this.currentLineEnd
      const content = this.content
      const lineStart = content.lastIndexOf('\n', Math.max(0, cursor - 1)) + 1
      let lineEnd = content.indexOf('\n', cursor)
      if (lineEnd === -1) lineEnd = content.length

      const lineText = content.slice(lineStart, lineEnd)
      const trimmed = lineText.replace(/\s+$/, '')
      const suffix = `${trimmed.length > 0 ? ' ' : ''}${text}`
      const insertAt = lineStart + trimmed.length

      this.content = content.slice(0, insertAt) + suffix + content.slice(lineEnd)

      this.$nextTick(() => {
        const el = this.$refs.inputRef?.$el.querySelector('textarea')
        if (!el) return
        el.focus()
        const newPosition = insertAt + suffix.length
        el.setSelectionRange(newPosition, newPosition)
        this.updateCurrentLine()
      })
    },
    // 在当前光标所在的整条作业末尾追加「给xx」，而不是插入到光标处
    appendRepresentative(name) {
      if (!name) return
      this.appendToCurrentLine(`给${name}`)
    },
    insertAtCursor(text) {
      if (!text) return

      const textarea = this.$refs.inputRef.$el.querySelector('textarea')
      const start = textarea.selectionStart
      const end = textarea.selectionEnd

      this.content = this.content.slice(0, start) + text + this.content.slice(end)

      this.$nextTick(() => {
        textarea.focus()
        const newPosition = start + text.length
        textarea.setSelectionRange(newPosition, newPosition)
        this.updateCurrentLine()
      })
    },
    deleteLastChar() {
      const textarea = this.$refs.inputRef.$el.querySelector('textarea')
      const start = textarea.selectionStart
      const end = textarea.selectionEnd

      if (start === end) {
        // 如果没有选中文本，删除光标前一个字符
        if (start > 0) {
          this.content = this.content.slice(0, start - 1) + this.content.slice(start)
          this.$nextTick(() => {
            textarea.focus()
            textarea.setSelectionRange(start - 1, start - 1)
            this.updateCurrentLine()
          })
        }
      } else {
        // 如果有选中文本，删除选中部分
        this.content = this.content.slice(0, start) + this.content.slice(end)
        this.$nextTick(() => {
          textarea.focus()
          textarea.setSelectionRange(start, start)
          this.updateCurrentLine()
        })
      }
    },
    // 从剪贴板读取内容并按光标位置组装新正文：有选中则替换，否则在光标处插入
    // 剪贴板完全为空时返回 null，空格或换行视为有效内容原样粘贴
    async buildContentWithPaste() {
      const text = await navigator.clipboard.readText()
      if (text == null || text === '') return null
      const textarea = this.$refs.inputRef.$el.querySelector('textarea')
      const start = textarea.selectionStart
      const end = textarea.selectionEnd
      return {
        content: this.content.slice(0, start) + text + this.content.slice(end),
        cursorPosition: start + text.length,
      }
    },
    // 从剪贴板粘贴，保留在对话框继续编辑
    async pasteFromClipboard() {
      try {
        const result = await this.buildContentWithPaste()
        if (!result) return
        this.content = result.content
        this.$nextTick(() => {
          const textarea = this.$refs.inputRef.$el.querySelector('textarea')
          textarea.focus()
          textarea.setSelectionRange(result.cursorPosition, result.cursorPosition)
          this.updateCurrentLine()
        })
      } catch (error) {
        console.error('Failed to read clipboard:', error)
      }
    },
    // 从剪贴板粘贴并直接保存关闭，插入逻辑与粘贴一致
    async pasteAndComplete() {
      try {
        const result = await this.buildContentWithPaste()
        if (!result) return
        this.content = result.content
        this.$emit('save', this.content.trim())
        this.dialogVisible = false
      } catch (error) {
        console.error('Failed to read clipboard:', error)
      }
    },
  },
}
</script>

<style scoped>
.template-buttons {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.attribute-panel {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  padding: 10px 12px;
}

.attribute-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.9rem;
  font-weight: 600;
  margin-bottom: 8px;
}

.attribute-group + .attribute-group {
  margin-top: 8px;
}

.attribute-label {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), 0.65);
  margin-bottom: 2px;
}

.book-chip {
  align-self: flex-start;
}

.pages-container {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-left: 16px;
}

.group-label {
  font-size: 0.875rem;
  color: rgba(0, 0, 0, 0.6);
  margin-right: 8px;
  white-space: nowrap;
}

:deep(.v-chip) {
  cursor: pointer;
  user-select: none;
}

.quick-tools {
  border-left: 1px solid rgba(0, 0, 0, 0.12);
  padding-left: 16px;
}

.gap-1 {
  gap: 4px;
}

.numeric-keypad {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 4px;
}

.representative-panel {
  padding: 8px;
  border: 1px solid rgba(var(--v-theme-primary), 0.25);
  border-radius: 8px;
  background: rgba(var(--v-theme-primary), 0.06);
}

.representative-title {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
  font-size: 0.8rem;
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
}

.representative-btn {
  text-transform: none;
}

.keypad-row {
  display: flex;
  gap: 4px;
}

.keypad-btn {
  flex: 1;
  min-width: 36px !important;
}

.space-btn {
  width: 100% !important;
}
</style>
