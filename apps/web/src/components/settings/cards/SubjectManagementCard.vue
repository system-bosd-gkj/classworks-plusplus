<template>
  <settings-card :loading="loading" border icon="mdi-book-multiple" title="科目管理">
    <v-alert v-if="error" class="mb-4" closable type="error" variant="tonal">
      {{ error }}
    </v-alert>

    <div class="d-flex justify-space-between align-center mb-6">
      <div>
        <v-btn
          :loading="loading"
          class="mr-2"
          color="primary"
          prepend-icon="mdi-refresh"
          size="large"
          variant="text"
          @click="loadConfig"
        >
          重新加载
        </v-btn>

        <v-btn
          :loading="loading"
          color="success"
          prepend-icon="mdi-content-save"
          size="large"
          @click="saveConfig"
        >
          保存
        </v-btn>
        <v-btn
          :loading="loading"
          class="mr-2"
          prepend-icon="mdi-restore"
          variant="text"
          @click="resetToDefault"
        >
          重置为默认
        </v-btn>
      </div>
      <v-chip v-if="hasChanges" color="warning" variant="elevated"> 有未保存的更改 </v-chip>
    </div>

    <!-- 添加新科目 -->
    <v-card class="mb-4" variant="outlined">
      <v-card-text>
        <v-row>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model="newSubjectName"
              :rules="[(v) => !!v || '科目名称不能为空']"
              append-inner-icon="mdi-plus"
              density="comfortable"
              label="科目名称"
              variant="outlined"
              @keyup.enter="addSubject"
              @click:append-inner="addSubject"
            />
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>

    <!-- 科目列表 -->
    <v-card variant="outlined">
      <v-card-text class="pa-0">
        <v-list lines="one">
          <v-list-item v-for="(subject, index) in subjects" :key="subject.order">
            <template #prepend>
              <div class="d-flex flex-column align-center mr-2">
                <v-btn
                  :disabled="index === 0"
                  icon="mdi-chevron-up"
                  size="small"
                  variant="text"
                  @click="moveSubject(index, -1)"
                />
                <v-btn
                  :disabled="index === subjects.length - 1"
                  icon="mdi-chevron-down"
                  size="small"
                  variant="text"
                  @click="moveSubject(index, 1)"
                />
              </div>
            </template>

            <v-list-item-title>
              <v-text-field
                v-model="subject.name"
                density="compact"
                hide-details
                variant="plain"
                @blur="updateSubject(subject)"
              />
            </v-list-item-title>

            <template #append>
              <v-btn
                :color="subject.representative ? 'primary' : 'default'"
                :title="subject.representative ? `课代表：${subject.representative}` : '设置课代表'"
                icon="mdi-account-star"
                size="small"
                variant="text"
                @click="editRepresentative(subject)"
              />
              <v-btn
                color="error"
                icon="mdi-delete"
                size="small"
                variant="text"
                @click="deleteSubject(subject)"
              />
            </template>
          </v-list-item>
        </v-list>
      </v-card-text>
    </v-card>

    <!-- 课代表设置对话框 -->
    <v-dialog v-model="representativeDialog" max-width="420">
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon class="mr-2" color="primary"> mdi-account-star </v-icon>
          设置课代表
        </v-card-title>
        <v-card-subtitle>
          {{ representativeSubject?.name }}
        </v-card-subtitle>
        <v-card-text>
          <div v-if="representativeNames.length" class="d-flex flex-wrap mb-3" style="gap: 6px">
            <v-chip
              v-for="(name, index) in representativeNames"
              :key="`${name}-${index}`"
              closable
              color="primary"
              size="small"
              variant="tonal"
              @click:close="removeRepresentativeName(index)"
            >
              {{ name }}
            </v-chip>
          </div>
          <div class="d-flex align-start" style="gap: 8px">
            <v-text-field
              v-model="representativeName"
              autofocus
              density="comfortable"
              hide-details
              hint="输入姓名后回车或点添加，可添加任意多个"
              label="课代表姓名"
              persistent-hint
              prepend-inner-icon="mdi-account-plus"
              variant="outlined"
              @keyup.enter="addRepresentativeName"
            />
            <v-btn
              color="primary"
              height="48"
              variant="tonal"
              @click="addRepresentativeName"
            >
              添加
            </v-btn>
          </div>
        </v-card-text>
        <v-card-actions>
          <v-btn variant="text" @click="representativeDialog = false">取消</v-btn>
          <v-spacer />
          <v-btn color="primary" variant="elevated" @click="saveRepresentative">确定</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 底部提示 -->
    <v-snackbar v-model="showSnackbar" :color="snackbarColor" :timeout="3000">
      {{ snackbarText }}
    </v-snackbar>
  </settings-card>
</template>

<script>
import SettingsCard from '@/components/SettingsCard.vue'
import dataProvider from '@/utils/dataProvider.js'

export default {
  name: 'SubjectManagementCard',

  components: {
    SettingsCard,
  },

  data() {
    return {
      loading: false,
      error: null,
      subjects: [],
      originalSubjects: null,
      newSubjectName: '',
      showSnackbar: false,
      snackbarText: '',
      snackbarColor: 'success',
      representativeDialog: false,
      representativeSubject: null,
      representativeName: '',
      representativeNames: [],
      defaultSubjects: [
        { name: '语文', order: 0 },
        { name: '数学', order: 1 },
        { name: '英语', order: 2 },
        { name: '物理', order: 3 },
        { name: '化学', order: 4 },
        { name: '生物', order: 5 },
        { name: '政治', order: 6 },
        { name: '历史', order: 7 },
        { name: '地理', order: 8 },
        { name: '其他', order: 9 },
      ],
    }
  },

  computed: {
    hasChanges() {
      return (
        this.originalSubjects &&
        JSON.stringify(this.subjects) !== JSON.stringify(this.originalSubjects)
      )
    },
  },

  created() {
    this.loadConfig()
  },

  methods: {
    async loadConfig() {
      this.loading = true
      try {
        const response = await dataProvider.loadData('classworks-config-subject')
        if (response) {
          // 数据存在且加载成功
          this.subjects = response
            .map((subject, index) => ({
              name: subject.name,
              order: subject.order ?? index,
              representative: subject.representative || '',
            }))
            .sort((a, b) => a.order - b.order)
          this.originalSubjects = JSON.parse(JSON.stringify(this.subjects))
          this.showMessage('配置已加载', 'success')
        } else {
          // 数据不存在，使用空数组
          this.subjects = []
          this.originalSubjects = []
          this.showMessage('使用默认配置', 'info')
        }
      } catch (error) {
        console.error('Failed to load config:', error)
        this.showMessage('加载失败，可继续编辑当前配置', 'warning')
      }
      this.loading = false
    },

    async saveConfig() {
      this.loading = true
      try {
        // 先读取云端/本地现有配置，保留 books 等本组件未展示的字段，避免保存课代表时丢失模板数据
        const existing = await dataProvider.loadData('classworks-config-subject')
        const base = Array.isArray(existing) ? existing : []
        const merged = this.subjects.map((subject) => {
          const previous = base.find((item) => item?.name === subject.name) || {}
          return {
            ...previous,
            name: subject.name,
            order: subject.order,
            representative: subject.representative || '',
          }
        })
        const response = await dataProvider.saveData('classworks-config-subject', merged)
        if (response) {
          this.originalSubjects = JSON.parse(JSON.stringify(this.subjects))
          this.showMessage('配置已保存', 'success')
        } else {
          throw new Error(response || '保存失败')
        }
      } catch (error) {
        console.error('Failed to save config:', error)
        this.showMessage(`保存失败: ${error.message}，请稍后重试`, 'error')
      }
      this.loading = false
    },

    showMessage(text, color = 'success') {
      this.snackbarText = text
      this.snackbarColor = color
      this.showSnackbar = true
    },

    addSubject() {
      if (!this.newSubjectName) return

      const subject = {
        name: this.newSubjectName,
        order: this.subjects.length,
        representative: '',
      }

      this.subjects.push(subject)
      this.newSubjectName = ''
    },

    updateSubject(subject) {
      const index = this.subjects.findIndex((s) => s.order === subject.order)
      if (index > -1) {
        this.subjects[index] = { ...subject }
      }
    },

    deleteSubject(subject) {
      const index = this.subjects.findIndex((s) => s.order === subject.order)
      if (index > -1) {
        this.subjects.splice(index, 1)
        // 更新剩余科目的顺序
        this.subjects.forEach((s, i) => {
          s.order = i
        })
      }
    },

    editRepresentative(subject) {
      this.representativeSubject = subject
      this.representativeNames = String(subject.representative || '')
        .split(/[,，、;；]+/)
        .map((name) => name.trim())
        .filter(Boolean)
      this.representativeName = ''
      this.representativeDialog = true
    },

    addRepresentativeName() {
      const names = String(this.representativeName || '')
        .split(/[,，、;；]+/)
        .map((name) => name.trim())
        .filter(Boolean)
      for (const name of names) {
        if (!this.representativeNames.includes(name)) {
          this.representativeNames.push(name)
        }
      }
      this.representativeName = ''
    },

    removeRepresentativeName(index) {
      this.representativeNames.splice(index, 1)
    },

    async saveRepresentative() {
      if (!this.representativeSubject) return
      this.addRepresentativeName()
      const name = this.representativeNames.join('、')
      this.representativeSubject.representative = name
      this.updateSubject(this.representativeSubject)
      this.representativeDialog = false
      // 课代表信息立即保存，避免忘记点击保存按钮
      await this.saveConfig()
    },

    moveSubject(index, direction) {
      const newIndex = index + direction
      if (newIndex >= 0 && newIndex < this.subjects.length) {
        // 交换位置
        const temp = this.subjects[index]
        this.subjects[index] = this.subjects[newIndex]
        this.subjects[newIndex] = temp
        // 更新顺序
        this.subjects.forEach((subject, i) => {
          subject.order = i
        })
      }
    },

    resetToDefault() {
      this.subjects = JSON.parse(JSON.stringify(this.defaultSubjects))
      this.showMessage('已重置为默认科目列表', 'info')
    },
  },
}
</script>

<style scoped>
.v-list-item {
  border-bottom: 1px solid rgba(0, 0, 0, 0.12);
}

.v-list-item:last-child {
  border-bottom: none;
}
</style>
