<template>
  <v-dialog v-model="visible" max-width="620" scrollable>
    <v-card class="rounded-xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" icon="mdi-calendar-plus" />
        布置未来作业
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="visible = false" />
      </v-card-title>
      <v-card-subtitle>选择课程与日期，该作业会在到期当天自动出现在作业板上。</v-card-subtitle>
      <v-card-text>
        <v-select
          v-model="subject"
          density="comfortable"
          item-title="name"
          item-value="name"
          :items="subjects"
          label="课程"
          variant="outlined"
        />
        <v-text-field
          v-model="date"
          class="mt-3"
          density="comfortable"
          label="显示日期"
          :min="todayStr"
          type="date"
          variant="outlined"
        />
        <v-textarea
          v-model="content"
          class="mt-3"
          density="comfortable"
          hint="每行一条作业，到期后自动编号显示"
          label="作业内容"
          persistent-hint
          rows="5"
          variant="outlined"
        />

        <div v-if="upcoming.length" class="mt-4">
          <div class="text-subtitle-2 mb-2">已布置的未来作业</div>
          <v-list class="rounded-xl" density="compact">
            <v-list-item v-for="task in upcoming" :key="task.id">
              <v-list-item-title>
                {{ task.subject }} · {{ formatDate(task.date) }}
              </v-list-item-title>
              <v-list-item-subtitle class="future-content">{{ task.content }}</v-list-item-subtitle>
              <template #append>
                <v-btn
                  icon="mdi-delete-outline"
                  size="small"
                  variant="text"
                  @click="removeTask(task.id)"
                />
              </template>
            </v-list-item>
          </v-list>
        </div>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="visible = false">取消</v-btn>
        <v-btn color="primary" :disabled="!canSave" variant="flat" @click="save">
          布置
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import {
  addFutureHomework,
  loadFutureHomework,
  normalizeDate,
  removeFutureHomework,
} from '@/utils/futureHomework'

export default {
  name: 'FutureHomeworkDialog',
  props: {
    modelValue: Boolean,
    subjects: {
      type: Array,
      default: () => [],
    },
  },
  emits: ['update:modelValue', 'saved'],
  data() {
    return {
      subject: '',
      date: this.todayString(),
      content: '',
      tasks: [],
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
    todayStr() {
      return this.todayString()
    },
    canSave() {
      return Boolean(this.subject && this.date && this.content.trim())
    },
    upcoming() {
      const today = normalizeDate(this.todayStr)
      return this.tasks
        .filter((task) => normalizeDate(task.date) >= today)
        .sort((a, b) => normalizeDate(a.date).localeCompare(normalizeDate(b.date)))
    },
  },
  watch: {
    modelValue(value) {
      if (value) {
        this.tasks = loadFutureHomework()
        if (!this.subject && this.subjects.length) this.subject = this.subjects[0].name
      }
    },
  },
  methods: {
    todayString() {
      const now = new Date()
      const mm = String(now.getMonth() + 1).padStart(2, '0')
      const dd = String(now.getDate()).padStart(2, '0')
      return `${now.getFullYear()}-${mm}-${dd}`
    },
    formatDate(value) {
      const raw = normalizeDate(value)
      if (raw.length !== 8) return value
      return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
    },
    save() {
      if (!this.canSave) return
      addFutureHomework({ subject: this.subject, date: this.date, content: this.content })
      this.tasks = loadFutureHomework()
      this.content = ''
      this.$emit('saved')
      this.$message?.success?.('已布置', '作业将在指定日期显示')
    },
    removeTask(id) {
      this.tasks = removeFutureHomework(id)
      this.$emit('saved')
    },
  },
}
</script>

<style scoped>
.future-content {
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
