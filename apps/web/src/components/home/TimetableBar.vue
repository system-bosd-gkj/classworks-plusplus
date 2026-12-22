<template>
  <v-card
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
        :class="{ 'ci-weather-empty': !weatherLoaded, 'ci-weather-clickable': true }"
        title="点击查看天气详情"
        @click.stop="showWeatherDialog = true"
      >
        <v-icon :icon="weatherLoaded ? weatherIcon : 'mdi-weather-cloudy'" size="26" />
        <span class="ci-temp">{{ weatherLoaded ? weatherTemp : '--°' }}</span>
      </div>

      <!-- 倒计时：精确到天，大字号，紧跟天气右侧 -->
      <div
        v-if="countdownDaysText"
        class="ci-countdown-badge"
        title="点击查看全部倒计时"
        @click.stop="showCountdownDialog = true"
      >
        <span class="ci-countdown-days">{{ countdownDaysText }}</span>
        <span class="ci-countdown-name">{{ countdownName }}</span>
      </div>

      <!-- 时钟（与时间卡片同源，NTP 同步） -->
      <!-- 今日全部课程：已完成缩略，当前节完整显示 -->
      <div ref="lessonRow" class="ci-lessons">
        <span v-if="!showLessonChips" class="ci-lesson-empty">{{ emptyLessonHint }}</span>
        <div
          v-for="slot in showLessonChips ? visibleSlots : []"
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
    <div v-if="current && showProgress" class="ci-progress">
      <div
        class="ci-progress-fill"
        :style="{ transform: `scaleX(${Math.max(0, Math.min(1, progress / 100))})` }"
      />
    </div>
  </v-card>

  <v-dialog v-model="showWeatherDialog" max-width="380">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-weather-partly-cloudy </v-icon>
        天气详情
      </v-card-title>
      <v-card-text>
        <div class="d-flex align-center justify-space-between mb-3">
          <div class="d-flex align-center">
            <v-icon class="mr-2" :icon="weatherIcon" size="34" />
            <span class="text-h4">{{ weatherTemp }}</span>
          </div>
          <div class="text-right">
            <div class="text-subtitle-1">{{ weatherText }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ weatherUpdatedText }}
            </div>
          </div>
        </div>
        <div class="text-caption text-medium-emphasis mb-3">
          位置信息仅在首次使用时获取一次，之后刷新天气会复用已保存的位置；如需更换位置请点击“重新定位”。
        </div>
        <v-row dense>
          <v-col cols="6" sm="3">
            <div class="text-caption text-medium-emphasis">体感温度</div>
            <div class="text-body-2 font-weight-bold">{{ weatherApparent }}</div>
          </v-col>
          <v-col cols="6" sm="3">
            <div class="text-caption text-medium-emphasis">相对湿度</div>
            <div class="text-body-2 font-weight-bold">{{ weatherHumidity }}</div>
          </v-col>
          <v-col cols="6" sm="3">
            <div class="text-caption text-medium-emphasis">风速</div>
            <div class="text-body-2 font-weight-bold">{{ weatherWind }}</div>
          </v-col>
          <v-col cols="6" sm="3">
            <div class="text-caption text-medium-emphasis">降雨概率</div>
            <div class="text-body-2 font-weight-bold">{{ weatherRainProbability }}</div>
          </v-col>
        </v-row>
        <v-alert
          v-if="weatherRainInfo"
          class="mt-3"
          density="compact"
          :icon="weatherRainIcon"
          :type="weatherRainType"
          variant="tonal"
        >
          {{ weatherRainInfo }}
        </v-alert>
      </v-card-text>
      <v-card-actions>
        <v-btn prepend-icon="mdi-crosshairs-gps" variant="text" @click="relocateWeather">
          重新定位
        </v-btn>
        <v-spacer />
        <v-btn color="primary" prepend-icon="mdi-refresh" variant="text" @click="refreshWeather">
          刷新天气
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="showCountdownDialog" max-width="420">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-timer-sand </v-icon>
        倒计时
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="showCountdownDialog = false" />
      </v-card-title>
      <v-card-text>
        <v-alert v-if="!countdownList.length" density="compact" type="info" variant="tonal">
          还没有设置倒计时，可在「设置 → 课程表」中添加期末、高考等重要日期。
        </v-alert>
        <div
          v-for="item in countdownList"
          :key="`${item.name}-${item.date}`"
          class="countdown-row"
        >
          <div>
            <div class="text-subtitle-1 font-weight-bold">{{ item.name }}</div>
            <div class="text-caption text-medium-emphasis">{{ item.date }}</div>
          </div>
          <div class="text-right">
            <div class="text-h6 font-weight-bold">
              {{ item.expired ? '已结束' : `${item.days} 天` }}
            </div>
            <div v-if="!item.expired" class="text-caption text-medium-emphasis">
              {{ item.hms }}
            </div>
          </div>
        </div>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<script>
import { getSetting } from '@/utils/settings'
import { loadTimetable, getDaySlots, abbreviateLesson } from '@/utils/timetable'
import { ensureTimeSync, getSyncedNow } from '@/utils/timeSync'

const WEATHER_CACHE_KEY = 'classworks-weather-cache-v1'
const WEATHER_COORDS_KEY = 'classworks-weather-coords-v1'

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
      weatherUpdatedAt: 0,
      weatherApparent: '--',
      weatherHumidity: '--',
      weatherWind: '--',
      weatherRainProbability: '--',
      weatherRainInfo: '',
      showWeatherDialog: false,
      showCountdownDialog: false,
      countdownEnabled: getSetting('timetable.countdownEnabled') !== false,
      countdownRaw: getSetting('timetable.countdowns') || '',
      showProgress: getSetting('timetable.showProgress') !== false,
      timer: null,
      weatherTimer: null,
      tick: 0,
    }
  },
  computed: {
    slots() {
      return getDaySlots(this.timetable, this.now)
    },
    configuredSlots() {
      return this.slots.filter(
        (slot) => slot.lesson && !HIDDEN_LESSONS.test(String(slot.lesson).trim()),
      )
    },
    // 已结束的课程不再显示
    visibleSlots() {
      const nowMinutes =
        this.now.getHours() * 60 + this.now.getMinutes() + this.now.getSeconds() / 60
      return this.configuredSlots.filter((slot) => {
        const [eh, em] = String(slot.end).split(':').map(Number)
        if (!Number.isFinite(eh) || !Number.isFinite(em)) return true
        return nowMinutes < eh * 60 + em
      })
    },
    hasLessonToday() {
      return this.configuredSlots.length > 0
    },
    // 当前没有正在上 / 待上的课时，课程区改为文字占位
    showLessonChips() {
      return this.visibleSlots.length > 0 && (!!this.current || !!this.nextSlot)
    },
    emptyLessonHint() {
      return this.configuredSlots.length ? '今天课程已结束' : '今天没有配置课程'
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
    weatherUpdatedText() {
      if (!this.weatherUpdatedAt) return '尚未更新'
      try {
        return `更新于 ${new Date(this.weatherUpdatedAt).toLocaleTimeString('zh-CN')}`
      } catch {
        return ''
      }
    },
    // ClassIsland 风格倒计时：期末、高考等重要日期，精确到秒
    countdownList() {
      let items = []
      try {
        const parsed = JSON.parse(this.countdownRaw || '[]')
        if (Array.isArray(parsed)) items = parsed
      } catch {
        items = []
      }
      const now = this.now.getTime()
      const pad = (n) => String(n).padStart(2, '0')
      return items
        .filter((item) => item && item.name && item.date)
        .map((item) => {
          const target = new Date(`${item.date}T00:00:00`).getTime()
          const diff = target - now
          const expired = !Number.isFinite(diff) || diff <= 0
          const totalSeconds = expired ? 0 : Math.floor(diff / 1000)
          const days = Math.floor(totalSeconds / 86400)
          const hours = Math.floor((totalSeconds % 86400) / 3600)
          const minutes = Math.floor((totalSeconds % 3600) / 60)
          const seconds = totalSeconds % 60
          return {
            name: item.name,
            date: item.date,
            expired,
            days,
            hms: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
            sortKey: expired ? Number.MAX_SAFE_INTEGER : diff,
          }
        })
        .sort((a, b) => a.sortKey - b.sortKey)
    },
    countdownText() {
      if (!this.countdownEnabled) return ''
      const item = this.countdownList.find((entry) => !entry.expired)
      if (!item) return ''
      return `距${item.name} ${item.days}天 ${item.hms}`
    },
    countdownDaysText() {
      if (!this.countdownEnabled) return ''
      const item = this.countdownList.find((entry) => !entry.expired)
      if (!item) return ''
      return `${item.days}`
    },
    countdownName() {
      const item = this.countdownList.find((entry) => !entry.expired)
      return item ? `天后${item.name}` : ''
    },
    weatherRainType() {
      if (this.weatherRainInfo.includes('持续')) return 'info'
      if (this.weatherRainInfo.includes('带伞')) return 'warning'
      return 'success'
    },
    weatherRainIcon() {
      if (this.weatherRainInfo.includes('持续')) return 'mdi-weather-pouring'
      if (this.weatherRainInfo.includes('带伞')) return 'mdi-umbrella'
      return 'mdi-weather-sunny'
    },
  },
  watch: {
    themeStyle() {
      this.showWeather = getSetting('timetable.showWeather') !== false
      this.countdownEnabled = getSetting('timetable.countdownEnabled') !== false
      this.countdownRaw = getSetting('timetable.countdowns') || ''
      this.showProgress = getSetting('timetable.showProgress') !== false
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
    // 天气刷新：5 分钟一次，并在页面重新可见时立即刷新
    this.weatherTimer = setInterval(() => this.loadWeather(), 5 * 60 * 1000)
    this.onVisibilityChange = () => {
      if (document.visibilityState === 'visible') this.loadWeather()
    }
    document.addEventListener('visibilitychange', this.onVisibilityChange)
  },
  beforeUnmount() {
    if (this.timer) clearInterval(this.timer)
    if (this.weatherTimer) clearInterval(this.weatherTimer)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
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
      this.weatherUpdatedAt = cache.time || 0
      this.weatherApparent = Number.isFinite(cache.apparent)
        ? `${Math.round(cache.apparent)}°C`
        : '--'
      this.weatherHumidity = Number.isFinite(cache.humidity)
        ? `${Math.round(cache.humidity)}%`
        : '--'
      this.weatherWind = Number.isFinite(cache.wind) ? `${Math.round(cache.wind)} km/h` : '--'
      this.weatherRainProbability = Number.isFinite(cache.prob) ? `${Math.round(cache.prob)}%` : '--'
      const rainHours = Number(cache.rainHours) || 0
      if (rainHours > 0) {
        this.weatherRainInfo = `预计降雨还将持续约 ${Math.min(rainHours, 24)} 小时`
      } else if (Number(cache.prob) >= 40) {
        this.weatherRainInfo = `未来 12 小时降雨概率较高（${Math.round(cache.prob)}%），出门记得带伞`
      } else if (Number.isFinite(cache.prob)) {
        this.weatherRainInfo = '未来 12 小时暂无明显降雨'
      } else {
        this.weatherRainInfo = ''
      }
    },
    localHourKey(date) {
      const pad = (n) => String(n).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}`
    },
    readCoords() {
      try {
        const raw = localStorage.getItem(WEATHER_COORDS_KEY)
        const data = raw ? JSON.parse(raw) : null
        if (Number.isFinite(data?.latitude) && Number.isFinite(data?.longitude)) return data
      } catch {
        /* ignore */
      }
      return null
    },
    writeCoords(coords) {
      try {
        if (!coords) return
        localStorage.setItem(
          WEATHER_COORDS_KEY,
          JSON.stringify({ latitude: coords.latitude, longitude: coords.longitude, time: Date.now() }),
        )
      } catch {
        /* ignore */
      }
    },
    async loadWeather(forceRelocate = false) {
      const cached = this.readWeatherCache()
      if (cached) this.applyWeather(cached)

      const coords = await this.getPosition(forceRelocate)
      if (!coords) return
      try {
        const url =
          'https://api.open-meteo.com/v1/forecast?latitude=' +
          coords.latitude +
          '&longitude=' +
          coords.longitude +
          '&current=temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,wind_speed_10m,precipitation' +
          '&hourly=precipitation,precipitation_probability&forecast_days=2&timezone=auto'
        const response = await fetch(url)
        if (!response.ok) return
        const data = await response.json()
        const current = data?.current
        if (!current) return

        // 降雨概率取未来 12 小时最大值；持续时长统计从当前小时开始连续有降雨的小时数
        const hourly = data?.hourly
        let prob = null
        let rainHours = 0
        if (hourly?.time?.length) {
          const nowKey = this.localHourKey(new Date())
          let startIndex = hourly.time.findIndex((t) => String(t).slice(0, 13) >= nowKey)
          if (startIndex < 0) startIndex = 0
          const probEnd = Math.min(hourly.time.length, startIndex + 12)
          for (let i = startIndex; i < probEnd; i++) {
            const p = Number(hourly.precipitation_probability?.[i])
            if (Number.isFinite(p) && (prob == null || p > prob)) prob = p
          }
          const rainEnd = Math.min(hourly.time.length, startIndex + 24)
          for (let i = startIndex; i < rainEnd; i++) {
            const amount = Number(hourly.precipitation?.[i])
            if (Number.isFinite(amount) && amount > 0.05) rainHours++
            else break
          }
        }

        const cache = {
          temp: current.temperature_2m,
          code: current.weather_code,
          time: Date.now(),
          apparent: current.apparent_temperature,
          humidity: current.relative_humidity_2m,
          wind: current.wind_speed_10m,
          prob,
          rainHours,
        }
        this.applyWeather(cache)
        this.writeWeatherCache(cache)
      } catch {
        /* 离线时保留缓存 */
      }
    },
    async refreshWeather() {
      await this.loadWeather(false)
      this.showWeatherDialog = false
    },
    async relocateWeather() {
      await this.loadWeather(true)
      this.showWeatherDialog = false
    },
    getPosition(force = false) {
      // 位置信息只在首次使用时获取，之后复用本地缓存，避免反复弹权限
      if (!force) {
        const cached = this.readCoords()
        if (cached) return Promise.resolve(cached)
      }
      return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve(null)
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const coords = position.coords
            this.writeCoords(coords)
            resolve(coords)
          },
          () => resolve(force ? null : this.readCoords()),
          { timeout: 8000, maximumAge: Infinity },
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

.ci-weather-clickable {
  cursor: pointer;
  border-radius: 12px;
  padding: 4px 8px;
  transition: background 0.2s ease;
}

.ci-weather-clickable:hover {
  background: rgba(255, 255, 255, 0.1);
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

.ci-countdown-badge {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex: none;
  padding: 2px 12px 2px 10px;
  border-radius: 12px;
  background: rgba(76, 194, 255, 0.12);
  border: 1px solid rgba(108, 203, 255, 0.28);
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.2s ease;
}

.ci-countdown-badge:hover {
  background: rgba(76, 194, 255, 0.2);
}

.ci-countdown-days {
  font-size: 1.9rem;
  font-weight: 800;
  line-height: 1;
  color: #8ad4ff;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
}

.ci-countdown-name {
  font-size: 0.86rem;
  font-weight: 600;
  color: rgba(215, 235, 255, 0.9);
}

.ci-countdown {
  margin-top: 2px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
  color: #8ad4ff;
  white-space: nowrap;
  cursor: pointer;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}

.ci-countdown:hover {
  color: #b9e6ff;
}

.countdown-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.18);
}

.countdown-row:last-child {
  border-bottom: none;
}

.ci-lessons {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.ci-lessons::-webkit-scrollbar {
  display: none;
}

/* 没有课程 / 课程已结束时的文字占位 */
.ci-lesson-empty {
  flex: none;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.85rem;
  color: rgba(234, 241, 255, 0.72);
  white-space: nowrap;
}

.ci-classic .ci-lesson-empty {
  color: rgba(30, 52, 84, 0.6);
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
  height: 4px;
  margin: 0 22px 5px;
  border-radius: 999px;
  /* 深色底 + 浅色边框，保证在浅色/复杂背景下都看得清 */
  background: rgba(6, 12, 22, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.28);
  overflow: hidden;
}

.ci-progress-fill {
  height: 100%;
  width: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #38bdf8, #a5e4ff);
  box-shadow: 0 0 6px rgba(125, 211, 252, 0.85);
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
  .ci-countdown-badge,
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
