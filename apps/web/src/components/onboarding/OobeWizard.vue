<template>
  <div class="oobe-overlay">
    <v-card class="oobe-card" elevation="16" rounded="xl">
      <v-progress-linear :model-value="(step / totalSteps) * 100" color="primary" height="6" />

      <!-- 步骤 1：欢迎 -->
      <v-card-text v-if="step === 1" class="oobe-body text-center">
        <v-icon class="mb-4" color="primary" size="76"> mdi-school-outline </v-icon>
        <h2 class="text-h4 font-weight-bold mb-3">欢迎使用 Classworks++</h2>
        <p class="text-body-1 text-medium-emphasis mb-6">
          适用于班级大屏的作业板小工具。接下来用几步完成基础设置，之后随时可以在设置中修改。
        </p>
        <div class="oobe-feature-row">
          <div class="oobe-feature">
            <v-icon color="primary" size="28"> mdi-clipboard-text-outline </v-icon>
            <div class="text-body-2 mt-1">作业看板</div>
          </div>
          <div class="oobe-feature">
            <v-icon color="primary" size="28"> mdi-calendar-clock </v-icon>
            <div class="text-body-2 mt-1">课程表浮窗</div>
          </div>
          <div class="oobe-feature">
            <v-icon color="primary" size="28"> mdi-cloud-sync </v-icon>
            <div class="text-body-2 mt-1">多设备同步</div>
          </div>
        </div>
      </v-card-text>

      <!-- 步骤 2：存储方案 -->
      <v-card-text v-else-if="step === 2" class="oobe-body">
        <h3 class="text-h5 font-weight-bold mb-1">选择存储方案</h3>
        <p class="text-body-2 text-medium-emphasis mb-4">不同方案可以随时切换，之后也能在设置里重新配置。</p>
        <div class="oobe-options">
          <v-card
            v-for="option in storageOptions"
            :key="option.value"
            :class="['oobe-option', { 'oobe-option-active': storage === option.value }]"
            border
            rounded="lg"
            @click="storage = option.value"
          >
            <div class="d-flex align-center">
              <v-icon class="mr-3" color="primary" size="30"> {{ option.icon }} </v-icon>
              <div>
                <div class="text-subtitle-1 font-weight-bold">{{ option.title }}</div>
                <div class="text-caption text-medium-emphasis">{{ option.desc }}</div>
              </div>
            </div>
          </v-card>
        </div>
      </v-card-text>

      <!-- 步骤 3：个性化（可跳过） -->
      <v-card-text v-else-if="step === 3" class="oobe-body">
        <h3 class="text-h5 font-weight-bold mb-1">个性化</h3>
        <p class="text-body-2 text-medium-emphasis mb-4">
          这些选项都可以跳过，并在「设置」中随时调整。
        </p>

        <div class="text-subtitle-2 mb-2">主题</div>
        <v-btn-toggle v-model="theme" class="mb-4" color="primary" divided mandatory variant="outlined">
          <v-btn value="classic" prepend-icon="mdi-book-open-page-variant"> 经典 </v-btn>
          <v-btn value="liquid" prepend-icon="mdi-liquid-spot"> Liquid Glass </v-btn>
        </v-btn-toggle>

        <v-switch
          v-model="timetableOn"
          color="primary"
          density="compact"
          hide-details
          label="显示顶部课程表浮窗（含天气与倒计时）"
        />
        <v-switch
          v-model="hitokotoOn"
          color="primary"
          density="compact"
          hide-details
          label="显示一言卡片（手写字体）"
        />

        <v-alert class="mt-4" density="compact" type="info" variant="tonal">
          课程表、课代表与背景图片可以在「设置」中配置，不影响现在继续。
        </v-alert>
      </v-card-text>

      <!-- 步骤 4：按存储方案完成配置 -->
      <v-card-text v-else-if="step === 4" class="oobe-body">
        <template v-if="storage === 'kv'">
          <h3 class="text-h5 font-weight-bold mb-1">连接 Classworks KV</h3>
          <p class="text-body-2 text-medium-emphasis mb-4">
            输入命名空间与认证码即可登录；没有账号可以先去注册。
          </p>
          <v-text-field
            v-model="namespace"
            density="comfortable"
            label="命名空间（Namespace）"
            placeholder="例如 class-3-2"
            prepend-inner-icon="mdi-database"
            variant="outlined"
          />
          <v-text-field
            v-model="authCode"
            density="comfortable"
            label="认证码 / 密码"
            prepend-inner-icon="mdi-key"
            type="password"
            variant="outlined"
          />
          <div class="d-flex flex-wrap ga-2 mt-2">
            <v-btn color="primary" prepend-icon="mdi-login" variant="flat" @click="openDeviceAuth">
              登录 / 注册
            </v-btn>
            <v-btn prepend-icon="mdi-key-chain" variant="tonal" @click="showTokenDialog = true">
              直接输入 Token
            </v-btn>
          </div>
          <v-alert class="mt-4" density="compact" type="info" variant="tonal">
            也可以稍后在首页的授权界面完成配置，本次直接跳过。
          </v-alert>
        </template>

        <template v-else-if="storage === 'local'">
          <h3 class="text-h5 font-weight-bold mb-1">本地模式</h3>
          <p class="text-body-2 text-medium-emphasis mb-4">
            数据只保存在这台设备的浏览器中，不需要网络与账号，适合单屏使用。
          </p>
          <v-alert density="compact" type="warning" variant="tonal">
            本地模式下换设备、清理浏览器数据都会丢失作业，建议定期在设置中导出备份。
          </v-alert>
        </template>

        <template v-else>
          <h3 class="text-h5 font-weight-bold mb-1">打开分享</h3>
          <p class="text-body-2 text-medium-emphasis mb-4">
            粘贴他人分享的作业板链接或分享码，以只读方式查看。
          </p>
          <v-text-field
            v-model="shareCode"
            density="comfortable"
            label="分享链接或分享码"
            placeholder="https://.../share/xxxxx"
            prepend-inner-icon="mdi-share-variant"
            variant="outlined"
          />
          <v-btn color="primary" prepend-icon="mdi-open-in-new" variant="flat" @click="openShare">
            打开分享
          </v-btn>
        </template>
      </v-card-text>

      <!-- 步骤 5：主界面功能引导 -->
      <v-card-text v-else-if="step === 5" class="oobe-body">
        <h3 class="text-h5 font-weight-bold mb-1">主界面能做什么</h3>
        <p class="text-body-2 text-medium-emphasis mb-4">几个最常用的入口，记住这几个就够用了。</p>
        <div v-for="tip in tips" :key="tip.title" class="oobe-tip">
          <v-icon class="mr-3" color="primary" size="26"> {{ tip.icon }} </v-icon>
          <div>
            <div class="text-subtitle-2 font-weight-bold">{{ tip.title }}</div>
            <div class="text-caption text-medium-emphasis">{{ tip.desc }}</div>
          </div>
        </div>
      </v-card-text>

      <!-- 步骤 6：安装与权限 -->
      <v-card-text v-else class="oobe-body">
        <h3 class="text-h5 font-weight-bold mb-1">安装与权限</h3>
        <p class="text-body-2 text-medium-emphasis mb-4">全部可选，不授权也能正常使用作业板。</p>

        <v-card class="oobe-action" border rounded="lg">
          <div class="d-flex align-center">
            <v-icon class="mr-3" color="primary" size="28"> mdi-cellphone-arrow-down </v-icon>
            <div class="flex-grow-1">
              <div class="text-subtitle-2 font-weight-bold">安装到桌面 / 主屏幕</div>
              <div class="text-caption text-medium-emphasis">{{ pwaStatus }}</div>
            </div>
            <v-btn size="small" variant="tonal" @click="installPwa">安装</v-btn>
          </div>
        </v-card>

        <v-card class="oobe-action" border rounded="lg">
          <div class="d-flex align-center">
            <v-icon class="mr-3" color="primary" size="28"> mdi-bell-outline </v-icon>
            <div class="flex-grow-1">
              <div class="text-subtitle-2 font-weight-bold">通知权限</div>
              <div class="text-caption text-medium-emphasis">{{ notificationStatus }}</div>
            </div>
            <v-btn size="small" variant="tonal" @click="requestNotifications">授权</v-btn>
          </div>
        </v-card>

        <v-card class="oobe-action" border rounded="lg">
          <div class="d-flex align-center">
            <v-icon class="mr-3" color="primary" size="28"> mdi-map-marker-radius </v-icon>
            <div class="flex-grow-1">
              <div class="text-subtitle-2 font-weight-bold">位置权限（用于天气）</div>
              <div class="text-caption text-medium-emphasis">{{ locationStatus }}</div>
            </div>
            <v-btn size="small" variant="tonal" @click="requestLocation">授权</v-btn>
          </div>
        </v-card>
      </v-card-text>

      <v-card-actions class="px-6 pb-4">
        <v-btn v-if="step > 1" variant="text" prepend-icon="mdi-chevron-left" @click="step--">
          上一步
        </v-btn>
        <v-btn variant="text" @click="skipAll">跳过引导</v-btn>
        <v-spacer />
        <v-btn v-if="step === 2 && storage === 'share'" color="primary" variant="flat" @click="openShare">
          打开分享
        </v-btn>
        <v-btn v-else-if="step < totalSteps" color="primary" variant="flat" @click="step++">
          下一步
        </v-btn>
        <v-btn v-else color="primary" variant="flat" @click="finish">完成</v-btn>
      </v-card-actions>
    </v-card>

    <v-dialog v-model="showDeviceAuthDialog" eager max-width="500">
      <DeviceAuthDialog
        :preconfig="deviceAuthPreconfig"
        :show-cancel="true"
        @cancel="showDeviceAuthDialog = false"
        @success="handleAuthSuccess"
      />
    </v-dialog>

    <v-dialog v-model="showTokenDialog" max-width="500">
      <TokenInputDialog :show-cancel="true" @cancel="showTokenDialog = false" @success="handleTokenSuccess" />
    </v-dialog>
  </div>
</template>

<script>
import { getSetting, setSetting } from '@/utils/settings'
import DeviceAuthDialog from '@/components/auth/DeviceAuthDialog.vue'
import TokenInputDialog from '@/components/auth/TokenInputDialog.vue'

export const OOBE_DONE_KEY = 'classworks-oobe-completed-v1'

export default {
  name: 'OobeWizard',
  components: { DeviceAuthDialog, TokenInputDialog },
  emits: ['done'],
  data() {
    return {
      step: 1,
      totalSteps: 6,
      storage: 'kv',
      namespace: '',
      authCode: '',
      shareCode: '',
      theme: getSetting('theme.style') || 'classic',
      timetableOn: getSetting('timetable.enabled') !== false,
      hitokotoOn: getSetting('hitokoto.enabled') !== false,
      showDeviceAuthDialog: false,
      showTokenDialog: false,
      pwaStatus: '尚未安装',
      notificationStatus: '未授权',
      locationStatus: '未授权',
      storageOptions: [
        { value: 'kv', title: 'Classworks KV 云同步', icon: 'mdi-cloud-check', desc: '多设备共享数据，推荐' },
        { value: 'local', title: '本地模式', icon: 'mdi-laptop', desc: '数据只存在本机浏览器' },
        { value: 'share', title: '打开分享', icon: 'mdi-share-variant', desc: '只读查看他人分享的作业板' },
      ],
      tips: [
        {
          icon: 'mdi-gesture-tap-hold',
          title: '作业卡片右键 / 长按',
          desc: '打开菜单：管理卡片、作业历史记录（本地回收站）、删除此卡片。',
        },
        {
          icon: 'mdi-dock-bottom',
          title: '底部常用按钮',
          desc: '按使用频率排序，最多显示 4 个常用操作，其余收在「更多」里。',
        },
        {
          icon: 'mdi-calendar-clock',
          title: '顶部课表浮窗',
          desc: '显示当前课程、天气与期末 / 高考倒计时，点击天气可看降雨概率与持续时长。',
        },
        {
          icon: 'mdi-magnify',
          title: '设置搜索',
          desc: '设置页右上角可以直接搜索设置项，快速定位到对应分类。',
        },
      ],
    }
  },
  computed: {
    deviceAuthPreconfig() {
      return {
        namespace: String(this.namespace || '').trim(),
        password: String(this.authCode || '').trim(),
        autoExecute: false,
      }
    },
  },
  async mounted() {
    if (window.deferredPwaPrompt) this.pwaStatus = '可以安装到桌面'
    window.addEventListener('pwa-prompt-ready', this.onPwaReady)
    window.addEventListener('pwa-installed', this.onPwaInstalled)
    if (typeof Notification !== 'undefined') {
      this.notificationStatus =
        Notification.permission === 'granted'
          ? '已授权'
          : Notification.permission === 'denied'
            ? '已被拒绝，需要在浏览器设置中修改'
            : '未授权'
    }
  },
  beforeUnmount() {
    window.removeEventListener('pwa-prompt-ready', this.onPwaReady)
    window.removeEventListener('pwa-installed', this.onPwaInstalled)
  },
  methods: {
    onPwaReady() {
      this.pwaStatus = '可以安装到桌面'
    },
    onPwaInstalled() {
      this.pwaStatus = '已安装'
    },
    async installPwa() {
      const prompt = window.deferredPwaPrompt
      if (!prompt) {
        this.pwaStatus = '当前浏览器不支持自动安装，可在浏览器菜单选择「添加到主屏幕」'
        return
      }
      prompt.prompt()
      try {
        const choice = await prompt.userChoice
        this.pwaStatus = choice?.outcome === 'accepted' ? '已开始安装' : '已取消安装'
      } catch {
        this.pwaStatus = '安装未完成'
      }
      window.deferredPwaPrompt = null
    },
    async requestNotifications() {
      if (typeof Notification === 'undefined') {
        this.notificationStatus = '当前浏览器不支持通知'
        return
      }
      try {
        const result = await Notification.requestPermission()
        this.notificationStatus =
          result === 'granted' ? '已授权' : result === 'denied' ? '已被拒绝' : '未授权'
      } catch {
        this.notificationStatus = '授权失败'
      }
    },
    requestLocation() {
      if (!navigator.geolocation) {
        this.locationStatus = '当前浏览器不支持定位'
        return
      }
      navigator.geolocation.getCurrentPosition(
        () => {
          this.locationStatus = '已授权'
        },
        () => {
          this.locationStatus = '未授权或定位失败'
        },
        { timeout: 8000 },
      )
    },
    openDeviceAuth() {
      this.showDeviceAuthDialog = true
    },
    handleAuthSuccess() {
      this.showDeviceAuthDialog = false
      this.step = 5
    },
    handleTokenSuccess() {
      this.showTokenDialog = false
      this.step = 5
    },
    openShare() {
      let value = String(this.shareCode || '').trim()
      if (!value) {
        this.shareCode = ''
        return
      }
      const matched = value.match(/\/share\/([^/?#]+)/)
      if (matched) value = matched[1]
      value = decodeURIComponent(value.replace(/\/+$/, ''))
      if (!value) return
      this.markDone()
      window.location.href = `/share/${encodeURIComponent(value)}`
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
      setSetting('timetable.enabled', this.timetableOn)
      setSetting('hitokoto.enabled', this.hitokotoOn)
      if (this.storage === 'local') setSetting('server.provider', 'kv-local')
    },
    skipAll() {
      this.applyPersonalization()
      this.markDone()
      this.$emit('done')
    },
    finish() {
      this.applyPersonalization()
      this.markDone()
      this.$emit('done')
      if (this.storage === 'local' && getSetting('server.provider') !== 'kv-local') {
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
  max-width: 620px;
  max-height: calc(100vh - 40px);
  overflow-y: auto;
}

.oobe-body {
  padding: 26px 30px 8px !important;
}

.oobe-feature-row {
  display: flex;
  justify-content: center;
  gap: 40px;
}

.oobe-feature {
  text-align: center;
  opacity: 0.85;
}

.oobe-options {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.oobe-option {
  padding: 14px 16px;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background 0.2s ease;
}

.oobe-option-active {
  border-color: rgb(var(--v-theme-primary)) !important;
  background: rgba(var(--v-theme-primary), 0.08);
}

.oobe-tip {
  display: flex;
  align-items: flex-start;
  padding: 10px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.16);
}

.oobe-tip:last-child {
  border-bottom: none;
}

.oobe-action {
  padding: 12px 14px;
  margin-bottom: 10px;
}
</style>
