<template>
  <v-dialog v-model="visible" max-width="720" scrollable>
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-calendar-refresh </v-icon>
        换课
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="visible = false" />
      </v-card-title>
      <v-card-subtitle>
        {{ dateText }} · 仅调整今天的课程，不影响每周课表
      </v-card-subtitle>
      <v-card-text>
        <div class="d-flex align-center flex-wrap gap-2 mb-3">
          <v-select
            v-model="swapA"
            :items="periodItems"
            class="flex-grow-1"
            density="compact"
            hide-details
            label="交换节次 A"
            variant="outlined"
          />
          <v-icon> mdi-swap-horizontal </v-icon>
          <v-select
            v-model="swapB"
            :items="periodItems"
            class="flex-grow-1"
            density="compact"
            hide-details
            label="交换节次 B"
            variant="outlined"
          />
          <v-btn
            :disabled="swapA == null || swapB == null || swapA === swapB"
            color="primary"
            variant="tonal"
            @click="swapPeriods"
          >
            交换
          </v-btn>
        </div>

        <v-divider class="mb-3" />

        <div v-for="slot in slots" :key="slot.index" class="swap-row">
          <div class="swap-time">
            <div class="swap-period">第 {{ slot.index + 1 }} 节</div>
            <div class="swap-range">{{ slot.start }} - {{ slot.end }}</div>
          </div>
          <v-combobox
            v-model="editable[slot.index]"
            :items="subjectOptions"
            class="flex-grow-1"
            density="compact"
            hide-details
            placeholder="留空表示无课程"
            variant="outlined"
          />
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn color="warning" variant="text" @click="resetToday"> 恢复默认 </v-btn>
        <v-spacer />
        <v-btn variant="text" @click="visible = false"> 取消 </v-btn>
        <v-btn color="primary" variant="flat" @click="save"> 保存 </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import {
  loadTimetable,
  getDaySlots,
  getDayLessons,
  getWeekdayIndex,
  saveDayOverride,
} from '@/utils/timetable'

export default {
  name: 'ChangeLessonDialog',
  props: {
    modelValue: {
      type: Boolean,
      default: false,
    },
    date: {
      type: Date,
      default: () => new Date(),
    },
  },
  emits: ['update:modelValue', 'saved'],
  data() {
    return {
      timetable: loadTimetable(),
      editable: {},
      swapA: null,
      swapB: null,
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
    dateText() {
      const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
      return `${this.date.getFullYear()}年${this.date.getMonth() + 1}月${this.date.getDate()}日 ${
        weekdays[this.date.getDay()]
      }`
    },
    slots() {
      return getDaySlots(this.timetable, this.date)
    },
    periodItems() {
      return this.slots.map((slot) => ({
        title: `第${slot.index + 1}节 ${slot.start}`,
        value: slot.index,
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
  watch: {
    modelValue(value) {
      if (value) this.load()
    },
    date() {
      this.load()
    },
  },
  methods: {
    load() {
      this.timetable = loadTimetable()
      const lessons = getDayLessons(this.timetable, this.date)
      const editable = {}
      this.timetable.periods.forEach((_, index) => {
        editable[index] = lessons[index] || ''
      })
      this.editable = editable
      this.swapA = null
      this.swapB = null
    },
    swapPeriods() {
      if (this.swapA == null || this.swapB == null || this.swapA === this.swapB) return
      const a = this.swapA
      const b = this.swapB
      const temp = this.editable[a]
      this.editable[a] = this.editable[b]
      this.editable[b] = temp
    },
    save() {
      const base = this.timetable.days?.[getWeekdayIndex(this.date)] || []
      const override = {}
      this.timetable.periods.forEach((_, index) => {
        const value = this.editable[index] || ''
        if ((base[index] || '') !== value) override[index] = value
      })
      saveDayOverride(this.date, override)
      this.editable = { ...this.editable }
      this.visible = false
      this.$emit('saved')
    },
    resetToday() {
      saveDayOverride(this.date, {})
      this.load()
    },
  },
}
</script>

<style scoped>
.swap-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 0;
}

.swap-time {
  width: 96px;
  flex-shrink: 0;
}

.swap-period {
  font-size: 0.8rem;
  font-weight: 600;
}

.swap-range {
  font-size: 0.7rem;
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
}

.gap-2 {
  gap: 8px;
}
</style>
