/**
 * main.js
 *
 * 精简启动流水线：快速挂载 Vue app，重型依赖（Sentry/Clarity）异步加载
 */

// 核心插件（Vuetify / Router / Pinia）
import { registerPlugins } from '@/plugins'

// Components
import App from './App.vue'
import GlobalMessage from '@/components/GlobalMessage.vue'

// Composables
import { createApp } from 'vue'

import messageService from './utils/message'

const app = createApp(App)

registerPlugins(app)
app.use(messageService)

app.component('GlobalMessage', GlobalMessage)

// 判断是否处于回退模式。若本机记录的版本与当前运行的版本不一致，
// 说明用户已经通过旧版本的「恢复最新版本」回到新版，此时清除回退标记。
let rollbackMode = false
try {
  const rollbackVersion = localStorage.getItem('classworks-rollback-version') || ''
  const currentVersion = typeof __CW_VERSION__ !== 'undefined' ? __CW_VERSION__ : 'dev'
  if (rollbackVersion && rollbackVersion === currentVersion) {
    rollbackMode = true
  } else if (rollbackVersion) {
    localStorage.removeItem('classworks-rollback-version')
  }
} catch {
  /* ignore */
}

// 挂载 Vue app（首要目标：尽快渲染首屏）
app.mount('#app')

// PWA 自动更新：启动、回到前台和定时检查新版本，新 SW 接管后自动刷新
if (rollbackMode) {
  // 回退模式下禁止检查/接管最新版本，只清理可能残留的 sw.js
  navigator.serviceWorker?.getRegistrations?.().then((registrations) => {
    registrations.forEach((registration) => {
      const url = registration.active?.scriptURL || registration.installing?.scriptURL || ''
      if (!url.includes('rollback-sw.js')) registration.unregister()
    })
  })
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // 首次安装时由 SW 直接接管，不需要刷新
    if (!hadController) return
    const last = Number(sessionStorage.getItem('sw-reloaded-at') || 0)
    // 15 秒内只刷新一次，避免刷新循环
    if (Date.now() - last < 15000) return
    sessionStorage.setItem('sw-reloaded-at', String(Date.now()))
    window.location.reload()
  })

  const watchForUpdate = (registration) => {
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing
      if (!worker) return
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          worker.postMessage({ type: 'SKIP_WAITING' })
        }
      })
    })
  }

  const checkLatestSW = async () => {
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration) return
      watchForUpdate(registration)
      await registration.update()
      if (registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' })
      }
    } catch {
      /* 离线或更新失败时忽略 */
    }
  }

  window.addEventListener('load', checkLatestSW)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkLatestSW()
  })
  // 页面长期停留前台时，每 10 分钟检查一次
  window.setInterval(() => {
    if (document.visibilityState === 'visible') checkLatestSW()
  }, 10 * 60 * 1000)
}

// ====== 以下全部异步，不阻塞首屏渲染 ======

// 异步初始化 Sentry（延迟到首帧渲染完成后，防止 errorHandler 与渲染周期冲突）
// setTimeout(() => {
//  import('./utils/sentry').then(({ initSentry }) => {
//    const router = app.config.globalProperties.$router
//    initSentry(app, router)
//  }).catch((err) => {
//    console.warn('Sentry 初始化失败:', err)
//  })
//}, 1000)

// 异步加载 Clarity（在页面完全加载后）
const loadClarity = async () => {
  try {
    const { getVisitorId } = await import('./utils/visitorId')
    const Clarity = (await import('@microsoft/clarity')).default
    Clarity.init('rhp8uqoc3l')

    const visitorId = await getVisitorId()
    console.log('Visitor ID:', visitorId)
    Clarity.identify(visitorId)
    Clarity.setTag('fingerprintjs', visitorId)
  } catch (error) {
    console.warn('Clarity 加载或标识设置失败:', error)
  }
}

if (document.readyState === 'complete') {
  loadClarity()
} else {
  window.addEventListener('load', loadClarity, { once: true })
}
