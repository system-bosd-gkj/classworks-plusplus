<template>
  <div v-if="view === 'picker'" class="floating-picker">
    <random-picker
      v-if="studentList.length || pickerModeIsNumber"
      ref="picker"
      :attendance="attendance"
      :student-list="studentList"
    />
  </div>
  <div v-else class="floating-view" :style="viewStyle">
    <template v-if="view === 'sidebar'">
      <div class="sidebar-wrap">
        <div class="sidebar-track" :class="{ 'sidebar-track--scroll': autoScroll && items.length > 1 }">
          <div v-for="(item, index) in loopItems" :key="`${item.subject}-${index}`" class="sidebar-item">
            <div class="sidebar-title">{{ item.subject }}</div>
            <div class="sidebar-content">{{ item.content || '今日无作业' }}</div>
          </div>
        </div>
      </div>
    </template>
    <template v-else>
      <div class="cards-wrap">
        <div v-for="item in visibleCards" :key="item.subject" class="card-window">
          <div class="card-title">{{ item.subject }}</div>
          <div class="card-content">{{ item.content || '今日无作业' }}</div>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import { getSetting } from '@/utils/settings'
import dataProvider from '@/utils/dataProvider'
import RandomPicker from '@/components/RandomPicker.vue'

function todayString() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

function readViewConfig(key, fallback) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null')
    return raw && typeof raw === 'object' ? { ...fallback, ...raw } : { ...fallback }
  } catch {
    return { ...fallback }
  }
}

function hexToRgba(hex, alpha) {
  const value = String(hex || '#1f2937').replace('#', '')
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value.padEnd(6, '0')
  const r = parseInt(full.slice(0, 2), 16) || 31
  const g = parseInt(full.slice(2, 4), 16) || 41
  const b = parseInt(full.slice(4, 6), 16) || 55
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export default {
  name: 'FloatingViewPage',
  components: { RandomPicker },
  data() {
    return {
      view: 'sidebar',
      subject: '',
      items: [],
      studentList: [],
      attendance: { absent: [], late: [], exclude: [] },
      config: { background: '#1f2937', opacity: 0.82, autoScroll: true },
    }
  },
  computed: {
    pickerModeIsNumber() {
      return getSetting('randomPicker.mode') === 'number'
    },
    visibleCards() {
      if (!this.subject) return this.items
      const matched = this.items.find((item) => item.subject === this.subject)
      return [matched || { subject: this.subject, content: '今日无作业' }]
    },
    loopItems() {
      if (!this.items.length) return [{ subject: '作业', content: '今日无作业' }]
      if (!this.config.autoScroll) return this.items
      return [...this.items, ...this.items]
    },
    viewStyle() {
      return {
        '--floating-bg': hexToRgba(this.config.background, Number(this.config.opacity) || 0.82),
      }
    },
    autoScroll() {
      return this.config.autoScroll !== false
    },
  },
  async mounted() {
    const query = this.$route?.query || {}
    this.view = query.view === 'cards' ? 'cards' : query.view === 'picker' ? 'picker' : 'sidebar'
    this.subject = String(query.subject || '')
    if (this.view === 'picker') {
      document.documentElement.style.background = 'transparent'
      document.body.style.background = 'transparent'
      this.$nextTick(() => this.$refs.picker?.open?.())
    }
    const key = this.view === 'cards' ? 'cwd.view.cards' : this.view === 'sidebar' ? 'cwd.view.sidebar' : ''
    if (key) {
      this.config = readViewConfig(key, {
        background: '#1f2937',
        opacity: 0.82,
        autoScroll: true,
      })
    }
    await this.loadData()
  },
  methods: {
    async loadData() {
      const date = todayString()
      try {
        const [boardRes, subjectRes, studentRes] = await Promise.all([
          dataProvider.loadData(`classworks-data-${date}`).catch(() => null),
          dataProvider.loadData('classworks-config-subject').catch(() => null),
          dataProvider.loadData('classworks-list-main').catch(() => null),
        ])
        let board = boardRes
        if (boardRes && boardRes.data) board = boardRes.data
        const homework = board?.homework && typeof board.homework === 'object' ? board.homework : {}
        const attendance = board?.attendance
        if (attendance && typeof attendance === 'object') {
          this.attendance = {
            absent: attendance.absent || [],
            late: attendance.late || [],
            exclude: attendance.exclude || [],
          }
        }
        let subjects = []
        if (Array.isArray(subjectRes)) subjects = subjectRes
        else if (Array.isArray(subjectRes?.data)) subjects = subjectRes.data
        if (!subjects.length) subjects = Object.keys(homework)
        this.items = subjects
          .map((subject) => ({
            subject: typeof subject === 'string' ? subject : subject?.name,
            content: String(homework[subject]?.content || homework[subject] || '').trim(),
          }))
          .filter((item) => item.subject)
        if (!this.items.length) {
          this.items = Object.keys(homework).map((subject) => ({
            subject,
            content: String(homework[subject]?.content || '').trim(),
          }))
        }
        let students = []
        if (Array.isArray(studentRes)) students = studentRes
        else if (Array.isArray(studentRes?.data)) students = studentRes.data
        this.studentList = students
          .map((student) => (typeof student === 'string' ? student : student?.name))
          .filter(Boolean)
      } catch (error) {
        console.warn('[floating] load data failed', error)
      }
    },
  },
}
</script>

<style>
html,
body,
#app {
  background: transparent !important;
  overflow: hidden !important;
}
</style>

<style scoped>
.floating-picker {
  min-height: 100vh;
  background: transparent;
}

.floating-view {
  min-height: 100vh;
  box-sizing: border-box;
  color: #fff;
  font-family: 'Noto Sans SC', 'Microsoft YaHei', system-ui, sans-serif;
}

.cards-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
}

.card-window,
.sidebar-wrap {
  background: var(--floating-bg);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 16px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  -webkit-app-region: drag;
}

.card-window {
  padding: 14px 16px;
  min-height: 150px;
}

.card-title,
.sidebar-title {
  font-size: 1.05rem;
  font-weight: 700;
  margin-bottom: 8px;
  opacity: 0.95;
}

.card-content,
.sidebar-content {
  font-size: 0.98rem;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.cards-wrap:has(.card-window:only-child) .card-window {
  min-height: calc(100vh - 20px);
}

.sidebar-wrap {
  height: calc(100vh - 20px);
  margin: 10px;
  padding: 12px 14px;
  overflow: hidden;
}

.sidebar-track {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sidebar-track--scroll {
  animation: sidebar-scroll 28s linear infinite;
}

.sidebar-wrap:hover .sidebar-track--scroll {
  animation-play-state: paused;
}

.sidebar-item {
  padding-bottom: 10px;
  border-bottom: 1px dashed rgba(255, 255, 255, 0.16);
}

@keyframes sidebar-scroll {
  from {
    transform: translateY(0);
  }
  to {
    transform: translateY(-50%);
  }
}
</style>
