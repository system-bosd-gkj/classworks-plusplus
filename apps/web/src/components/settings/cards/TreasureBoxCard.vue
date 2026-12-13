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
        @update:model-value="saveMemo"
      />
      <div class="text-caption text-medium-emphasis mt-2">内容只保存在本机，不会上传到服务器。</div>
    </div>
  </settings-card>
</template>

<script>
import SettingsCard from '@/components/SettingsCard.vue'
import SettingItem from '@/components/settings/SettingItem.vue'

const MEMO_KEY = 'classworks-treasure-memo'

export default {
  name: 'TreasureBoxCard',
  components: { SettingsCard, SettingItem },
  data() {
    return {
      memo: '',
    }
  },
  mounted() {
    try {
      this.memo = localStorage.getItem(MEMO_KEY) || ''
    } catch {
      this.memo = ''
    }
  },
  methods: {
    saveMemo() {
      try {
        localStorage.setItem(MEMO_KEY, this.memo)
      } catch {
        /* ignore */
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
