<template>
  <v-card border rounded="xl">
    <v-card-title class="d-flex align-center">
      <v-icon class="mr-2" color="primary"> mdi-application-cog </v-icon>
      应用（仅桌面端）
    </v-card-title>
    <v-card-subtitle>以下设置仅在 Classworks++ Desktop 桌面端生效</v-card-subtitle>
    <v-card-text>
      <div class="setting-row">
        <div>
          <div class="text-body-1">开机自启动</div>
          <div class="text-caption text-medium-emphasis">登录系统后自动启动 Classworks++ Desktop</div>
        </div>
        <v-switch
          v-model="autoLaunch"
          color="primary"
          hide-details
          :loading="savingAutoLaunch"
          @update:model-value="updateAutoLaunch"
        />
      </div>

      <v-divider class="my-3" />

      <div class="setting-row">
        <div>
          <div class="text-body-1">窗口层级</div>
          <div class="text-caption text-medium-emphasis">置顶显示在所有窗口之上，置底显示在其他窗口之下</div>
        </div>
        <v-btn-toggle v-model="windowLayer" color="primary" density="compact" @update:model-value="updateWindowLayer">
          <v-btn value="normal">普通</v-btn>
          <v-btn value="top">置顶</v-btn>
          <v-btn value="bottom">置底</v-btn>
        </v-btn-toggle>
      </div>

      <v-divider class="my-3" />

      <div class="setting-row setting-row--column">
        <div class="d-flex align-center w-100">
          <div>
            <div class="text-body-1">数据存储位置</div>
            <div class="text-caption text-medium-emphasis break-all">{{ storageDir || '加载中…' }}</div>
          </div>
          <v-spacer />
          <v-btn color="primary" variant="tonal" @click="chooseStorageDir">更改位置</v-btn>
        </div>
        <div class="d-flex flex-wrap gap-2 mt-2">
          <v-btn prepend-icon="mdi-folder-open-outline" size="small" variant="text" @click="openStorageDir">
            打开目录
          </v-btn>
          <v-btn prepend-icon="mdi-restart" size="small" variant="text" @click="relaunchApp">
            立即重启生效
          </v-btn>
        </div>
      </div>

      <v-divider class="my-3" />

      <div class="setting-row">
        <div>
          <div class="text-body-1">随机点名浮窗</div>
          <div class="text-caption text-medium-emphasis">独立浮窗显示随机点名界面，不显示作业内容</div>
        </div>
        <div class="d-flex align-center gap-2">
          <v-btn size="small" variant="tonal" @click="openPickerWindow">打开浮窗</v-btn>
          <v-switch
            v-model="pickerWindow"
            color="primary"
            hide-details
            @update:model-value="updatePickerWindow"
          />
        </div>
      </div>

      <v-divider class="my-3" />

      <div class="section-title">卡片视图浮窗</div>
      <div class="setting-row">
        <span class="text-body-2">窗口层级</span>
        <v-btn-toggle v-model="cards.layer" color="primary" density="compact" @update:model-value="saveCardsConfig">
          <v-btn value="normal">普通</v-btn>
          <v-btn value="top">置顶</v-btn>
          <v-btn value="bottom">置底</v-btn>
        </v-btn-toggle>
      </div>
      <div class="setting-row">
        <span class="text-body-2">背景色</span>
        <input v-model="cards.background" class="color-input" type="color" @change="saveCardsConfig" />
      </div>
      <div class="setting-row">
        <span class="text-body-2">透明度</span>
        <v-slider
          v-model="cards.opacity"
          :max="1"
          :min="0.2"
          :step="0.05"
          color="primary"
          density="compact"
          hide-details
          class="flex-grow-1 ml-4"
          @end="saveCardsConfig"
        />
      </div>
      <div class="d-flex justify-end">
        <v-btn
          color="primary"
          prepend-icon="mdi-view-grid-outline"
          variant="tonal"
          @click="openCardsPreview"
        >
          打开卡片视图
        </v-btn>
      </div>

      <v-divider class="my-3" />

      <div class="section-title">边栏视图</div>
      <div class="setting-row">
        <span class="text-body-2">窗口层级</span>
        <v-btn-toggle v-model="sidebar.layer" color="primary" density="compact" @update:model-value="saveSidebarConfig">
          <v-btn value="normal">普通</v-btn>
          <v-btn value="top">置顶</v-btn>
          <v-btn value="bottom">置底</v-btn>
        </v-btn-toggle>
      </div>
      <div class="setting-row">
        <span class="text-body-2">背景色</span>
        <input v-model="sidebar.background" class="color-input" type="color" @change="saveSidebarConfig" />
      </div>
      <div class="setting-row">
        <span class="text-body-2">透明度</span>
        <v-slider
          v-model="sidebar.opacity"
          :max="1"
          :min="0.2"
          :step="0.05"
          color="primary"
          density="compact"
          hide-details
          class="flex-grow-1 ml-4"
          @end="saveSidebarConfig"
        />
      </div>
      <div class="setting-row">
        <span class="text-body-2">自动滚动</span>
        <v-switch v-model="sidebar.autoScroll" color="primary" hide-details @update:model-value="saveSidebarConfig" />
      </div>
      <div class="d-flex justify-end">
        <v-btn
          color="primary"
          prepend-icon="mdi-dock-right"
          variant="tonal"
          @click="openSidebar"
        >
          打开边栏视图
        </v-btn>
      </div>
    </v-card-text>
  </v-card>
</template>

<script>
function readConfig(key, fallback) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null')
    return raw && typeof raw === 'object' ? { ...fallback, ...raw } : { ...fallback }
  } catch {
    return { ...fallback }
  }
}

export default {
  name: 'DesktopAppCard',
  data() {
    return {
      autoLaunch: false,
      savingAutoLaunch: false,
      windowLayer: 'normal',
      storageDir: '',
      pickerWindow: false,
      cards: readConfig('cwd.view.cards', {
        layer: 'top',
        background: '#1f2937',
        opacity: 0.82,
      }),
      sidebar: readConfig('cwd.view.sidebar', {
        layer: 'top',
        background: '#1f2937',
        opacity: 0.82,
        autoScroll: true,
      }),
    }
  },
  async mounted() {
    await this.loadDesktopSettings()
  },
  methods: {
    api() {
      return typeof window !== 'undefined' ? window.classworksDesktop : null
    },
    async loadDesktopSettings() {
      const api = this.api()
      if (!api?.getDesktopSettings) return
      try {
        const info = await api.getDesktopSettings()
        if (!info) return
        this.autoLaunch = Boolean(info.autoLaunch)
        this.windowLayer = info.windowLayer || 'normal'
        this.storageDir = info.storageDir || ''
        this.pickerWindow = Boolean(info.pickerWindow)
      } catch {
        /* ignore */
      }
    },
    async updateAutoLaunch(value) {
      const api = this.api()
      if (!api?.setAutoLaunch) return
      this.savingAutoLaunch = true
      try {
        const ok = await api.setAutoLaunch(Boolean(value))
        if (!ok) this.autoLaunch = !value
      } finally {
        this.savingAutoLaunch = false
      }
    },
    async updateWindowLayer(layer) {
      const api = this.api()
      if (!api?.setWindowLayer) return
      const ok = await api.setWindowLayer(layer)
      if (!ok) this.windowLayer = 'normal'
    },
    async chooseStorageDir() {
      const api = this.api()
      if (!api?.chooseStorageDir) return
      const result = await api.chooseStorageDir()
      if (result?.storageDir) {
        this.storageDir = result.storageDir
        this.$message?.success?.('已设置存储位置', '重启应用后生效')
      }
    },
    async openStorageDir() {
      await this.api()?.openStorageDir?.()
    },
    async relaunchApp() {
      await this.api()?.relaunch?.()
    },
    async openPickerWindow() {
      await this.api()?.setPickerWindow?.(true)
      this.pickerWindow = true
    },
    async updatePickerWindow(value) {
      await this.api()?.setPickerWindow?.(Boolean(value))
    },
    saveCardsConfig() {
      localStorage.setItem('cwd.view.cards', JSON.stringify(this.cards))
    },
    saveSidebarConfig() {
      localStorage.setItem('cwd.view.sidebar', JSON.stringify(this.sidebar))
    },
    openCardsPreview() {
      this.saveCardsConfig()
      this.api()?.openCardView?.([], { ...this.cards })
    },
    openSidebar() {
      this.saveSidebarConfig()
      this.api()?.openSidebarView?.({ ...this.sidebar })
    },
  },
}
</script>

<style scoped>
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 6px 0;
}

.setting-row--column {
  flex-direction: column;
  align-items: stretch;
}

.section-title {
  font-size: 0.95rem;
  font-weight: 700;
  margin-bottom: 6px;
}

.color-input {
  width: 46px;
  height: 32px;
  padding: 0;
  border: 1px solid rgba(128, 128, 128, 0.3);
  border-radius: 8px;
  background: transparent;
}

.break-all {
  word-break: break-all;
}
</style>
