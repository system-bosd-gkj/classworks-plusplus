<template>
  <v-slide-y-transition>
    <div v-if="visible" class="system-notice" :class="`system-notice--${level}`">
      <v-icon class="system-notice__icon" :icon="icon" size="22" />
      <div class="system-notice__body">
        <div class="system-notice__title">{{ title }}</div>
        <div v-if="content" class="system-notice__content">{{ content }}</div>
      </div>
      <v-btn icon="mdi-close" size="small" variant="text" @click="dismiss" />
    </div>
  </v-slide-y-transition>
</template>

<script>
import dataProvider from '@/utils/dataProvider'

const KV_KEY = 'classworks-system-message'
const SEEN_KEY = 'classworks-system-notice-seen'
const AUTO_HIDE_MS = 10000
const POLL_MS = 5 * 60 * 1000

export default {
  name: 'SystemNoticeBanner',
  data() {
    return {
      visible: false,
      title: '',
      content: '',
      level: 'info',
      noticeId: '',
      hideTimer: null,
      pollTimer: null,
    }
  },
  computed: {
    icon() {
      if (this.level === 'warning') return 'mdi-alert'
      if (this.level === 'error') return 'mdi-alert-circle'
      if (this.level === 'success') return 'mdi-check-circle'
      return 'mdi-bullhorn'
    },
  },
  mounted() {
    this.check()
    this.pollTimer = setInterval(this.check, POLL_MS)
    document.addEventListener('visibilitychange', this.onVisibility)
  },
  beforeUnmount() {
    if (this.pollTimer) clearInterval(this.pollTimer)
    if (this.hideTimer) clearTimeout(this.hideTimer)
    document.removeEventListener('visibilitychange', this.onVisibility)
  },
  methods: {
    onVisibility() {
      if (document.visibilityState === 'visible') this.check()
    },
    normalize(raw) {
      if (!raw) return null
      const data = raw.data && typeof raw.data === 'object' ? raw.data : raw
      const text = data.content || data.message || data.text
      if (!text) return null
      return {
        id: String(data.id || data.noticeId || data.timestamp || text),
        title: data.title || '系统消息',
        content: data.title ? text : '',
        level: ['info', 'success', 'warning', 'error'].includes(data.level) ? data.level : 'info',
        expiresAt: Number(data.expiresAt || 0),
      }
    },
    async check() {
      try {
        const raw = await dataProvider.loadData(KV_KEY)
        const notice = this.normalize(raw)
        if (!notice) return
        if (notice.expiresAt && Date.now() > notice.expiresAt) return
        if (localStorage.getItem(SEEN_KEY) === notice.id) return
        this.show(notice)
      } catch (error) {
        // 未初始化 / 离线时静默跳过，不影响主界面
      }
    },
    show(notice) {
      this.title = notice.title
      this.content = notice.content
      this.level = notice.level
      this.noticeId = notice.id
      this.visible = true
      try {
        localStorage.setItem(SEEN_KEY, notice.id)
      } catch (error) {
        /* ignore */
      }
      if (this.hideTimer) clearTimeout(this.hideTimer)
      // 顶部弹出 10 秒后自动收起
      this.hideTimer = setTimeout(this.dismiss, AUTO_HIDE_MS)
    },
    dismiss() {
      this.visible = false
      if (this.hideTimer) {
        clearTimeout(this.hideTimer)
        this.hideTimer = null
      }
    },
  },
}
</script>

<style scoped>
.system-notice {
  position: fixed;
  top: 14px;
  left: 50%;
  z-index: 3000;
  transform: translateX(-50%);
  width: min(680px, calc(100vw - 32px));
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  color: #fff;
  background: rgba(18, 24, 38, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
}

.system-notice--info {
  border-left: 4px solid #4cc2ff;
}

.system-notice--success {
  border-left: 4px solid #4ade80;
}

.system-notice--warning {
  border-left: 4px solid #fbbf24;
}

.system-notice--error {
  border-left: 4px solid #f87171;
}

.system-notice__icon {
  margin-top: 2px;
}

.system-notice__body {
  flex: 1;
  min-width: 0;
}

.system-notice__title {
  font-size: 0.95rem;
  font-weight: 700;
}

.system-notice__content {
  margin-top: 2px;
  font-size: 0.9rem;
  line-height: 1.5;
  color: rgba(240, 246, 255, 0.88);
  word-break: break-word;
}
</style>
