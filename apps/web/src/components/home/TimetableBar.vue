<template>
  <v-card
    v-if="hasLessonToday"
    :class="['ci-bar', 'mb-4', `ci-${themeStyle}`, { 'ci-clickable': !isMobile }]"
    border
    rounded="pill"
    @click="$emit('change-lessons')"
  >
    <div class="ci-inner">
      <!-- 天气（定位不可用时保留占位，保证三栏布局） -->
      <div
        v-if="showWeather"
        class="ci-weather"
        :class="{ 'ci-weather-empty': !weatherLoaded }"
      >
        <v-icon :icon="weatherLoaded ? weatherIcon : 'mdi-weather-cloudy'" size="26" />
        <span class="ci-temp">{{ weatherLoaded ? weatherTemp : '--°' }}</span>
      </div>

      <!-- 时钟（与时间卡片同源，NTP 同步） -->
      <!-- 今日全部课程：已完成缩略，当前节完整显示 -->
      <div ref="lessonRow" class="ci-lessons">
        <div
          v-for="slot in visibleSlots"
          :key="slot.index"
          :class="[
            'ci-lesson',
            {
              'ci-lesson--current': current && slot.index === current.index,
              'ci-lesson--done': isDone(slot),
              'ci-lesson--next': nextSlot && slot.index === nextSlot.index,
            },
          ]"
        >
          <template v-if="current && slot.index === current.index">
            <span class="ci-lesson-name">{{ slot.lesson }}</span>
            <span class="ci-lesson-time">{{ shortTime(slot.start) }}-{{ shortTime(slot.end) }}</span>
            <span class="ci-lesson-countdown">-{{ remainingText }}</span>
          </template>
          <template v-else>
            <span class="ci-lesson-abbr">{{ abbreviate(slot.lesson) }}</span>
          </template>
        </div>
      </div>

      <!-- 时间（最右） -->
      <div class="ci-clock-block">
        <div class="ci-clock">{{ clock }}</div>
        <div class="ci-date">{{ dateText }}</div>
      </div>
    </div>

    <!-- 当前课程进度 -->
    <div v-if="current" class="ci-progress">
      <div
        class="ci-progress-fill"
        :style="{ transform: `scaleX(${Math.max(0, Math.min(1, progress / 100))})` }"
      />
    </div>
  </v-card>
</template>

<script>
import { getSetting } from '@/utils/settings'
import { loadTimetable, getDaySlots, abbreviateLesson } from '@/utils/timetable'
import { ensureTimeSync, getSyncedNow } from '@/utils/timeSync'

const WEATHER_CACHE_KEY = 'classworks-weather-cache-v1'

const WEATHER_CODES = {
  0: ['晴天', 'mdi-weather-sunny'],
  1: ['大部晴朗', 'mdi-weather-partly-cloudy'],
  2: ['多云', 'mdi-weather-partly-cloudy'],
  3: ['阴天', 'mdi-weather-cloudy'],
  45: ['雾', 'mdi-weather-fog'],
  48: ['雾凇', 'mdi-weather-fog'],
  51: ['小毛毛雨', 'mdi-weather-rainy'],
  53: ['毛毛雨', 'mdi-weather-rainy'],
  55: ['大毛毛雨', 'mdi-weather-pouring'],
  61: ['小雨', 'mdi-weather-rainy'],
  63: ['中雨', 'mdi-weather-rainy'],
  65: ['大雨', 'mdi-weather-pouring'],
  71: ['小雪', 'mdi-weather-snowy'],
  73: ['中雪', 'mdi-weather-snowy'],
  75: ['大雪', 'mdi-weather-snowy-heavy'],
  80: ['阵雨', 'mdi-weather-rainy'],
  81: ['强阵雨', 'mdi-weather-pouring'],
  82: ['暴雨', 'mdi-weather-pouring'],
  95: ['雷阵雨', 'mdi-weather-lightning-rainy'],
  96: ['雷阵雨伴冰雹', 'mdi-weather-hail'],
  99: ['强雷暴冰雹', 'mdi-weather-hail'],
}

const HIDDEN_LESSONS = /^(无|无课程.*|无课|—|-|－)$/

export default {
  name: 'TimetableBar',
  props: {
    themeStyle: {
      type: String,
      default: 'classic',
    },
    isMobile: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['change-lessons'],
  data() {
    return {
      now: getSyncedNow(),
      timetable: loadTimetable(),
      showWeather: getSetting('timetable.showWeather') !== false,
      weatherLoaded: false,
      weatherTemp: '--°C',
      weatherText: '天气',
      weatherIcon: 'mdi-weather-cloudy',
      timer: null,
      weatherTimer: null,
      tick: 0,
    }
  },
  computed: {
    slots() {
      return getDaySlots(this.timetable, this.now)
    },
    visibleSlots() {
      return this.slots.filter((slot) => slot.lesson && !HIDDEN_LESSONS.test(String(slot.lesson).trim()))
    },
    hasLessonToday() {
      return this.visibleSlots.length > 0
    },
    currentIndex() {
      const now = this.now.getHours() * 60 + this.now.getMinutes() + this.now.getSeconds() / 60
      return this.visibleSlots.findIndex((slot) => {
        const [sh, sm] = String(slot.start).split(':').map(Number)
        const [eh, em] = String(slot.end).split(':').map(Number)
        if (!Number.isFinite(sh) || !Number.isFinite(eh)) return false
        return now >= sh * 60 + sm && now < eh * 60 + em
      })
    },
    current() {
      if (this.currentIndex < 0) return null
      return this.visibleSlots[this.currentIndex]
    },
    nextIndex() {
      if (this.currentIndex >= 0) return -1
      const now = this.now.getHours() * 60 + this.now.getMinutes()
      return this.visibleSlots.findIndex((slot) => {
        const [sh, sm] = String(slot.start).split(':').map(Number)
        return Number.isFinite(sh) && sh * 60 + sm > now
      })
    },
    nextSlot() {
      return this.nextIndex >= 0 ? this.visibleSlots[this.nextIndex] : null
    },
    // ClassIsland 风格：距离本节下课的时间
    remainingText() {
      if (!this.current) return '--:--'
      const [eh, em] = String(this.current.end || '').split(':').map(Number)
      if (!Number.isFinite(eh)) return '--:--'
      const end = eh * 60 + em
      const now = this.now.getHours() * 60 + this.now.getMinutes() + this.now.getSeconds() / 60
      const diff = Math.max(0, Math.round(end - now))
      return `${Math.floor(diff / 60)}:${String(diff % 60).padStart(2, '0')}`
    },
    progress() {      if (!this.current) return 0
      const [sh, sm] = String(this.current.start).split(':').map(Number)
      const [eh, em] = String(this.current.end).split(':').map(Number)
      const start = sh * 60 + sm
      const end = eh * 60 + em
      const now = this.now.getHours() * 60 + this.now.getMinutes() + this.now.getSeconds() / 60
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
      return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100))
    },
    clock() {
      const pad = (n) => String(n).padStart(2, '0')
      return `${pad(this.now.getHours())}:${pad(this.now.getMinutes())}:${pad(this.now.getSeconds())}`
    },
    dateText() {
      const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
      const pad = (n) => String(n).padStart(2, '0')
      return `${weekdays[this.now.getDay()]} ${pad(this.now.getMonth() + 1)}/${pad(this.now.getDate())}`
    },
  },
  watch: {
    themeStyle() {
      this.showWeather = getSetting('timetable.showWeather') !== false
    },
  },
  mounted() {
    // 与时间卡片使用同一套网络时间，避免两处时间不一致
    ensureTimeSync()
    this.timer = setInterval(() => {
      this.now = getSyncedNow()
      this.tick++
      // 每 30 秒重新读取一次本机课表，支持换课后自动刷新
      if (this.tick % 30 === 0) this.timetable = loadTimetable()
    }, 1000)
    this.loadWeather()
    this.weatherTimer = setInterval(() => this.loadWeather(), 15 * 60 * 1000)
  },
  beforeUnmount() {
    if (this.timer) clearInterval(this.timer)
    if (this.weatherTimer) clearInterval(this.weatherTimer)
  },
  methods: {
    abbreviate(name) {
      return abbreviateLesson(name)
    },
    isDone(slot) {
      const [eh, em] = String(slot.end || '').split(':').map(Number)
      if (!Number.isFinite(eh)) return false
      const now = this.now.getHours() * 60 + this.now.getMinutes()
      return eh * 60 + em <= now
    },
    shortTime(time) {
      return String(time || '').slice(0, 5)
    },
    readWeatherCache() {
      try {
        const raw = localStorage.getItem(WEATHER_CACHE_KEY)
        return raw ? JSON.parse(raw) : null
      } catch {
        return null
      }
    },
    writeWeatherCache(data) {
      try {
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(data))
      } catch {
        /* ignore */
      }
    },
    applyWeather(cache) {
      if (!cache) return
      this.weatherLoaded = true
      this.weatherTemp = `${Math.round(cache.temp)}°C`
      const info = WEATHER_CODES[cache.code] || ['天气', 'mdi-weather-cloudy']
      this.weatherText = info[0]
      this.weatherIcon = info[1]
    },
    async loadWeather() {
      const cached = this.readWeatherCache()
      if (cached) this.applyWeather(cached)

      const coords = await this.getPosition()
      if (!coords) return
      try {
        const url =
          'https://api.open-meteo.com/v1/forecast?latitude=' +
          coords.latitude +
          '&longitude=' +
          coords.longitude +
          '&current=temperature_2m,weather_code&timezone=auto'
        const response = await fetch(url)
        if (!response.ok) return
        const data = await response.json()
        const current = data?.current
        if (!current) return
        const cache = { temp: current.temperature_2m, code: current.weather_code, time: Date.now() }
        this.applyWeather(cache)
        this.writeWeatherCache(cache)
      } catch {
        /* 离线时保留缓存 */
      }
    },
    getPosition() {
      return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve(null)
        navigator.geolocation.getCurrentPosition(
          (position) => resolve(position.coords),
          () => resolve(null),
          { timeout: 8000, maximumAge: 30 * 60 * 1000 },
        )
      })
    },
  },
}
</script>

<style scoped>
/* ClassIsland 风格：深色圆角岛 + 科目缩略 + 当前课程高亮 */
.ci-bar {
  position: relative;
  overflow: hidden;
  border-radius: 18px !important;
  background: linear-gradient(180deg, #121a2a 0%, #0b1220 100%) !important;
  border: 1px solid rgba(255, 255, 255, 0.1) !important;
  box-shadow:
    0 10px 26px rgba(0, 0, 0, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
  color: #f4f7ff;
  padding-bottom: 2px;
}

.ci-inner {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 22px;
  min-height: 62px;
  overflow: hidden;
}

.ci-weather {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  color: #eaf1ff;
}

.ci-temp {
  font-size: 1.05rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ci-weather-empty {
  opacity: 0.55;
}

.ci-clock-block {
  flex: none;
  margin-inline-start: 10px;
  text-align: right;
  line-height: 1.1;
}

.ci-clock {
  font-size: 1.45rem;
  font-weight: 800;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}

.ci-date {
  font-size: 0.95rem;
  font-weight: 600;
  color: rgba(228, 237, 255, 0.82);
  white-space: nowrap;
}

.ci-lessons {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.ci-lessons::-webkit-scrollbar {
  display: none;
}

.ci-lesson {
  flex: none;
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 4px 9px;
  border-radius: 999px;
  color: rgba(234, 241, 255, 0.82);
  white-space: nowrap;
}

.ci-lesson-abbr {
  font-size: 1.12rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.ci-lesson--done {
  opacity: 0.5;
}

.ci-lesson--next {
  color: #ffffff;
}

.ci-lesson--current {
  background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
  color: #0b1524;
  box-shadow:
    0 2px 8px rgba(147, 197, 253, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.75);
}

.ci-lesson--current .ci-lesson-name {
  font-size: 1.16rem;
  font-weight: 800;
}

.ci-lesson--current .ci-lesson-time {
  font-size: 0.86rem;
  font-weight: 700;
  color: rgba(11, 21, 36, 0.72);
  font-variant-numeric: tabular-nums;
}

.ci-lesson--current .ci-lesson-countdown {
  font-size: 0.9rem;
  font-weight: 800;
  color: rgba(11, 21, 36, 0.86);
  font-variant-numeric: tabular-nums;
}

/* 非当前课程之间用细分隔线，贴近 ClassIsland 默认样式 */
.ci-lesson + .ci-lesson:not(.ci-lesson--current) {
  border-left: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 0;
  padding-left: 12px;
}

.ci-progress {
  height: 3px;
  margin: 0 22px 5px;
  border-radius: 999px;
  background: rgba(147, 197, 253, 0.18);
  overflow: hidden;
}

.ci-progress-fill {
  height: 100%;
  width: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #93c5fd, #60a5fa);
  transform-origin: left center;
  transition: transform 1s linear;
  will-change: transform;
}

.ci-clickable {
  cursor: pointer;
}

/* Liquid 主题：更通透的玻璃胶囊 */
.ci-liquid {
  background: rgba(12, 18, 32, 0.5) !important;
  backdrop-filter: blur(22px) saturate(180%);
  -webkit-backdrop-filter: blur(22px) saturate(180%);
  border-color: rgba(255, 255, 255, 0.2) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.28),
    inset 0 -1px 0 rgba(255, 255, 255, 0.05),
    0 12px 34px rgba(0, 0, 0, 0.35);
}

.ci-liquid::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.12), transparent 42%);
}

/* Fluent 主题 */
.ci-fluent {
  background: rgba(32, 32, 32, 0.88) !important;
  border-radius: 8px !important;
  border-color: rgba(255, 255, 255, 0.08) !important;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18) !important;
}

.ci-fluent .ci-lesson--current {
  background: #0067c0;
  color: #fff;
}

.ci-fluent .ci-lesson--current .ci-lesson-time {
  color: rgba(255, 255, 255, 0.8);
}

.ci-fluent .ci-progress-fill {
  background: linear-gradient(90deg, #0067c0, #4cc2ff);
}

@media (max-width: 600px) {
  .ci-inner {
    gap: 8px;
    padding: 8px 12px;
    min-height: 52px;
  }

  .ci-weather,
  .ci-date {
    display: none;
  }

  .ci-clock {
    font-size: 1.15rem;
  }

  .ci-lesson-abbr {
    font-size: 1rem;
  }

  .ci-lesson--current .ci-lesson-name {
    font-size: 1rem;
  }

  .ci-lesson--current .ci-lesson-time {
    font-size: 0.76rem;
  }
}
</style>
