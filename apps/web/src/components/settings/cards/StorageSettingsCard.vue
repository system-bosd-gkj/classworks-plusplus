<template>
  <settings-card :loading="false" icon="mdi-database-cog-outline" title="缓存与存储">
    <v-alert class="mb-4" color="info" density="compact" variant="tonal">
      这里清理的是作业数据缓存，不会删除 PWA 版本快照。LTS 快照与版本回退资源不会被自动清理，
      只有你在“PWA 版本管理”中手动删除或浏览器清除站点数据时才会消失。
    </v-alert>

    <v-switch
      v-model="autoClean"
      color="primary"
      density="comfortable"
      hide-details
      label="自动清理过期作业缓存"
      @update:model-value="save"
    />

    <v-row class="mt-2">
      <v-col cols="12" sm="6">
        <v-text-field
          v-model.number="retentionDays"
          density="comfortable"
          hint="超过该天数的作业缓存会在启动时自动清理"
          label="保留天数"
          min="1"
          persistent-hint
          prepend-icon="mdi-calendar-clock"
          type="number"
          variant="outlined"
          @change="save"
        />
      </v-col>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model.number="maxCacheMB"
          density="comfortable"
          hint="作业缓存超过该体积时自动全部清理"
          label="体积上限（MB）"
          min="1"
          persistent-hint
          prepend-icon="mdi-database-alert"
          type="number"
          variant="outlined"
          @change="save"
        />
      </v-col>
    </v-row>

    <v-divider class="my-4" />

    <div class="d-flex flex-wrap align-center gap-3">
      <div class="text-body-2">
        当前作业缓存：<strong>{{ stats.count }}</strong> 条，约
        <strong>{{ statsMB }}</strong> MB
      </div>
      <v-spacer />
      <v-btn prepend-icon="mdi-refresh" variant="tonal" @click="refreshStats">刷新统计</v-btn>
      <v-btn :loading="cleaning" prepend-icon="mdi-broom" variant="tonal" @click="cleanExpired">
        清理过期缓存
      </v-btn>
      <v-btn color="error" prepend-icon="mdi-delete-sweep" variant="tonal" @click="confirmClear = true">
        清空作业缓存
      </v-btn>
    </div>

    <v-dialog v-model="confirmClear" max-width="460">
      <v-card rounded="xl">
        <v-card-title>确认清空作业缓存？</v-card-title>
        <v-card-text>
          将删除本机所有作业数据缓存，下次打开需要重新从服务器下载。PWA 版本快照和 LTS 回退资源不会被删除。
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirmClear = false">取消</v-btn>
          <v-btn color="error" variant="flat" @click="clearAll">确认清空</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-snackbar v-model="snackbar" :color="snackbarColor" :timeout="3000">
      {{ snackbarText }}
    </v-snackbar>
  </settings-card>
</template>

<script>
import SettingsCard from '@/components/SettingsCard.vue'
import {
  cleanupExpiredEntries,
  clearAllCacheEntries,
  getCacheStats,
} from '@/utils/cacheManager'
import { getSetting, setSetting } from '@/utils/settings'

export default {
  name: 'StorageSettingsCard',
  components: { SettingsCard },
  data() {
    return {
      autoClean: getSetting('storage.autoCleanEnabled') !== false,
      retentionDays: Number(getSetting('storage.retentionDays')) || 10,
      maxCacheMB: Number(getSetting('storage.maxCacheMB')) || 50,
      stats: { count: 0, bytes: 0 },
      cleaning: false,
      confirmClear: false,
      snackbar: false,
      snackbarText: '',
      snackbarColor: 'success',
    }
  },
  computed: {
    statsMB() {
      return (this.stats.bytes / 1024 / 1024).toFixed(2)
    },
  },
  mounted() {
    this.refreshStats()
  },
  methods: {
    save() {
      setSetting('storage.autoCleanEnabled', !!this.autoClean)
      setSetting('storage.retentionDays', Math.max(1, Number(this.retentionDays) || 10))
      setSetting('storage.maxCacheMB', Math.max(1, Number(this.maxCacheMB) || 50))
    },
    notify(text, color = 'success') {
      this.snackbarText = text
      this.snackbarColor = color
      this.snackbar = true
    },
    async refreshStats() {
      this.stats = await getCacheStats()
    },
    async cleanExpired() {
      this.cleaning = true
      try {
        const cleaned = await cleanupExpiredEntries()
        await this.refreshStats()
        this.notify(`已清理 ${cleaned} 条过期缓存`)
      } finally {
        this.cleaning = false
      }
    },
    async clearAll() {
      this.confirmClear = false
      this.cleaning = true
      try {
        const cleaned = await clearAllCacheEntries()
        await this.refreshStats()
        this.notify(`已清空 ${cleaned} 条作业缓存，PWA 快照未受影响`)
      } finally {
        this.cleaning = false
      }
    },
  },
}
</script>
