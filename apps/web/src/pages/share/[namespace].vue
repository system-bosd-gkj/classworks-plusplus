<template>
  <div class="share-page">
    <div class="share-shell">
      <header class="share-header">
        <div>
          <div class="share-title">Classworks++ 作业板</div>
          <div class="share-sub">只读分享 · {{ namespace || '未指定命名空间' }}</div>
        </div>
        <div class="share-actions">
          <v-chip v-if="dateText" color="primary" variant="tonal" prepend-icon="mdi-calendar">
            {{ dateText }}
          </v-chip>
          <v-btn
            :loading="loading"
            color="primary"
            prepend-icon="mdi-content-save"
            variant="flat"
            @click="saveToLocal"
          >
            存到本机
          </v-btn>
          <v-btn
            :loading="loading"
            prepend-icon="mdi-refresh"
            variant="tonal"
            @click="fetchData(true)"
          >
            刷新
          </v-btn>
        </div>
      </header>

      <v-alert v-if="errorText" class="mt-4" type="error" variant="tonal" closable>
        {{ errorText }}
      </v-alert>

      <div v-if="loading && subjectList.length === 0" class="share-loading">
        <v-progress-circular indeterminate color="primary" size="44" />
        <div class="mt-3 text-medium-emphasis">正在读取分享作业…</div>
      </div>

      <div v-else-if="subjectList.length === 0" class="share-empty">
        <v-icon icon="mdi-inbox-outline" size="56" />
        <div class="mt-3 text-medium-emphasis">该命名空间今天还没有作业</div>
      </div>

      <div v-else class="share-grid">
        <v-card v-for="item in subjectList" :key="item.subject" border class="share-card" rounded="xl">
          <v-card-title class="share-card-title">{{ item.subject }}</v-card-title>
          <v-card-text>
            <div v-for="(line, index) in item.lines" :key="index" class="share-line">
              <span class="share-index">{{ index + 1 }}</span>
              <span class="share-text">{{ line }}</span>
            </div>
          </v-card-text>
        </v-card>
      </div>

      <footer class="share-footer">
        分享页只读取 KV 数据（每分钟自动刷新），对 KV 没有写入权限。<br />
        点「存到本机」后可以切到本地模式继续编辑，改动只保存在这台设备，不会上传到 KV。
      </footer>
    </div>
  </div>
</template>

<script>
import { DEFAULT_KV_SERVER } from '@classworks/shared'
import { getSetting, setSetting } from '@/utils/settings'
import { kvLocalProvider } from '@/utils/providers/kvLocalProvider'

const SHARE_APP_ID = 'classworks-share'

const CACHE_PREFIX = 'classworks-share-cache-'

const REFRESH_INTERVAL = 60 * 1000

function todayString() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function unwrap(data) {
  if (data && typeof data === 'object' && !Array.isArray(data) && 'value' in data) {
    return data.value
  }
  return data
}

export default {
  name: 'ShareBoardPage',
  data() {
    return {
      loading: false,
      errorText: '',
      boardData: null,
      dateString: todayString(),
      refreshTimer: null,
    }
  },
  computed: {
    namespace() {
      const raw = this.$route?.params?.namespace
      return Array.isArray(raw) ? raw[0] : raw || ''
    },
    dateText() {
      return this.dateString
    },
    subjectList() {
      const homework = this.boardData?.homework || {}
      return Object.keys(homework)
        .map((subject) => {
          const raw = homework[subject]
          const content = typeof raw === 'string' ? raw : raw?.content || ''
          const lines = String(content)
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
          return { subject, lines }
        })
        .filter((item) => item.lines.length > 0)
    },
  },
  async mounted() {
    if (!this.namespace) {
      this.errorText = '分享链接缺少命名空间'
      return
    }
    this.restoreCache()
    await this.fetchData()
    // 只读跟随：定时重新拉取 KV 数据，保持与分享者一致
    this.refreshTimer = setInterval(() => {
      this.fetchData()
    }, REFRESH_INTERVAL)
  },
  beforeUnmount() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
      this.refreshTimer = null
    }
  },
  methods: {
    async saveToLocal() {
      if (!this.boardData) return
      try {
        // 直接写本机 IndexedDB，绝不经过线上 provider，避免把数据写回 KV
        await kvLocalProvider.saveData(`classworks-data-${this.dateString}`, this.boardData)
        setSetting('server.provider', 'kv-local')
        setSetting('server.kvToken', '')
        window.location.href = '/'
      } catch (error) {
        this.errorText = `保存到本机失败：${error.message || error}`
      }
    },
    cacheKey() {
      return `${CACHE_PREFIX}${this.namespace}-${this.dateString}`
    },
    restoreCache() {
      try {
        const raw = localStorage.getItem(this.cacheKey())
        if (!raw) return
        const cached = JSON.parse(raw)
        if (cached && cached.data) {
          this.boardData = cached.data
        }
      } catch {
        /* ignore corrupted cache */
      }
    },
    saveCache(data) {
      try {
        localStorage.setItem(this.cacheKey(), JSON.stringify({ ts: Date.now(), data }))
      } catch {
        /* ignore quota errors */
      }
    },
    serverUrl() {
      return (getSetting('server.domain') || DEFAULT_KV_SERVER).replace(/\/+$/, '')
    },
    async requestToken() {
      const res = await fetch(`${this.serverUrl()}/apps/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ namespace: this.namespace, appId: SHARE_APP_ID }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success === false || !data.token) {
        throw new Error(data.message || '无法获取该命名空间的访问权限')
      }
      return data.token
    },
    async fetchData(manual = false) {
      if (this.loading) return
      this.loading = true
      if (manual) this.errorText = ''
      try {
        const token = await this.requestToken()
        const res = await fetch(
          `${this.serverUrl()}/kv/classworks-data-${this.dateString}`,
          { headers: { Accept: 'application/json', 'x-app-token': token } },
        )
        const payload = await res.json().catch(() => ({}))
        if (res.status === 404) {
          this.boardData = { homework: {}, attendance: { absent: [], late: [], exclude: [] } }
          this.saveCache(this.boardData)
          return
        }
        if (!res.ok || payload.success === false) {
          throw new Error(payload.message || '读取分享数据失败')
        }
        const value = unwrap(payload)
        this.boardData = {
          homework: value?.homework || {},
          attendance: value?.attendance || { absent: [], late: [], exclude: [] },
        }
        this.saveCache(this.boardData)
      } catch (error) {
        this.errorText = error.message || '读取分享数据失败'
        if (!this.boardData) {
          this.boardData = { homework: {}, attendance: { absent: [], late: [], exclude: [] } }
        }
      } finally {
        this.loading = false
      }
    },
  },
}
</script>

<style scoped>
.share-page {
  min-height: 100vh;
  padding: 24px 16px 40px;
}

.share-shell {
  max-width: 1200px;
  margin: 0 auto;
}

.share-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.share-title {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 0.5px;
}

.share-sub {
  margin-top: 4px;
  font-size: 13px;
  opacity: 0.72;
}

.share-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.share-loading,
.share-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 80px 0;
  opacity: 0.85;
}

.share-grid {
  margin-top: 20px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
  align-items: start;
}

.share-card-title {
  font-size: 1.05rem;
  font-weight: 700;
}

.share-line {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  line-height: 1.6;
}

.share-index {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.4em;
  height: 1.4em;
  border-radius: 50%;
  background: rgba(var(--v-theme-primary), 0.16);
  color: rgb(var(--v-theme-primary));
  font-size: 0.72em;
  font-weight: 700;
  margin-top: 0.18em;
}

.share-text {
  word-break: break-word;
}

.share-footer {
  margin-top: 32px;
  text-align: center;
  font-size: 12px;
  opacity: 0.55;
}
</style>
