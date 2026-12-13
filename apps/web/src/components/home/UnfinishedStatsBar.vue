<template>
  <div v-if="ids.length" class="unfinished-bar mb-3">
    <div class="d-flex align-center flex-wrap gap-2">
      <v-icon color="warning" icon="mdi-clipboard-alert-outline" size="small" />
      <span class="text-body-2 font-weight-medium">未完成作业 {{ ids.length }} 人</span>
      <v-chip
        v-for="id in ids"
        :key="id"
        closable
        color="warning"
        size="small"
        variant="tonal"
        @click:close="removeId(id)"
      >
        {{ id }}
      </v-chip>
      <v-spacer />
      <v-btn size="small" variant="text" @click="visible = true">管理</v-btn>
    </div>
  </div>

  <v-dialog v-model="visible" max-width="520">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="warning"> mdi-clipboard-alert-outline </v-icon>
        未完成作业统计
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="visible = false" />
      </v-card-title>
      <v-card-subtitle>
        {{ dateString }} · 共 {{ ids.length }} 人未完成
      </v-card-subtitle>
      <v-card-text>
        <v-combobox
          v-model="draft"
          chips
          closable-chips
          density="comfortable"
          hint="输入学号或姓名后回车；点击 chip 上的 × 可快速删除"
          :item-title="itemTitle"
          :items="students"
          label="未完成学生"
          multiple
          persistent-hint
          prepend-icon="mdi-account-multiple-remove-outline"
          variant="outlined"
        />
        <div class="text-caption text-medium-emphasis mt-2">
          数据只保存在本机，按日期分别记录；不会上传到服务器。
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn color="error" variant="text" @click="clearAll">清空</v-btn>
        <v-spacer />
        <v-btn color="primary" variant="text" @click="visible = false">完成</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
const KEY_PREFIX = 'classworks-unfinished-'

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
      ids: [],
      draft: [],
    }
  },
  computed: {
    visible: {
      get() {
        return this.modelValue
      },
      set(value) {
        this.$emit('update:modelValue', value)
        if (value) this.draft = [...this.ids]
      },
    },
    storageKey() {
      return KEY_PREFIX + (this.dateString || 'unknown')
    },
  },
  watch: {
    dateString() {
      this.load()
    },
    draft(value) {
      this.ids = (value || []).filter(Boolean)
      this.save()
    },
  },
  mounted() {
    this.load()
  },
  methods: {
    itemTitle(item) {
      return typeof item === 'string' ? item : item?.name || String(item)
    },
    load() {
      try {
        const raw = localStorage.getItem(this.storageKey)
        const list = raw ? JSON.parse(raw) : []
        this.ids = Array.isArray(list) ? list : []
      } catch {
        this.ids = []
      }
      this.draft = [...this.ids]
    },
    save() {
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(this.ids))
      } catch {
        /* ignore */
      }
    },
    removeId(id) {
      this.draft = this.draft.filter((item) => item !== id)
    },
    clearAll() {
      this.draft = []
    },
  },
}
</script>

<style scoped>
.unfinished-bar {
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(var(--v-theme-warning), 0.12);
  border: 1px solid rgba(var(--v-theme-warning), 0.28);
}
</style>
