<template>
  <v-dialog v-model="visible" max-width="620">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="warning"> mdi-clipboard-alert-outline </v-icon>
        未完成作业统计
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="visible = false" />
      </v-card-title>
      <v-card-subtitle>
        {{ displayDate ? displayDate + ' · ' : '' }}按作业本分别记录，云同步至 KV 存储
      </v-card-subtitle>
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
            添加作业本卡片
          </v-btn>
        </div>

        <v-divider class="my-4" />

        <div v-if="!books.length" class="text-caption text-medium-emphasis">
          还没有作业本，填写上方名称与学号后添加；每本作业本会作为一张卡片显示在作业板中。
        </div>
        <div v-for="(book, bookIndex) in books" :key="`m-${book.name}-${bookIndex}`" class="manager-row">
          <div class="d-flex align-center">
            <span class="text-body-1 font-weight-medium">{{ book.name }}</span>
            <span class="text-caption text-medium-emphasis ml-2">{{ (book.ids || []).length }} 人</span>
            <v-spacer />
            <v-btn
              icon="mdi-delete-outline"
              size="small"
              variant="text"
              @click="$emit('remove-book', bookIndex)"
            />
          </div>
          <div class="d-flex flex-wrap gap-1 mt-1">
            <v-chip
              v-for="id in book.ids"
              :key="id"
              closable
              color="warning"
              size="small"
              variant="tonal"
              @click:close="$emit('remove-id', { index: bookIndex, id })"
            >
              {{ id }}
            </v-chip>
          </div>
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn color="error" variant="text" @click="$emit('clear-all')">清空全部</v-btn>
        <v-spacer />
        <v-btn color="primary" variant="text" @click="visible = false">完成</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import { parseUnfinishedIds } from '@/utils/unfinished'

export default {
  name: 'UnfinishedStatsBar',
  props: {
    modelValue: Boolean,
    dateString: {
      type: String,
      default: '',
    },
    books: {
      type: Array,
      default: () => [],
    },
  },
  emits: ['update:modelValue', 'add-book', 'remove-book', 'remove-id', 'clear-all'],
  data() {
    return {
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
    displayDate() {
      const raw = String(this.dateString || '')
      if (/^\d{8}$/.test(raw)) {
        return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
      }
      return raw
    },
  },
  methods: {
    addBook() {
      const name = this.draftName.trim()
      const ids = parseUnfinishedIds(this.draftIds)
      if (!name) {
        this.$message?.warning?.('请填写作业本名称')
        return
      }
      if (!ids.length) {
        this.$message?.warning?.('请填写未完成学号')
        return
      }
      this.$emit('add-book', { name, ids: [...new Set(ids)] })
      this.draftName = ''
      this.draftIds = ''
    },
  },
}
</script>

<style scoped>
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
