<template>
  <settings-card border icon="mdi-treasure-chest" title="百宝箱">
    <v-list>
      <setting-item :setting-key="'performance.energySaving'" />
      <v-divider class="my-2" />
      <setting-item :setting-key="'display.cardKaiti'" />
      <v-divider class="my-2" />
      <setting-item :setting-key="'display.toolbarAutoMinimize'" />
    </v-list>

    <v-divider class="my-2" />

    <div class="pa-4">
      <div class="d-flex align-center mb-2">
        <v-icon class="mr-2" icon="mdi-notebook-outline" />
        <span class="text-subtitle-1">备忘录</span>
        <v-chip class="ml-2" size="x-small" variant="tonal" :color="syncChip.color">
          {{ syncChip.text }}
        </v-chip>
        <v-spacer />
        <span class="text-caption text-medium-emphasis mr-3">{{ memo.length }} 字</span>
        <v-btn
          :disabled="!memo"
          prepend-icon="mdi-content-copy"
          size="small"
          variant="text"
          @click="copyMemo"
        >
          复制
        </v-btn>
      </div>
      <v-textarea
        v-model="memo"
        class="glass-card memo-textarea"
        density="comfortable"
        hide-details
        placeholder="在这里记录备忘，支持直接粘贴文本…"
        rows="8"
        variant="outlined"
        @update:model-value="onMemoInput"
      />
      <div class="text-caption text-medium-emphasis mt-2">
        内容随作业数据一起保存在 KV 中，多端同步；离线时先存本机，联网后自动上传。
      </div>
    </div>
  </settings-card>
</template>

<script>
import SettingsCard from '@/components/SettingsCard.vue'
import SettingItem from '@/components/settings/SettingItem.vue'
import dataProvider from '@/utils/dataProvider'

const MEMO_KEY = 'classworks-treasure-memo'
const MEMO_CACHE_KEY = 'classworks-treasure-memo-cache'

export default {
  name: 'TreasureBoxCard',
  components: { SettingsCard, SettingItem },
  data() {
    return {
      memo: '',
      syncState: 'loading',
      saveTimer: null,
      pendingSave: false,
    }
  },
  computed: {
    syncChip() {
      if (this.syncState === 'synced') return { text: '已同步', color: 'success' }
      if (this.syncState === 'saving') return { text: '上传中', color: 'info' }
      if (this.syncState === 'error') return { text: '上传失败', color: 'error' }
      if (this.syncState === 'local') return { text: '仅本机', color: 'warning' }
      return { text: '读取中', color: 'grey' }
    },
  },
  async mounted() {
    try {
      this.memo = localStorage.getItem(MEMO_CACHE_KEY) || localStorage.getItem(MEMO_KEY) || ''
    } catch {
      this.memo = ''
    }
    await this.loadFromServer()
  },
  beforeUnmount() {
    if (this.pendingSave) this.flushSave()
  },
  methods: {
    async loadFromServer() {
      try {
        const response = await dataProvider.loadData(MEMO_KEY)
        if (response && response.success !== false && typeof response === 'object') {
          const content = typeof response.content === 'string' ? response.content : ''
          if (content || !this.memo) {
            this.memo = content
            this.cacheLocally(content)
          }
          this.syncState = 'synced'
          // 服务器为空但本机有内容时，自动补传一次
          if (!content && this.memo) await this.flushSave()
          return
        }
        this.syncState = 'local'
        if (this.memo) await this.flushSave()
      } catch {
        this.syncState = 'error'
      }
    },
    onMemoInput(value) {
      this.cacheLocally(value)
      this.syncState = 'saving'
      this.pendingSave = true
      if (this.saveTimer) clearTimeout(this.saveTimer)
      this.saveTimer = setTimeout(() => {
        this.flushSave()
      }, 1000)
    },
    cacheLocally(value) {
      try {
        localStorage.setItem(MEMO_CACHE_KEY, value)
        localStorage.setItem(MEMO_KEY, value)
      } catch {
        /* ignore */
      }
    },
    async flushSave() {
      if (this.saveTimer) {
        clearTimeout(this.saveTimer)
        this.saveTimer = null
      }
      this.pendingSave = false
      try {
        const response = await dataProvider.saveData(MEMO_KEY, {
          content: this.memo,
          updatedAt: Date.now(),
        })
        if (response && response.success === false) throw new Error(response.error?.message || '')
        this.syncState = response?.queuedForSync ? 'local' : 'synced'
      } catch {
        this.syncState = 'error'
      }
    },
    async copyMemo() {
      if (!this.memo) return
      try {
        await navigator.clipboard.writeText(this.memo)
        this.$message?.success?.('已复制', '备忘录内容已复制到剪贴板')
      } catch {
        this.$message?.error?.('复制失败', '请手动选择文本复制')
      }
    },
  },
}
</script>

<style scoped>
.memo-textarea :deep(textarea) {
  font-family: inherit;
  line-height: 1.7;
}
</style>
