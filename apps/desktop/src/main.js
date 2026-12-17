const { app, BrowserWindow, Menu, ipcMain, protocol, net, shell, dialog } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')

const APP_NAME = 'Classworks++'
const CHANNEL = 'CDI-202612-Beta-1'
const WEB_ROOT = path.join(__dirname, '..', 'web')
const SCHEME = 'cdi'
const HOST = 'classworks'
const START_URL = `${SCHEME}://${HOST}/`
// 未携带离线 web/ 资源时回退到在线站点
const REMOTE_FALLBACK_URL = 'https://classworksgong.traesite.cn/'

// 必须在 ready 之前声明，才能让自定义协议拥有 https 同等的安全上下文能力
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.wasm': 'application/wasm',
}

let mainWindow = null
let aboutWindow = null
let splashWindow = null
let splashShownAt = 0

function registerScheme() {
  protocol.handle(SCHEME, (request) => {
    const url = new URL(request.url)
    let pathname = decodeURIComponent(url.pathname)
    if (pathname === '/' || pathname === '') pathname = '/index.html'

    let filePath = path.normalize(path.join(WEB_ROOT, pathname))
    // 目录穿越防护
    if (!filePath.startsWith(WEB_ROOT + path.sep) && filePath !== WEB_ROOT) {
      return new Response('Forbidden', { status: 403 })
    }

    // SPA 深链接回退：无扩展名且文件不存在时返回 index.html
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const indexPath = path.join(WEB_ROOT, 'index.html')
      if (!fs.existsSync(indexPath)) {
        return new Response('Web assets missing', { status: 404 })
      }
      filePath = indexPath
    }

    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
    return net.fetch(pathToFileURL(filePath).toString()).then(
      (res) => new Response(res.body, { status: 200, headers: { 'Content-Type': type } }),
      () => new Response('Not Found', { status: 404 }),
    )
  })
}

function buildAboutHtml() {
  const version = app.getVersion()
  const chrome = process.versions.chrome || '-'
  const electron = process.versions.electron || '-'
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:" />
<title>关于 Classworks++</title>
<style>
  :root {
    --accent: #4cc2ff;
    --fg: #1b1b1b;
    --fg-soft: #5c5c5c;
    --card: rgba(255, 255, 255, 0.7);
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --fg: #f3f3f3;
      --fg-soft: #b9b9b9;
      --card: rgba(255, 255, 255, 0.06);
    }
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body {
    font-family: "Segoe UI Variable Display", "Segoe UI", "Microsoft YaHei UI", sans-serif;
    color: var(--fg);
    background: #f3f3f3;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 28px;
  }
  @media (prefers-color-scheme: dark) {
    body { background: #202020; }
  }
  .card {
    width: 100%;
    max-width: 460px;
    padding: 28px 28px 22px;
    border-radius: 14px;
    background: var(--card);
    border: 1px solid rgba(140, 140, 140, 0.22);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
    backdrop-filter: blur(24px) saturate(140%);
  }
  .logo {
    width: 56px; height: 56px; border-radius: 12px;
    background: linear-gradient(135deg, #4cc2ff, #0067c0 70%);
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-weight: 700; font-size: 22px; letter-spacing: -0.5px;
    margin-bottom: 16px;
    box-shadow: 0 4px 12px rgba(0, 103, 192, 0.35);
  }
  h1 { font-size: 22px; font-weight: 600; margin: 0 0 4px; }
  .channel { color: var(--accent); font-size: 13px; font-weight: 600; margin-bottom: 18px; }
  .row { display: flex; justify-content: space-between; font-size: 13px; padding: 7px 0; border-bottom: 1px solid rgba(140,140,140,0.14); }
  .row span:first-child { color: var(--fg-soft); }
  .note { margin: 18px 0 0; font-size: 12px; line-height: 1.6; color: var(--fg-soft); }
  .close {
    margin-top: 22px; width: 100%; height: 34px;
    border-radius: 6px; border: 1px solid rgba(140,140,140,0.3);
    background: rgba(255,255,255,0.5); color: var(--fg);
    font-size: 13px; cursor: pointer; font-family: inherit;
  }
  @media (prefers-color-scheme: dark) {
    .close { background: rgba(255,255,255,0.08); }
  }
  .close:hover { border-color: var(--accent); }
</style>
</head>
<body>
  <main class="card">
    <div class="logo">C++</div>
    <h1>Classworks++</h1>
    <div class="channel">CDI ${CHANNEL}</div>
    <div class="row"><span>程序版本</span><span>${version}</span></div>
    <div class="row"><span>发布通道</span><span>${CHANNEL}</span></div>
    <div class="row"><span>Electron</span><span>${electron}</span></div>
    <div class="row"><span>Chromium</span><span>${chrome}</span></div>
    <div class="row" style="border-bottom:none"><span>许可协议</span><span>AGPL-3.0-only</span></div>
    <p class="note">本安装包为离线 U 盘版本，内置完整网页资源，无需联网即可使用。<br />桌面壳仅负责窗口与本地资源加载，作业数据仍保存在本机浏览器存储目录中。</p>
    <button class="close" onclick="window.close()">关闭</button>
  </main>
</body>
</html>`
}

function buildSplashHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'" />
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: transparent; overflow: hidden; }
  body {
    font-family: "Segoe UI Variable Display", "Segoe UI", "Microsoft YaHei UI", sans-serif;
    display: flex; align-items: center; justify-content: center;
    -webkit-app-region: drag;
  }
  .surface {
    width: 100%; height: 100%;
    border-radius: 16px;
    background: rgba(32, 32, 32, 0.92);
    border: 1px solid rgba(255, 255, 255, 0.09);
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
    color: #f3f3f3;
    padding: 40px 44px;
    display: flex; flex-direction: column; justify-content: center;
    position: relative; overflow: hidden;
  }
  .glow {
    position: absolute; width: 380px; height: 380px; border-radius: 50%;
    right: -140px; top: -160px;
    background: radial-gradient(circle, rgba(76, 194, 255, 0.28), transparent 68%);
    filter: blur(6px);
  }
  .badge {
    width: 54px; height: 54px; border-radius: 12px;
    background: linear-gradient(135deg, #4cc2ff, #0067c0 72%);
    display: flex; align-items: center; justify-content: center;
    font-weight: 700; font-size: 21px; letter-spacing: -0.5px; color: #fff;
    box-shadow: 0 6px 18px rgba(0, 103, 192, 0.4);
    margin-bottom: 20px;
  }
  h1 { font-size: 25px; font-weight: 600; margin: 0 0 6px; letter-spacing: 0.2px; }
  .channel { font-size: 13px; font-weight: 600; color: #4cc2ff; margin-bottom: 26px; }
  .bar {
    width: 100%; height: 3px; border-radius: 999px;
    background: rgba(255, 255, 255, 0.1); overflow: hidden;
  }
  .bar::after {
    content: ""; display: block; width: 38%; height: 100%;
    border-radius: 999px; background: #4cc2ff;
    animation: slide 1.15s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }
  @keyframes slide {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(365%); }
  }
  .hint { margin-top: 14px; font-size: 12px; color: rgba(255, 255, 255, 0.55); }
</style>
</head>
<body>
  <div class="surface">
    <div class="glow"></div>
    <div class="badge">C++</div>
    <h1>Classworks++</h1>
    <div class="channel">CDI ${CHANNEL}</div>
    <div class="bar"></div>
    <div class="hint">正在加载离线资源…</div>
  </div>
</body>
</html>`
}

function openSplash() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 300,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    hasShadow: true,
    backgroundColor: '#00000000',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  splashWindow.loadURL(
    'data:text/html;charset=utf-8,' + encodeURIComponent(buildSplashHtml()),
  )
  splashWindow.once('ready-to-show', () => {
    if (!splashWindow) return
    splashShownAt = Date.now()
    splashWindow.show()
  })
  splashWindow.on('closed', () => {
    splashWindow = null
  })
}

function closeSplash() {
  if (!splashWindow) return
  const elapsed = Date.now() - splashShownAt
  const wait = Math.max(0, 650 - elapsed)
  setTimeout(() => {
    if (!splashWindow) return
    splashWindow.destroy()
    splashWindow = null
  }, wait)
}

function openAboutWindow(parent) {
  if (aboutWindow) {
    aboutWindow.focus()
    return
  }
  aboutWindow = new BrowserWindow({
    parent,
    width: 520,
    height: 520,
    resizable: false,
    minimizable: false,
    maximizable: false,
    title: `关于 Classworks++ ${CHANNEL}`,
    backgroundColor: '#202020',
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  aboutWindow.setMenu(null)
  aboutWindow.loadURL(
    'data:text/html;charset=utf-8,' + encodeURIComponent(buildAboutHtml()),
  )
  aboutWindow.on('closed', () => {
    aboutWindow = null
  })
}

function createWindow() {
  openSplash()
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: `${APP_NAME} ${CHANNEL}`,
    backgroundColor: '#202020',
    autoHideMenuBar: true,
    icon: path.join(WEB_ROOT, 'pwa', 'image', 'pwa-512x512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      webgl: true,
    },
  })

  mainWindow.setMenu(null)

  mainWindow.once('ready-to-show', () => {
    closeSplash()
    mainWindow.show()
  })

  mainWindow.webContents.on('did-fail-load', () => {
    closeSplash()
  })

  // 外部链接交给系统浏览器，避免在应用窗口内被带走
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${SCHEME}://`)) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    }
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      mainWindow.webContents.toggleDevTools()
      event.preventDefault()
    }
    if (input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen())
      event.preventDefault()
    }
  })

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return
    dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: '页面进程已退出',
      message: `渲染进程异常退出（${details.reason}）。`,
      buttons: ['重新加载', '退出'],
      defaultId: 0,
      cancelId: 1,
    }).then(({ response }) => {
      if (response === 0) mainWindow.reload()
      else app.quit()
    })
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.loadURL(
    fs.existsSync(path.join(WEB_ROOT, 'index.html')) ? START_URL : REMOTE_FALLBACK_URL,
  )
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.setAppUserModelId('com.classworks.plusplus.cdi')
  app.commandLine.appendSwitch('force-color-profile', 'srgb')

  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    registerScheme()

    ipcMain.handle('cdi:app-info', () => ({
      name: APP_NAME,
      channel: CHANNEL,
      version: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
    }))

    ipcMain.handle('cdi:open-about', () => openAboutWindow(mainWindow))

    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
