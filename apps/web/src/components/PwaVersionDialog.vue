<template>
  <v-dialog v-model="visible" max-width="680" scrollable>
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-update </v-icon>
        PWA 版本管理
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="visible = false" />
      </v-card-title>
      <v-card-subtitle>
        当前版本 {{ appVersion }} · {{ standalone ? 'PWA 独立窗口' : '浏览器' }}
      </v-card-subtitle>
      <v-card-text>
        <v-alert class="mb-3" color="info" density="compact" variant="tonal">
          更新会下载最新版本并重启应用；回退会使用本机保存的版本快照，离线也可回到旧版本。
          每个版本需要在本机运行过一次并完成缓存后才会生成快照，从未运行过的旧版本无法回退。
          LTS 快照会自动创建并永久保留，不会被缓存清理删除。
        </v-alert>

        <div class="d-flex flex-wrap gap-2 mb-3">
          <v-btn
            :loading="updating"
            color="primary"
            prepend-icon="mdi-cloud-download"
            variant="flat"
            @click="handleUpdate"
          >
            检查并更新
          </v-btn>
          <v-btn prepend-icon="mdi-history" variant="tonal" @click="refresh"> 刷新版本列表 </v-btn>
          <v-btn
            v-if="ltsVersion"
            color="warning"
            prepend-icon="mdi-shield-check"
            variant="tonal"
            @click="handleLtsRollback"
          >
            回退到 LTS
          </v-btn>
          <v-btn
            :loading="snapshotting"
            prepend-icon="mdi-content-save"
            variant="tonal"
            @click="handleSnapshot"
          >
            补存当前快照
          </v-btn>
          <v-spacer />
          <v-btn color="warning" prepend-icon="mdi-backup-restore" variant="text" @click="handleRestore">
            恢复最新版本
          </v-btn>
        </div>

        <div class="text-subtitle-2 mb-2">版本历史</div>
        <v-list class="version-list" density="comfortable">
          <v-list-item v-for="entry in history" :key="entry.version">
            <template #prepend>
              <v-icon :color="isCurrent(entry) ? 'success' : 'grey'">
                {{ isCurrent(entry) ? 'mdi-check-circle' : 'mdi-history' }}
              </v-icon>
            </template>
            <v-list-item-title class="d-flex align-center gap-2">
              <span v-if="entry.title" class="font-weight-medium">{{ entry.title }}</span>
              <span>{{ entry.version }}</span>
              <v-chip v-if="isCurrent(entry)" color="success" size="x-small" variant="tonal">
                当前
              </v-chip>
              <v-chip
                v-if="entry.version === ltsVersion"
                color="warning"
                size="x-small"
                variant="tonal"
              >
                LTS
              </v-chip>
              <v-chip v-if="entry.archived" color="grey" size="x-small" variant="tonal">
                归档
              </v-chip>
              <v-chip v-else-if="snapshots[entry.version]" color="info" size="x-small" variant="tonal">
                可回退
              </v-chip>
              <v-chip v-else color="grey" size="x-small" variant="tonal"> 无快照 </v-chip>
            </v-list-item-title>
            <v-list-item-subtitle>
              {{ formatDate(entry.date) }}
              <span v-if="entry.archived"> · 归档记录，本机无快照时不可回退</span>
            </v-list-item-subtitle>
            <div class="version-changelog">
              <div v-for="(line, index) in entry.changelog || []" :key="index">· {{ line }}</div>
            </div>
            <template #append>
              <v-btn
                :disabled="isCurrent(entry) || !snapshots[entry.version]"
                color="warning"
                size="small"
                variant="tonal"
                @click="handleRollback(entry)"
              >
                回退
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
        <div v-if="!history.length" class="text-center text-medium-emphasis py-4">
          暂无版本记录
        </div>

        <div class="d-flex align-center mt-4 mb-2 flex-wrap gap-2">
          <div class="text-subtitle-2">GitHub 历史版本</div>
          <v-chip v-if="fastestMirror" color="success" size="x-small" variant="tonal">
            最快镜像：{{ fastestMirror.name }} · {{ fastestMirror.latency }}ms
          </v-chip>
          <v-spacer />
          <v-btn
            :loading="testingMirrors"
            prepend-icon="mdi-speedometer"
            size="small"
            variant="text"
            @click="measureMirrors(true)"
          >
            镜像测速
          </v-btn>
          <v-btn
            :loading="loadingRemote"
            prepend-icon="mdi-cloud-refresh"
            size="small"
            variant="text"
            @click="loadRemoteReleases"
          >
            获取列表
          </v-btn>
        </div>
        <v-alert v-if="remoteError" class="mb-2" color="error" density="compact" variant="tonal">
          {{ remoteError }}
        </v-alert>
        <v-list v-if="remoteReleases.length" class="version-list" density="comfortable">
          <v-list-item v-for="release in remoteReleases" :key="release.version">
            <template #prepend>
              <v-icon :color="snapshots[release.version] ? 'info' : 'grey'">
                mdi-github
              </v-icon>
            </template>
            <v-list-item-title class="d-flex align-center gap-2">
              <span class="font-weight-medium">{{ release.title }}</span>
              <v-chip v-if="release.prerelease" color="deep-purple" size="x-small" variant="tonal">
                Beta
              </v-chip>
              <v-chip
                v-if="snapshots[release.version]"
                color="info"
                size="x-small"
                variant="tonal"
              >
                已下载
              </v-chip>
            </v-list-item-title>
            <v-list-item-subtitle>
              {{ formatDate(release.date) }} · {{ release.version }}
            </v-list-item-subtitle>
            <div class="version-changelog">
              <div v-for="(line, index) in release.changelog" :key="index">· {{ line }}</div>
            </div>
            <template #append>
              <v-btn
                v-if="!snapshots[release.version]"
                :disabled="!release.asset || Boolean(downloadingVersion)"
                :loading="downloadingVersion === release.version"
                color="primary"
                size="small"
                variant="tonal"
                @click="handleRemoteDownload(release)"
              >
                {{ release.asset ? '下载' : '无安装包' }}
              </v-btn>
              <v-btn
                v-else
                color="warning"
                size="small"
                variant="tonal"
                @click="handleRollback(release)"
              >
                回退
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
        <div v-else-if="!loadingRemote" class="text-caption text-medium-emphasis mb-2">
          点击「获取列表」从 GitHub 读取历史版本（自动使用 21 个公益镜像中最快的一个）。
        </div>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn color="primary" variant="text" @click="visible = false"> 关闭 </v-btn>
      </v-card-actions>
    </v-card>

    <v-snackbar v-model="snackbar" :color="snackbarColor" :timeout="3500">
      {{ message }}
    </v-snackbar>
  </v-dialog>
</template>

<script>
import {
  APP_VERSION,
  recordCurrentVersion,
  hasSnapshot,
  applyUpdate,
  rollbackTo,
  restoreLatest,
  isPwaStandalone,
  getLtsVersion,
  fetchGithubReleases,
  downloadReleaseSnapshot,
  getFastestMirror,
} from '@/utils/pwaVersions'

export default {
  name: 'PwaVersionDialog',
  props: {
    modelValue: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:modelValue'],
  data() {
    return {
      history: [],
      snapshots: {},
      ltsVersion: getLtsVersion(),
      appVersion: APP_VERSION,
      standalone: isPwaStandalone(),
      updating: false,
      snapshotting: false,
      loadingRemote: false,
      downloadingVersion: '',
      remoteReleases: [],
      remoteError: '',
      fastestMirror: null,
      testingMirrors: false,
      snackbar: false,
      message: '',
      snackbarColor: 'info',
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
  },
  watch: {
    modelValue(value) {
      if (value) this.refresh()
    },
  },
  methods: {
    notify(message, color = 'info') {
      this.message = message
      this.snackbarColor = color
      this.snackbar = true
    },
    isCurrent(entry) {
      return entry.version === this.appVersion
    },
    formatDate(date) {
      if (!date) return ''
      try {
        return new Date(date).toLocaleString('zh-CN')
      } catch {
        return date
      }
    },
    async refresh() {
      this.history = await recordCurrentVersion()
      await this.refreshSnapshotMap()
      this.ltsVersion = getLtsVersion()
      this.measureMirrors(false)
    },
    async measureMirrors(force = true) {
      if (this.testingMirrors) return
      this.testingMirrors = true
      try {
        this.fastestMirror = await getFastestMirror(force)
      } finally {
        this.testingMirrors = false
      }
    },
    async refreshSnapshotMap() {
      const map = {}
      for (const entry of [...this.history, ...this.remoteReleases]) {
        map[entry.version] = await hasSnapshot(entry.version)
      }
      this.snapshots = map
    },
    async loadRemoteReleases() {
      this.loadingRemote = true
      this.remoteError = ''
      try {
        this.remoteReleases = await fetchGithubReleases()
        await this.refreshSnapshotMap()
      } catch (error) {
        this.remoteError = `获取 GitHub 版本失败：${error.message || '网络错误'}`
      } finally {
        this.loadingRemote = false
      }
    },
    async handleRemoteDownload(release) {
      this.downloadingVersion = release.version
      const result = await downloadReleaseSnapshot(release)
      this.downloadingVersion = ''
      this.notify(result.message, result.ok ? 'success' : 'error')
      if (result.ok) await this.refreshSnapshotMap()
    },
    async handleUpdate() {
      this.updating = true
      const result = await applyUpdate()
      this.updating = false
      this.notify(result.message, result.ok ? 'success' : 'error')
    },
    async handleRollback(entry) {
      const result = await rollbackTo(entry.version)
      this.notify(result.message, result.ok ? 'warning' : 'error')
    },
    async handleLtsRollback() {
      if (!this.ltsVersion) return
      const result = await rollbackTo(this.ltsVersion)
      this.notify(result.message, result.ok ? 'warning' : 'error')
    },
    async handleSnapshot() {
      this.snapshotting = true
      try {
        await recordCurrentVersion()
        await this.refresh()
        this.notify('当前版本快照已更新', 'success')
      } catch {
        this.notify('快照保存失败，请确认已联网并刷新页面', 'error')
      } finally {
        this.snapshotting = false
      }
    },
    async handleRestore() {
      const result = await restoreLatest()
      this.notify(result.message, result.ok ? 'success' : 'error')
    },
  },
}
</script>

<style scoped>
.gap-2 {
  gap: 8px;
}

.version-list {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
}

.version-changelog {
  font-size: 0.74rem;
  opacity: 0.7;
  margin-top: 4px;
  line-height: 1.5;
}
</style>
