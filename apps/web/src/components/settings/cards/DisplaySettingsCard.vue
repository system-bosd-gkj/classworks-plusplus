<template>
  <settings-card border icon="mdi-monitor" title="显示设置">
    <v-list>
      <v-list-item>
        <template #prepend>
          <v-icon class="mr-3" icon="mdi-theme-light-dark" />
        </template>
        <v-list-item-title>主题模式</v-list-item-title>
        <v-list-item-subtitle>选择明亮或暗黑主题</v-list-item-subtitle>
        <template #append>
          <v-btn-toggle v-model="localTheme" color="primary" density="comfortable">
            <v-btn value="light">
              <v-icon class="mr-2" icon="mdi-white-balance-sunny" />
              明亮
            </v-btn>
            <v-btn value="dark">
              <v-icon class="mr-2" icon="mdi-moon-waning-crescent" />
              暗黑
            </v-btn>
          </v-btn-toggle>
        </template>
      </v-list-item>

      <v-divider class="my-2" />
      <setting-item :setting-key="'timeCard.enabled'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.emptySubjectDisplay'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.dynamicSort'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.showRandomButton'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.showFullscreenButton'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.cardHoverEffect'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.enhancedTouchMode'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.showQuickTools'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'layout.compact'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'layout.cardGap'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'performance.startupCache'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.showAntiScreenBurnCard'" />
      <setting-item :setting-key="'display.showUpdateLog'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.showExamScheduleButton'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.showUafTransfer'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.forceDesktopMode'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.lateStudentsArePresent'" />

      <v-divider class="my-2" />
      <setting-item :setting-key="'display.showAttendance'" />

      <v-divider class="my-2" />
      <v-list-item>
        <template #prepend>
          <v-icon class="mr-3" icon="mdi-format-font" />
        </template>
        <v-list-item-title>文本字体</v-list-item-title>
        <v-list-item-subtitle>
          分别指定作业、时间卡片与其他文本的字体（使用系统字体，离线可用）
        </v-list-item-subtitle>
      </v-list-item>
      <div class="px-4 pb-3">
        <v-select
          v-for="field in fontFields"
          :key="field.key"
          v-model="fontValues[field.key]"
          :items="fontOptions"
          :label="field.label"
          class="mb-2"
          density="comfortable"
          hide-details
          variant="outlined"
          @update:model-value="onFontChange(field.key, $event)"
        />
        <div class="d-flex align-center flex-wrap gap-2 mt-1">
          <v-btn
            prepend-icon="mdi-upload"
            size="small"
            variant="tonal"
            @click="$refs.fontInput.click()"
          >
            导入字体文件
          </v-btn>
          <span class="text-caption text-medium-emphasis">支持 ttf / otf / woff / woff2，保存在本机</span>
          <input
            ref="fontInput"
            accept=".ttf,.otf,.woff,.woff2"
            class="d-none"
            type="file"
            @change="onImportFont"
          />
        </div>
        <div v-if="customFonts.length" class="d-flex flex-wrap gap-2 mt-2">
          <v-chip
            v-for="font in customFonts"
            :key="font.id"
            closable
            size="small"
            variant="tonal"
            @click:close="onRemoveFont(font)"
          >
            {{ font.name }}
          </v-chip>
        </div>
      </div>
    </v-list>
  </settings-card>
</template>

<script>
import SettingsCard from '@/components/SettingsCard.vue'
import SettingItem from '@/components/settings/SettingItem.vue'
import { getSetting, setSetting } from '@/utils/settings'
import {
  applyFontSettings,
  getFontOptions,
  importCustomFont,
  listCustomFonts,
  loadCustomFonts,
  removeCustomFont,
} from '@/utils/fonts'
import { useTheme } from 'vuetify'

export default {
  name: 'DisplaySettingsCard',
  components: { SettingsCard, SettingItem },

  setup() {
    const theme = useTheme()
    return { theme }
  },

  data() {
    return {
      localTheme: getSetting('theme.mode'),
      fontOptions: getFontOptions(),
      customFonts: listCustomFonts(),
      fontFields: [
        { key: 'font.homework', label: '作业文本字体' },
        { key: 'font.timecard', label: '时间卡片字体' },
        { key: 'font.other', label: '其他文本字体' },
      ],
      fontValues: {
        'font.homework': getSetting('font.homework'),
        'font.timecard': getSetting('font.timecard'),
        'font.other': getSetting('font.other'),
      },
    }
  },

  watch: {
    localTheme(newValue) {
      setSetting('theme.mode', newValue)
      this.theme.global.name.value = newValue
    },
  },

  mounted() {
    loadCustomFonts().then(() => this.refreshFonts())
  },

  methods: {
    refreshFonts() {
      this.fontOptions = getFontOptions()
      this.customFonts = listCustomFonts()
    },
    async onImportFont(event) {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      try {
        await importCustomFont(file)
        this.refreshFonts()
        this.$message?.success?.('字体已导入', '可在上方字体选择中使用')
      } catch (error) {
        this.$message?.error?.('导入失败', error.message || '字体文件无法读取')
      }
    },
    async onRemoveFont(font) {
      try {
        await removeCustomFont(font.id)
        this.refreshFonts()
        this.fontValues = {
          'font.homework': getSetting('font.homework'),
          'font.timecard': getSetting('font.timecard'),
          'font.other': getSetting('font.other'),
        }
      } catch (error) {
        this.$message?.error?.('删除失败', error.message || '请稍后重试')
      }
    },
    onFontChange(key, value) {
      setSetting(key, value)
      applyFontSettings()
    },
  },
}
</script>
