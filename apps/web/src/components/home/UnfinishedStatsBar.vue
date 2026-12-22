<template>
  <div v-if="books.length" class="unfinished-cards mb-4">
    <div class="d-flex align-center flex-wrap gap-2 mb-2">
      <v-icon color="warning" icon="mdi-clipboard-alert-outline" size="small" />
      <span class="text-body-2 font-weight-medium">未完成作业</span>
      <span class="text-caption text-medium-emphasis">{{ displayDate }}</span>
      <v-spacer />
      <v-btn size="small" variant="text" prepend-icon="mdi-plus" @click="openManager">
        添加作业本
      </v-btn>
    </div>

    <div class="unfinished-grid">
      <div
        v-for="(book, bookIndex) in books"
        :key="`${book.name}-${bookIndex}`"
        class="unfinished-card"
        :class="{ 'unfinished-card--collapsed': book.collapsed }"
      >
        <div class="unfinished-card__head">
          <span class="unfinished-card__name">{{ book.name }}</span>
          <span class="unfinished-card__count">{{ book.ids.length }} 人未交</span>
          <v-spacer />
          <v-btn
            :icon="book.collapsed ? 'mdi-chevron-down' : 'mdi-chevron-up'"
            size="x-small"
            variant="text"
            :title="book.collapsed ? '展开' : '收起'"
            @click.stop="toggleCollapse(bookIndex)"
          />
          <v-btn
            v-if="!book.collapsed"
            icon="mdi-close"
            size="x-small"
            variant="text"
            title="删除此作业本"
            @click.stop="removeBook(bookIndex)"
          />
        </div>

        <div v-if="book.collapsed" class="unfinished-card__marquee">
          <div class="unfinished-card__track">
            <span v-for="id in book.ids" :key="`a-${id}`" class="unfinished-card__tag">{{ id }}</span>
            <span
              v-for="id in book.ids"
              :key="`b-${id}`"
              class="unfinished-card__tag"
              aria-hidden="true"
            >
              {{ id }}
            </span>
          </div>
        </div>

        <div v-else class="unfinished-card__ids">
          <v-chip
            v-for="id in book.ids"
            :key="id"
            closable
            color="warning"
            size="small"
            variant="tonal"
            @click:close="removeId(bookIndex, id)"
          >
            {{ id }}
          </v-chip>
          <input
            v-model="book._input"
            class="unfinished-card__input"
            placeholder="输入学号，空格分隔"
            @keydown.enter.prevent="appendIds(book)"
            @blur="appendIds(book)"
          />
        </div>
      </div>
    </div>
  </div>

  <v-dialog v-model="visible" max-width="620">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="warning"> mdi-clipboard-alert-outline </v-icon>
        未完成作业统计
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="visible = false" />
      </v-card-title>
      <v-card-subtitle> {{ displayDate }} · 按作业本分别记录，仅保存在本机 </v-card-subtitle>
      <v-card-text>
        <div class="manager-form">
          <v-text-field
            v-model="draftName"
            density="comfortable"
            hide-details
            label="作业本名称（如：数学作业本）"
            prepend-inner-icon="mdi-book-outline"
            variant="outlined"
          />
          <v-textarea
            v-model="draftIds"
            auto-grow
            density="comfortable"
            hide-details
            label="未完成学号（空格 / 逗号 / 换行分隔，可一次粘贴多个）"
            prepend-inner-icon="mdi-account-multiple-remove-outline"
            rows="2"
            variant="outlined"
          />
          <v-btn block color="primary" prepend-icon="mdi-plus" variant="flat" @click="addBook">
            添加此卡片
          </v-btn>
        </div>

        <v-divider class="my-4" />

        <div v-if="!books.length" class="text-caption text-medium-emphasis">
          还没有作业本，填写上方名称与学号后添加。
        </div>
        <div v-for="(book, bookIndex) in books" :key="`m-${book.name}-${bookIndex}`" class="manager-row">
          <div class="d-flex align-center">
            <span class="text-body-1 font-weight-medium">{{ book.name }}</span>
            <span class="text-caption text-medium-emphasis ml-2">{{ book.ids.length }} 人</span>
            <v-spacer />
            <v-btn icon="mdi-delete-outline" size="small" variant="text" @click="removeBook(bookIndex)" />
          </div>
          <div class="d-flex flex-wrap gap-1 mt-1">
            <v-chip
              v-for="id in book.ids"
              :key="id"
              closable
              color="warning"
              size="small"
              variant="tonal"
              @click:close="removeId(bookIndex, id)"
            >
              {{ id }}
            </v-chip>
          </div>
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn color="error" variant="text" @click="clearAll">清空全部</v-btn>
        <v-spacer />
        <v-btn color="primary" variant="text" @click="visible = false">完成</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
const KEY_PREFIX = 'classworks-unfinished-'

function parseIds(raw) {
  return String(raw || '')
    .split(/[\s,，、;；]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export default {
  name: 'UnfinishedStatsBar',
  props: {
    modelValue: Boolean,
    dateString: {
      type: String,
      default: '',
    },
    students: {
      type: Array,
      default: () => [],
    },
  },
  emits: ['update:modelValue'],
  data() {
    return {
      books: [],
      draftName: '',
      draftIds: '',
    }
  },
  computed: {
    visible: {
      get() {
        return this.modelValue
      },
      set(value) {
        this.$emit('update:modelValue', value)
      },
    },
    storageKey() {
      return KEY_PREFIX + (this.dateString || 'unknown')
    },
    displayDate() {
      const raw = String(this.dateString || '')
      if (/^\d{8}$/.test(raw)) {
        return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
      }
      return raw
    },
  },
  watch: {
    dateString() {
      this.load()
    },
    books: {
      deep: true,
      handler() {
        this.save()
      },
    },
  },
  mounted() {
    this.load()
  },
  methods: {
    openManager() {
      this.visible = true
    },
    normalizeBooks(raw) {
      if (!Array.isArray(raw)) return []
      // 兼容旧版：字符串数组视为一个未命名作业本
      if (raw.length && typeof raw[0] === 'string') {
        return raw.length ? [{ name: '未完成作业', ids: raw.filter(Boolean) }] : []
      }
      return raw
        .filter((book) => book && typeof book === 'object')
        .map((book) => ({
          name: String(book.name || '未完成作业'),
          ids: Array.isArray(book.ids) ? book.ids.map(String).filter(Boolean) : [],
          collapsed: Boolean(book.collapsed),
        }))
    },
    load() {
      let books = []
      try {
        const raw = localStorage.getItem(this.storageKey)
        books = this.normalizeBooks(raw ? JSON.parse(raw) : [])
      } catch {
        books = []
      }
      this.books = books
    },
    save() {
      try {
        const plain = this.books.map((book) => ({
          name: book.name,
          ids: (book.ids || []).filter(Boolean),
          collapsed: Boolean(book.collapsed),
        }))
        localStorage.setItem(this.storageKey, JSON.stringify(plain))
      } catch {
        /* ignore quota errors */
      }
    },
    addBook() {
      const name = this.draftName.trim()
      const ids = parseIds(this.draftIds)
      if (!name) {
        this.$message?.warning?.('请填写作业本名称')
        return
      }
      if (!ids.length) {
        this.$message?.warning?.('请填写未完成学号')
        return
      }
      this.books.push({ name, ids: [...new Set(ids)], _input: '' })
      this.draftName = ''
      this.draftIds = ''
    },
    removeBook(index) {
      this.books.splice(index, 1)
    },
    toggleCollapse(index) {
      const book = this.books[index]
      if (!book) return
      book.collapsed = !book.collapsed
    },
    removeId(bookIndex, id) {
      const book = this.books[bookIndex]
      if (!book) return
      book.ids = book.ids.filter((item) => item !== id)
      if (!book.ids.length) this.books.splice(bookIndex, 1)
    },
    appendIds(book) {
      const ids = parseIds(book._input)
      if (!ids.length) {
        book._input = ''
        return
      }
      book.ids = [...new Set([...(book.ids || []), ...ids])]
      book._input = ''
    },
    clearAll() {
      this.books = []
    },
  },
}
</script>

<style scoped>
.unfinished-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 12px;
}

.unfinished-card {
  display: flex;
  flex-direction: column;
  min-height: 156px;
  padding: 14px 16px;
  border-radius: 16px;
  background: rgba(var(--v-theme-warning), 0.1);
  border: 1px solid rgba(var(--v-theme-warning), 0.26);
  transition: min-height 0.2s ease;
}

/* 收起后变成一条细长方形，学号自动滚动 */
.unfinished-card--collapsed {
  grid-column: 1 / -1;
  min-height: 0;
  padding: 8px 16px;
}

.unfinished-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.unfinished-card--collapsed .unfinished-card__head {
  margin-bottom: 0;
}

.unfinished-card__marquee {
  margin-top: 6px;
  overflow: hidden;
  mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent);
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent);
}

.unfinished-card__track {
  display: inline-flex;
  gap: 14px;
  white-space: nowrap;
  animation: unfinished-marquee 14s linear infinite;
}

.unfinished-card:hover .unfinished-card__track {
  animation-play-state: paused;
}

.unfinished-card__tag {
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--v-theme-warning));
}

@keyframes unfinished-marquee {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

.unfinished-card__name {
  font-size: 1rem;
  font-weight: 700;
}

.unfinished-card__count {
  margin-left: 8px;
  font-size: 0.95rem;
  color: rgba(var(--v-theme-on-surface), 0.7);
}

.unfinished-card__ids {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 1rem;
}

.unfinished-card__input {
  min-width: 110px;
  flex: 1;
  height: 26px;
  padding: 0 8px;
  border: 1px dashed rgba(var(--v-theme-warning), 0.45);
  border-radius: 8px;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), 0.9);
  font-size: 0.9rem;
  outline: none;
}

.unfinished-card__input:focus {
  border-color: rgb(var(--v-theme-warning));
}

.manager-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.manager-row {
  padding: 8px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.16);
}

.manager-row:last-child {
  border-bottom: none;
}
</style>
