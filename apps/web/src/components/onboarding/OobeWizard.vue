<template>
  <div class="oobe-overlay">
    <v-card class="oobe-card" elevation="16" rounded="xl">
      <v-progress-linear :model-value="(step / totalSteps) * 100" color="primary" height="6" />

      <!-- 页面 1：欢迎 -->
      <v-card-text v-if="step === 1" class="oobe-body text-center">
        <v-icon class="mb-4" color="primary" size="76"> mdi-school-outline </v-icon>
        <h2 class="text-h4 font-weight-bold mb-3">欢迎使用 Classworks++！</h2>
        <p class="oobe-sub">
          本项目是 Classworks 的二次开发版，是具有现代特性的云作业展板
        </p>
      </v-card-text>

      <!-- 页面 2：数据存储方式 -->
      <v-card-text v-else-if="step === 2" class="oobe-body">
        <h3 class="oobe-title">请选择数据存储方式</h3>
        <div class="oobe-big-options">
          <button class="oobe-big-btn" type="button" @click="chooseCloud">
            <v-icon class="oobe-big-icon" color="primary" size="40"> mdi-cloud-check </v-icon>
            <span class="oobe-big-text">
              <span class="oobe-big-title">云端</span>
              <span class="oobe-big-desc">数据存储在 Classworks KV，支持作业云同步</span>
            </span>
            <v-icon class="oobe-big-arrow" size="26"> mdi-chevron-right </v-icon>
          </button>

          <button class="oobe-big-btn" type="button" @click="chooseLocal">
            <v-icon class="oobe-big-icon" color="secondary" size="40"> mdi-laptop </v-icon>
            <span class="oobe-big-text">
              <span class="oobe-big-title">本地</span>
              <span class="oobe-big-desc">数据仅本地存储，无法进行同步</span>
            </span>
            <v-icon class="oobe-big-arrow" size="26"> mdi-chevron-right </v-icon>
          </button>
        </div>
      </v-card-text>

      <!-- 页面 3：KV 登录方式 -->
      <v-card-text v-else-if="step === 3" class="oobe-body">
        <h3 class="oobe-title">请选择 KV 登录方式</h3>
        <div class="oobe-big-options">
          <button class="oobe-big-btn" type="button" @click="registerKvAccount">
            <v-icon class="oobe-big-icon" color="primary" size="40"> mdi-account-plus </v-icon>
            <span class="oobe-big-text">
              <span class="oobe-big-title">注册一个 KV 账户</span>
              <span class="oobe-big-desc">在新页面打开厚浪云控制台创建命名空间</span>
            </span>
            <v-icon class="oobe-big-arrow" size="26"> mdi-open-in-new </v-icon>
          </button>

          <button class="oobe-big-btn" type="button" @click="openDeviceAuth">
            <v-icon class="oobe-big-icon" color="success" size="40"> mdi-account-key </v-icon>
            <span class="oobe-big-text">
              <span class="oobe-big-title">用已有命名空间登录</span>
              <span class="oobe-big-desc">输入命名空间与认证码登录</span>
            </span>
            <v-icon class="oobe-big-arrow" size="26"> mdi-chevron-right </v-icon>
          </button>

          <button class="oobe-big-btn" type="button" @click="openShareLogin">
            <v-icon class="oobe-big-icon" color="info" size="40"> mdi-share-variant </v-icon>
            <span class="oobe-big-text">
              <span class="oobe-big-title">分享登录</span>
              <span class="oobe-big-desc">打开他人分享的作业板，只读查看</span>
            </span>
            <v-icon class="oobe-big-arrow" size="26"> mdi-chevron-right </v-icon>
          </button>
        </div>
        <div class="mt-4 text-center">
          <v-btn
            class="oobe-small-btn"
            size="small"
            variant="text"
            prepend-icon="mdi-key-chain"
            @click="showTokenDialog = true"
          >
            用 token 登录（弃用）
          </v-btn>
        </div>
      </v-card-text>

      <!-- 页面 4：配置向导 -->
      <v-card-text v-else class="oobe-body">
        <h3 class="oobe-title">接下来让我们配置一下 Classworks++！</h3>
        <p class="oobe-sub oobe-sub-left">每一项都可以先跳过，之后随时可以在「设置」里修改。</p>

        <div class="oobe-config-list">
          <div v-for="item in configItems" :key="item.key" class="oobe-config-row">
            <v-icon class="oobe-config-icon" color="primary" size="26"> {{ item.icon }} </v-icon>
            <div class="oobe-config-main">
              <div class="oobe-config-title">{{ item.title }}</div>
              <div class="oobe-config-desc">{{ item.desc }}</div>
            </div>
            <v-btn
              class="oobe-config-btn"
              size="small"
              variant="tonal"
              @click="openConfigDialog(item.dialog)"
            >
              去设置
            </v-btn>
          </div>
        </div>

        <!-- 主题设置 -->
        <div class="oobe-theme">
          <div class="oobe-config-title mb-2">主题设置</div>
          <div class="d-flex flex-wrap ga-2">
            <v-btn
              :color="theme === 'classic' ? 'primary' : undefined"
              :variant="theme === 'classic' ? 'flat' : 'tonal'"
              prepend-icon="mdi-book-open-page-variant"
              @click="selectTheme('classic')"
            >
              经典
            </v-btn>
            <v-btn
              :color="theme === 'liquid' ? 'primary' : undefined"
              :variant="theme === 'liquid' ? 'flat' : 'tonal'"
              prepend-icon="mdi-liquid-spot"
              @click="selectTheme('liquid')"
            >
              Liquid Glass
            </v-btn>
          </div>
        </div>

        <!-- 班级起名（本地模式） -->
        <div v-if="storage !== 'kv'" class="oobe-classname">
          <div class="oobe-config-title mb-2">班级起名</div>
          <v-text-field
            v-model="className"
            density="comfortable"
            hide-details
            label="班级名称"
            placeholder="例如：高三八班"
            prepend-inner-icon="mdi-account-group"
            variant="outlined"
            @blur="saveClassName"
          />
        </div>

        <!-- 课程表设置 -->
        <div class="oobe-timetable-row">
          <div class="oobe-config-row">
            <v-icon class="oobe-config-icon" color="primary" size="26"> mdi-calendar-clock </v-icon>
            <div class="oobe-config-main">
              <div class="oobe-config-title">课程表设置</div>
              <div class="oobe-config-desc">导入或编辑课程表，顶部浮窗会显示当前课程与倒计时。</div>
            </div>
            <v-btn class="oobe-config-btn" size="small" variant="tonal" @click="openConfigDialog('timetable')">
              去设置
            </v-btn>
          </div>
        </div>
      </v-card-text>

      <v-card-actions class="oobe-actions px-6 pb-4">
        <v-btn v-if="step > 1" variant="text" prepend-icon="mdi-chevron-left" @click="goPrev">
          上一步
        </v-btn>
        <v-btn variant="text" @click="skipAll"> 跳过向导 </v-btn>
        <v-spacer />
        <v-btn v-if="step === 1" color="primary" variant="flat" @click="step = 2"> 下一步 </v-btn>
        <v-btn v-else-if="step === 4" color="primary" variant="flat" @click="finish"> 完成 </v-btn>
      </v-card-actions>
    </v-card>

    <!-- 认证码登录 -->
    <v-dialog v-model="showDeviceAuthDialog" eager max-width="520">
      <DeviceAuthDialog
        :preconfig="deviceAuthPreconfig"
        :show-cancel="true"
        @cancel="showDeviceAuthDialog = false"
        @success="handleAuthSuccess"
      />
    </v-dialog>

    <!-- token 登录 -->
    <v-dialog v-model="showTokenDialog" max-width="520">
      <TokenInputDialog
        :show-cancel="true"
        @cancel="showTokenDialog = false"
        @success="handleTokenSuccess"
      />
    </v-dialog>

    <!-- 分享登录 -->
    <v-dialog v-model="showShareDialog" max-width="560">
      <v-card rounded="xl">
        <v-card-title class="d-flex align-center">
          <v-icon class="mr-2" color="info"> mdi-share-variant </v-icon>
          分享登录
        </v-card-title>
        <v-card-text>
          <p class="text-body-2 text-medium-emphasis mb-4">
            粘贴同学发来的分享链接或命名空间，以只读方式查看对方的作业。
          </p>
          <v-text-field
            v-model="shareCode"
            density="comfortable"
            hide-details
            label="分享链接或命名空间"
            placeholder="https://.../share/xxxxx"
            prepend-inner-icon="mdi-link-variant"
            variant="outlined"
          />
        </v-card-text>
        <v-card-actions class="px-6 pb-5">
          <v-btn variant="text" @click="showShareDialog = false"> 取消 </v-btn>
          <v-spacer />
          <v-btn
            color="primary"
            :disabled="!shareCode.trim()"
            variant="flat"
            prepend-icon="mdi-open-in-new"
            @click="confirmShareLogin"
          >
            打开分享
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 配置项弹窗 -->
    <v-dialog v-model="configDialog" class="oobe-config-dialog" max-width="1100" scrollable>
      <v-card rounded="xl">
        <v-card-title class="d-flex align-center">
          <v-icon class="mr-2" color="primary"> {{ configDialogIcon }} </v-icon>
          {{ configDialogTitle }}
          <v-spacer />
          <v-btn icon="mdi-close" variant="text" @click="configDialog = false" />
        </v-card-title>
        <v-card-text class="oobe-config-dialog-body">
          <SubjectManagementCard v-if="configDialog === 'subject'" />
          <SubjectManagementCard v-else-if="configDialog === 'representative'" />
          <HomeworkTemplateCard v-else-if="configDialog === 'books'" />
          <TimetableSettingsCard v-else-if="configDialog === 'timetable'" />
        </v-card-text>
        <v-card-actions class="px-6 pb-4">
          <v-btn variant="text" @click="configDialog = false"> 完成 </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script>
import { getSetting, setSetting } from '@/utils/settings'
import { defineAsyncComponent } from 'vue'
import DeviceAuthDialog from '@/components/auth/DeviceAuthDialog.vue'
import TokenInputDialog from '@/components/auth/TokenInputDialog.vue'

const SubjectManagementCard = defineAsyncComponent(
  () => import('@/components/settings/cards/SubjectManagementCard.vue'),
)
const HomeworkTemplateCard = defineAsyncComponent(
  () => import('@/components/settings/cards/HomeworkTemplateCard.vue'),
)
const TimetableSettingsCard = defineAsyncComponent(
  () => import('@/components/settings/cards/TimetableSettingsCard.vue'),
)

export const OOBE_DONE_KEY = 'classworks-oobe-completed-v1'

export default {
  name: 'OobeWizard',
  components: {
    DeviceAuthDialog,
    TokenInputDialog,
    SubjectManagementCard,
    HomeworkTemplateCard,
    TimetableSettingsCard,
  },
  emits: ['done'],
  data() {
    return {
      step: 1,
      totalSteps: 4,
      storage: '',
      className: getSetting('server.classNumber') || '',
      theme: getSetting('theme.style') || 'classic',
      shareCode: '',
      showDeviceAuthDialog: false,
      showTokenDialog: false,
      showShareDialog: false,
      configDialog: '',
    }
  },
  computed: {
    deviceAuthPreconfig() {
      return { namespace: '', password: '', autoExecute: false }
    },
    configItems() {
      return [
        {
          key: 'subject',
          title: '添加科目',
          desc: '列出这个班级要显示的科目，决定首页卡片的顺序。',
          icon: 'mdi-book-multiple',
          action: 'dialog',
          dialog: 'subject',
        },
        {
          key: 'books',
          title: '作业本',
          desc: '为每个科目添加作业本名称（原来是「模板」）。',
          icon: 'mdi-book-edit',
          action: 'dialog',
          dialog: 'books',
        },
        {
          key: 'representative',
          title: '课代表与操作',
          desc: '在科目列表里点星标设置课代表，写作业时可一键署名。',
          icon: 'mdi-account-star',
          action: 'dialog',
          dialog: 'representative',
        },
      ]
    },
    configDialogTitle() {
      const map = {
        subject: '添加科目',
        books: '作业本',
        representative: '课代表与操作',
        timetable: '课程表设置',
      }
      return map[this.configDialog] || ''
    },
    configDialogIcon() {
      const map = {
        subject: 'mdi-book-multiple',
        books: 'mdi-book-edit',
        representative: 'mdi-account-star',
        timetable: 'mdi-calendar-clock',
      }
      return map[this.configDialog] || 'mdi-cog'
    },
    authDomain() {
      return getSetting('server.authDomain') || 'https://kv.houlang.cloud'
    },
  },
  methods: {
    chooseCloud() {
      this.storage = 'kv'
      this.step = 3
    },
    chooseLocal() {
      this.storage = 'local'
      this.step = 4
    },
    registerKvAccount() {
      window.open(this.authDomain, '_blank', 'noopener')
    },
    openDeviceAuth() {
      this.showDeviceAuthDialog = true
    },
    openShareLogin() {
      this.shareCode = ''
      this.showShareDialog = true
    },
    confirmShareLogin() {
      let value = String(this.shareCode || '').trim()
      const matched = value.match(/\/share\/([^/?#]+)/)
      if (matched) value = matched[1]
      value = decodeURIComponent(value.replace(/\/+$/, ''))
      if (!value) return
      this.showShareDialog = false
      this.markDone()
      window.location.href = `/share/${encodeURIComponent(value)}`
    },
    handleAuthSuccess() {
      this.showDeviceAuthDialog = false
      this.storage = 'kv'
      this.step = 4
    },
    handleTokenSuccess() {
      this.showTokenDialog = false
      this.storage = 'kv'
      this.step = 4
    },
    openConfigDialog(name) {
      this.configDialog = name
    },
    selectTheme(value) {
      this.theme = value
      setSetting('theme.style', value)
    },
    saveClassName() {
      const value = String(this.className || '').trim()
      if (!value) return
      setSetting('server.classNumber', value)
    },
    goPrev() {
      if (this.step === 4) {
        this.step = this.storage === 'kv' ? 3 : 2
        return
      }
      this.step = Math.max(1, this.step - 1)
    },
    markDone() {
      try {
        localStorage.setItem(OOBE_DONE_KEY, '1')
      } catch {
        /* ignore */
      }
    },
    applyPersonalization() {
      setSetting('theme.style', this.theme)
      if (this.storage === 'local') {
        this.saveClassName()
        setSetting('server.provider', 'kv-local')
      }
    },
    skipAll() {
      this.applyPersonalization()
      this.markDone()
      this.$emit('done')
    },
    finish() {
      const prevProvider = getSetting('server.provider')
      this.applyPersonalization()
      this.markDone()
      this.$emit('done')
      if (getSetting('server.provider') !== prevProvider) {
        window.location.reload()
      }
    },
  },
}
</script>

<style scoped>
.oobe-overlay {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(12, 18, 30, 0.55);
  backdrop-filter: blur(6px);
}

.oobe-card {
  width: 100%;
  max-width: 640px;
  max-height: calc(100vh - 40px);
  overflow-y: auto;
}

.oobe-body {
  padding: 28px 30px 12px !important;
}

.oobe-sub {
  max-width: 460px;
  margin: 0 auto;
  font-size: 13px;
  line-height: 1.7;
  opacity: 0.72;
}

.oobe-sub-left {
  max-width: none;
  margin: 6px 0 18px;
  text-align: left;
}

.oobe-title {
  margin-bottom: 20px;
  font-size: 1.45rem;
  font-weight: 700;
}

.oobe-big-options {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.oobe-big-btn {
  display: flex;
  align-items: center;
  gap: 18px;
  width: 100%;
  padding: 20px 22px;
  border: 1px solid rgba(128, 128, 128, 0.32);
  border-radius: 18px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.18s ease,
    background 0.18s ease,
    transform 0.18s ease;
}

.oobe-big-btn:hover {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.08);
  transform: translateY(-1px);
}

.oobe-big-btn:active {
  transform: translateY(0);
}

.oobe-big-icon {
  flex: none;
}

.oobe-big-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
}

.oobe-big-title {
  font-size: 1.2rem;
  font-weight: 700;
}

.oobe-big-desc {
  font-size: 0.82rem;
  line-height: 1.5;
  opacity: 0.7;
}

.oobe-big-arrow {
  flex: none;
  opacity: 0.45;
}

.oobe-small-btn {
  text-transform: none;
  opacity: 0.7;
}

.oobe-config-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.oobe-config-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border: 1px solid rgba(128, 128, 128, 0.2);
  border-radius: 14px;
}

.oobe-config-icon {
  flex: none;
}

.oobe-config-main {
  flex: 1;
  min-width: 0;
}

.oobe-config-title {
  font-size: 0.95rem;
  font-weight: 700;
}

.oobe-config-desc {
  margin-top: 2px;
  font-size: 0.76rem;
  line-height: 1.5;
  opacity: 0.68;
}

.oobe-config-btn {
  flex: none;
  text-transform: none;
}

.oobe-theme,
.oobe-classname,
.oobe-timetable-row {
  margin-top: 18px;
}

.oobe-actions {
  padding-top: 8px !important;
}

.oobe-config-dialog-body {
  background: transparent;
}
</style>
