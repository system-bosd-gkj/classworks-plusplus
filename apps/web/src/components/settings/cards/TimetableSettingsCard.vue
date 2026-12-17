<template>
  <settings-card icon="mdi-calendar-clock" title="课程表">
    <v-list>
      <setting-item setting-key="timetable.enabled" />
      <v-divider class="my-2" />
      <setting-item setting-key="timetable.showWeather" />
      <setting-item setting-key="timetable.deadlineReminder" />
      <setting-item setting-key="timetable.countdownEnabled" />
      <setting-item setting-key="timetable.showProgress" />
    </v-list>

    <v-card-text>
      <div class="d-flex flex-wrap gap-2 mb-3">
        <v-btn color="primary" prepend-icon="mdi-pencil" variant="tonal" @click="openEditor">
          编辑课表
        </v-btn>
        <v-btn prepend-icon="mdi-upload" variant="tonal" @click="pickFile"> 导入课表 </v-btn>
        <v-btn prepend-icon="mdi-download" variant="tonal" @click="exportCsesFile">
          导出 CSES
        </v-btn>
        <v-btn prepend-icon="mdi-restore" variant="text" @click="resetAll"> 恢复默认 </v-btn>
      </div>
      <input
        ref="fileInput"
        accept=".json,.yaml,.yml"
        class="d-none"
        type="file"
        @change="handleFile"
      />

      <v-alert class="mb-3" color="info" density="compact" variant="tonal">
        支持 CSES 规范课表与 ClassIsland 2 导出的 JSON。导入后可在「编辑课表」中继续调整。
      </v-alert>

      <div class="text-subtitle-2 mb-2">上交时间提醒</div>
      <div class="text-caption text-medium-emphasis mb-2">
        当作业内容包含左侧文字时：正在上对应课程 → 卡片红框；课程结束 → 红色删除线。
      </div>
      <div v-for="(mapping, index) in mappings" :key="index" class="d-flex align-center gap-2 mb-2">
        <v-text-field
          v-model="mapping.text"
          density="compact"
          hide-details
          label="作业中的文字"
          placeholder="例如：明早上交"
          variant="outlined"
        />
        <v-combobox
          v-model="mapping.lesson"
          :items="subjectOptions"
          density="compact"
          hide-details
          label="对应课程"
          variant="outlined"
        />
        <v-btn
          color="error"
          icon="mdi-delete-outline"
          variant="text"
          @click="mappings.splice(index, 1)"
        />
      </div>
      <v-btn
        class="mt-1"
        prepend-icon="mdi-plus"
        size="small"
        variant="tonal"
        @click="mappings.push({ text: '', lesson: '' })"
      >
        添加映射
      </v-btn>
      <div class="text-subtitle-2 mb-2 mt-4">倒计时事件</div>
      <div class="text-caption text-medium-emphasis mb-2">
        显示在顶部课程表浮窗右侧，剩余时间精确到秒。可添加期末、高考等重要日期。
      </div>
      <div v-for="(item, index) in countdowns" :key="index" class="d-flex align-center gap-2 mb-2">
        <v-text-field
          v-model="item.name"
          density="compact"
          hide-details
          label="事件名称"
          placeholder="期末考试"
          variant="outlined"
        />
        <v-text-field
          v-model="item.date"
          density="compact"
          hide-details
          label="日期"
          type="date"
          variant="outlined"
        />
        <v-btn
          color="error"
          icon="mdi-delete-outline"
          variant="text"
          @click="countdowns.splice(index, 1)"
        />
      </div>
      <div class="d-flex flex-wrap gap-2 mb-3">
        <v-btn
          prepend-icon="mdi-plus"
          size="small"
          variant="tonal"
          @click="countdowns.push({ name: '', date: '' })"
        >
          添加倒计时
        </v-btn>
        <v-btn size="small" variant="text" @click="addGaokao"> 添加高考 </v-btn>
        <v-btn size="small" variant="text" @click="addFinalExam"> 添加期末 </v-btn>
      </div>
      <div class="mb-4">
        <v-btn color="primary" variant="flat" @click="saveCountdowns"> 保存倒计时 </v-btn>
      </div>

      <div class="mt-3">
        <v-btn color="primary" variant="flat" @click="saveMappings"> 保存提醒映射 </v-btn>
      </div>
    </v-card-text>

    <v-dialog v-model="editorShow" fullscreen max-width="980">
      <v-card>
        <v-card-title class="d-flex align-center">
          编辑课程表
          <v-spacer />
          <v-btn icon="mdi-close" variant="text" @click="editorShow = false" />
        </v-card-title>
        <v-card-text>
          <v-tabs v-model="activeDay" color="primary" density="comfortable">
            <v-tab v-for="day in weekdays" :key="day.value" :value="day.value">
              {{ day.title }}
            </v-tab>
          </v-tabs>
          <v-tabs-window v-model="activeDay" class="mt-3">
            <v-tabs-window-item v-for="day in weekdays" :key="day.value" :value="day.value">
              <div v-for="(period, index) in draft.periods" :key="index" class="edit-row">
                <div class="edit-index">{{ index + 1 }}</div>
                <v-text-field
                  v-model="period.start"
                  density="compact"
                  hide-details
                  label="开始"
                  placeholder="07:40"
                  variant="outlined"
                />
                <v-text-field
                  v-model="period.end"
                  density="compact"
                  hide-details
                  label="结束"
                  placeholder="08:20"
                  variant="outlined"
                />
                <v-combobox
                  v-model="draft.days[day.value][index]"
                  :items="subjectOptions"
                  class="edit-lesson"
                  density="compact"
                  hide-details
                  label="课程"
                  variant="outlined"
                />
              </div>
            </v-tabs-window-item>
          </v-tabs-window>
        </v-card-text>
        <v-card-actions>
          <v-btn
            prepend-icon="mdi-plus"
            variant="text"
            @click="addPeriod"
          >
            添加节次
          </v-btn>
          <v-btn
            v-if="draft.periods.length > 1"
            color="error"
            prepend-icon="mdi-minus"
            variant="text"
            @click="removePeriod"
          >
            删除末节
          </v-btn>
          <v-spacer />
          <v-btn variant="text" @click="editorShow = false"> 取消 </v-btn>
          <v-btn color="primary" variant="flat" @click="saveEditor"> 保存 </v-btn>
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
import SettingItem from '@/components/settings/SettingItem.vue'
import { getSetting, setSetting } from '@/utils/settings'
import {
  createDefaultTimetable,
  loadTimetable,
  saveTimetable,
  loadTimetableSettings,
  saveTimetableSettings,
  exportCses,
  importTimetable,
  downloadJson,
  WEEKDAY_NAMES,
} from '@/utils/timetable'

export default {
  name: 'TimetableSettingsCard',
  components: { SettingsCard, SettingItem },
  data() {
    return {
      timetable: loadTimetable(),
      settings: loadTimetableSettings(),
      mappings: [],
      countdowns: [],
      editorShow: false,
      draft: null,
      activeDay: 1,
      snackbar: false,
      snackbarText: '',
      snackbarColor: 'success',
    }
  },
  computed: {
    weekdays() {
      return [1, 2, 3, 4, 5, 6, 7].map((value) => ({
        value,
        title: WEEKDAY_NAMES[value - 1],
      }))
    },
    subjectOptions() {
      const set = new Set()
      Object.values(this.timetable.days || {}).forEach((lessons) => {
        ;(lessons || []).forEach((lesson) => {
          if (lesson) set.add(lesson)
        })
      })
      return [...set]
    },
  },
  mounted() {
    this.mappings = JSON.parse(JSON.stringify(this.settings.mappings || []))
    this.loadCountdowns()
  },
  methods: {
    loadCountdowns() {
      try {
        const parsed = JSON.parse(getSetting('timetable.countdowns') || '[]')
        this.countdowns = Array.isArray(parsed)
          ? parsed
              .filter((item) => item && item.name)
              .map((item) => ({ name: item.name, date: item.date || '' }))
          : []
      } catch {
        this.countdowns = []
      }
    },
    addGaokao() {
      const today = new Date()
      const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())
      let year = today.getFullYear()
      if (new Date(year, 5, 7) < startOfToday) year += 1
      this.countdowns.push({ name: '高考', date: `${year}-06-07` })
    },
    addFinalExam() {
      const today = new Date()
      const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 90)
      const pad = (n) => String(n).padStart(2, '0')
      this.countdowns.push({
        name: '期末考试',
        date: `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`,
      })
    },
    saveCountdowns() {
      const cleaned = this.countdowns
        .filter((item) => item.name && item.date)
        .map((item) => ({ name: item.name, date: item.date }))
      setSetting('timetable.countdowns', JSON.stringify(cleaned))
      this.notify('倒计时已保存')
    },
    notify(text, color = 'success') {
      this.snackbarText = text
      this.snackbarColor = color
      this.snackbar = true
    },
    openEditor() {
      this.draft = JSON.parse(JSON.stringify(this.timetable))
      // 保证 7 天都有数组且长度与节次一致
      for (let day = 1; day <= 7; day++) {
        if (!Array.isArray(this.draft.days[day])) this.draft.days[day] = []
        while (this.draft.days[day].length < this.draft.periods.length) this.draft.days[day].push('')
      }
      this.activeDay = 1
      this.editorShow = true
    },
    addPeriod() {
      this.draft.periods.push({ start: '', end: '' })
      for (let day = 1; day <= 7; day++) this.draft.days[day].push('')
    },
    removePeriod() {
      if (this.draft.periods.length <= 1) return
      this.draft.periods.pop()
      for (let day = 1; day <= 7; day++) this.draft.days[day].pop()
    },
    saveEditor() {
      saveTimetable(this.draft)
      this.timetable = loadTimetable()
      this.editorShow = false
      this.notify('课程表已保存')
    },
    saveMappings() {
      this.settings = { ...this.settings, mappings: JSON.parse(JSON.stringify(this.mappings)) }
      saveTimetableSettings(this.settings)
      this.notify('上交时间提醒映射已保存')
    },
    resetAll() {
      this.timetable = createDefaultTimetable()
      saveTimetable(this.timetable)
      this.notify('已恢复默认课表')
    },
    pickFile() {
      this.$refs.fileInput?.click()
    },
    async handleFile(event) {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      try {
        const text = await file.text()
        const { timetable, type } = importTimetable(text)
        saveTimetable(timetable)
        this.timetable = loadTimetable()
        this.notify(`${type} 课程表导入成功`)
      } catch (error) {
        this.notify(error.message || '导入失败', 'error')
      }
    },
    exportCsesFile() {
      downloadJson('classworks-timetable-cses.json', exportCses(this.timetable))
      this.notify('已导出 CSES 课程表')
    },
  },
}
</script>

<style scoped>
.gap-2 {
  gap: 8px;
}

.edit-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.edit-index {
  width: 26px;
  text-align: center;
  font-weight: 600;
  opacity: 0.7;
}

.edit-lesson {
  flex: 1;
}

.edit-row :deep(.v-field) {
  min-width: 96px;
}
</style>
