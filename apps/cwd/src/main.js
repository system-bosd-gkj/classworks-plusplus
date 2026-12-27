const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  nativeImage,
  ipcMain,
  protocol,
  session,
  shell,
  dialog,
  powerSaveBlocker,
  screen,
} = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const https = require('node:https')
const { spawn } = require('node:child_process')

const APP_NAME = 'Classworks++'
const CHANNEL = 'CWD-202612-Beta-4'
const REMOTE_URL = 'https://classworksgong.pages.dev/'
const VERSION_URL = 'https://classworksgong.pages.dev/version.json'
const OFFICIAL_URL = 'https://classworksplus.pages.dev/'
const SCHEME = 'cwd'
const HOST = 'classworks'

// 打包后离线资源在 resources/web；开发态在 apps/cwd/web
const WEB_ROOT = app.isPackaged
  ? path.join(process.resourcesPath, 'web')
  : path.join(__dirname, '..', 'web')

const STATE_NAME = 'cwd-state.json'
const BOOTSTRAP_NAME = 'cwd-bootstrap.json'
const DEFAULT_USER_DATA = app.getPath('userData')
const BOOTSTRAP_PATH = path.join(DEFAULT_USER_DATA, BOOTSTRAP_NAME)

let cardWindows = []
let sidebarWindow = null
let pickerWindow = null

function applyBootstrapStorageDir() {
  try {
    if (!fs.existsSync(BOOTSTRAP_PATH)) return
    const config = JSON.parse(fs.readFileSync(BOOTSTRAP_PATH, 'utf8'))
    const dir = String(config?.storageDir || '').trim()
    if (!dir || dir === DEFAULT_USER_DATA) return
    fs.mkdirSync(dir, { recursive: true })
    app.setPath('userData', dir)
  } catch (error) {
    console.warn('[cwd] 读取存储位置失败，使用默认位置:', error.message)
  }
}

function saveBootstrapStorageDir(dir) {
  try {
    fs.mkdirSync(DEFAULT_USER_DATA, { recursive: true })
    if (!dir || dir === DEFAULT_USER_DATA) {
      if (fs.existsSync(BOOTSTRAP_PATH)) fs.unlinkSync(BOOTSTRAP_PATH)
      return
    }
    fs.writeFileSync(BOOTSTRAP_PATH, JSON.stringify({ storageDir: dir }, null, 2), 'utf8')
  } catch (error) {
    console.warn('[cwd] 保存存储位置失败:', error.message)
  }
}

// 自定义协议按扩展名给出 MIME（不带 charset，交给页面自身 meta 声明）
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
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
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.wasm': 'application/wasm',
}

let mainWindow = null
let aboutWindow = null
let splashWindow = null
let tray = null
let splashShownAt = 0
let sleepingBlockerId = null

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

function hasOfflineAssets() {
  return fs.existsSync(path.join(WEB_ROOT, 'index.html'))
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), STATE_NAME), 'utf8'))
  } catch {
    return {}
  }
}

function writeState(next) {
  try {
    fs.writeFileSync(
      path.join(app.getPath('userData'), STATE_NAME),
      JSON.stringify(next, null, 2),
      'utf8',
    )
  } catch {
    /* 忽略落盘失败，不影响使用 */
  }
}

/** 读取线上 index.html，取构建产物 hash 作为版本标识 */
function fetchRemoteBuildId() {  return new Promise((resolve) => {
    const url = `${REMOTE_URL}index.html?t=${Date.now()}`
    const req = https.get(
      url,
      { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' }, timeout: 8000 },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume()
          resolve(null)
          return
        }
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          body += chunk
        })
        res.on('end', () => {
          const matched = body.match(/assets\/index-([A-Za-z0-9_-]+)\.js/)
          resolve(matched ? matched[1] : null)
        })
      },
    )
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve(null))
  })
}

/** 拉取服务器上的版本清单（自动更新依据） */
function fetchJson(url, timeout = 6000) {
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { 'Cache-Control': 'no-store' }, timeout }, (res) => {
      if (res.statusCode !== 200) {
        res.resume()
        resolve(null)
        return
      }
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => {
        body += chunk
        if (body.length > 256 * 1024) req.destroy()
      })
      res.on('end', () => {
        try {
          resolve(JSON.parse(body))
        } catch {
          resolve(null)
        }
      })
    })
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve(null))
  })
}

/** 桌面端自身更新：比对服务器静态 version.json，提示下载最新安装包 */
async function checkAppUpdate(manual = false) {
  const payload = await fetchJson(`${VERSION_URL}?t=${Date.now()}`)
  const info = payload?.cwd || {}
  if (!info.version || !info.url) {
    if (manual) {
      dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: '检查桌面端更新',
        message: '暂时无法获取桌面端版本信息，请检查网络后重试。',
        buttons: ['好'],
      })
    }
    return { updated: false }
  }

  const state = readState()
  if (!manual && state.promptedCwdVersion === info.version) return { updated: false }
  writeState({ ...state, promptedCwdVersion: info.version })

  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: '发现新版本',
    message: `Classworks++ Desktop ${info.version} 已发布`,
    detail: info.notes || '包含若干优化与修复。',
    buttons: ['下载并安装', '稍后'],
    defaultId: 0,
    cancelId: 1,
  })
  if (response === 0) {
    try {
      await downloadAndInstallUpdate(info.url, info.version)
    } catch (error) {
      await dialog.showMessageBox(mainWindow, {
        type: 'error',
        title: '自动更新失败',
        message: '安装包下载或启动失败，已为你打开浏览器下载链接。',
        detail: error.message || '',
        buttons: ['好'],
      })
      shell.openExternal(info.url)
    }
  }
  return { updated: true, version: info.version }
}

/** 下载新安装包并静默启动 NSIS 安装 */
function downloadAndInstallUpdate(url, version, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      reject(new Error('重定向次数过多'))
      return
    }
    const req = https.get(url, { headers: { 'User-Agent': 'ClassworksPlusPlus-CWD' }, timeout: 60000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume()
        const next = new URL(res.headers.location, url).toString()
        downloadAndInstallUpdate(next, version, redirects + 1).then(resolve).catch(reject)
        return
      }
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`HTTP ${res.statusCode}`))
        return
      }
      const fileName = `ClassworksDesktop-Setup-${String(version || 'latest').replace(/[^\w.-]/g, '_')}.exe`
      const target = path.join(app.getPath('temp'), fileName)
      const file = fs.createWriteStream(target)
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setTitle(`正在下载更新 ${version || ''}...`)
      }
      res.pipe(file)
      file.on('finish', () => {
        file.close(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.setTitle(`${APP_NAME} Desktop ${CHANNEL}`)
          }
          try {
            const child = spawn(target, ['/S'], { detached: true, stdio: 'ignore' })
            child.unref()
            setTimeout(() => app.quit(), 600)
            resolve(target)
          } catch (error) {
            reject(error)
          }
        })
      })
      file.on('error', reject)
    })
    req.on('timeout', () => {
      req.destroy()
      reject(new Error('下载超时'))
    })
    req.on('error', reject)
  })
}

/** 清掉 HTTP 缓存与 Service Worker 缓存，保证和网页版发布保持一致 */
async function resetWebCaches() {
  const ses = session.defaultSession
  try {
    await ses.clearCache()
  } catch {
    /* ignore */
  }
  try {
    await ses.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] })
  } catch {
    /* ignore */
  }
}

function registerOfflineProtocol() {
  protocol.registerBufferProtocol(
    SCHEME,
    (request, callback) => {
      const url = new URL(request.url)
      let pathname = decodeURIComponent(url.pathname)
      if (pathname === '/' || pathname === '') pathname = '/index.html'

      let filePath = path.normalize(path.join(WEB_ROOT, pathname))
      if (!filePath.startsWith(WEB_ROOT + path.sep) && filePath !== WEB_ROOT) {
        callback({ error: -10 })
        return
      }
      // SPA 深链接：无扩展名且文件不存在时返回 index.html
      const exists = fs.existsSync(filePath) && fs.statSync(filePath).isFile()
      if (!exists) filePath = path.join(WEB_ROOT, 'index.html')

      try {
        callback({
          mimeType: MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
          data: fs.readFileSync(filePath),
        })
      } catch {
        callback({ error: -6 })
      }
    },
    (error) => {
      if (error) console.error('离线协议注册失败:', error)
    },
  )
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
    width: 100%; height: 100%; border-radius: 16px;
    background: rgba(30, 32, 38, 0.94);
    border: 1px solid rgba(255, 255, 255, 0.09);
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
    color: #f3f3f3; padding: 40px 44px;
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
    box-shadow: 0 6px 18px rgba(0, 103, 192, 0.4); margin-bottom: 20px;
  }
  h1 { font-size: 25px; font-weight: 600; margin: 0 0 6px; letter-spacing: 0.2px; }
  .channel { font-size: 13px; font-weight: 600; color: #4cc2ff; margin-bottom: 26px; }
  .bar { width: 100%; height: 3px; border-radius: 999px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
  .bar::after {
    content: ""; display: block; width: 38%; height: 100%; border-radius: 999px;
    background: #4cc2ff; animation: slide 1.15s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }
  @keyframes slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(365%); } }
  .hint { margin-top: 14px; font-size: 12px; color: rgba(255, 255, 255, 0.55); }
</style>
</head>
<body>
  <div class="surface">
    <div class="glow"></div>
    <div class="badge">C++</div>
    <h1>Classworks++</h1>
    <div class="channel">${CHANNEL}</div>
    <div class="bar"></div>
    <div class="hint">正在同步 Classworks++…</div>
  </div>
</body>
</html>`
}

function buildErrorHtml(reason) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'" />
<title>无法加载 Classworks++</title>
<style>
  html, body { margin: 0; height: 100%; }
  body {
    font-family: "Segoe UI Variable Display", "Segoe UI", "Microsoft YaHei UI", sans-serif;
    background: #f3f3f3; color: #1b1b1b;
    display: flex; align-items: center; justify-content: center; padding: 24px;
  }
  @media (prefers-color-scheme: dark) { body { background: #202020; color: #f3f3f3; } }
  .card { max-width: 480px; text-align: center; }
  h1 { font-size: 20px; margin: 0 0 12px; }
  p { font-size: 13px; line-height: 1.7; opacity: 0.75; margin: 0 0 8px; }
  .reason { margin: 14px 0 22px; font-size: 12px; opacity: 0.55; word-break: break-all; }
  button {
    height: 36px; padding: 0 22px; border-radius: 8px; cursor: pointer;
    border: 1px solid rgba(140, 140, 140, 0.35); background: transparent; color: inherit;
    font-family: inherit; font-size: 13px;
  }
  button.primary { background: #0067c0; border-color: #0067c0; color: #fff; margin-right: 10px; }
</style>
</head>
<body>
  <main class="card">
    <h1>暂时连不上 Classworks++ 服务器</h1>
    <p>请检查网络后重试；若已放置离线资源，也可以直接用离线模式打开。</p>
    <div class="reason">${reason || ''}</div>
    <button class="primary" onclick="location.href='${REMOTE_URL}'">重试</button>
    <button onclick="location.href='${SCHEME}://${HOST}/'">离线模式</button>
  </main>
</body>
</html>`
}

function buildAboutHtml() {
  const version = app.getVersion()
  const chrome = process.versions.chrome || '-'
  const electron = process.versions.electron || '-'
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'" />
<title>关于 Classworks++ Desktop</title>
<style>
  :root { --accent: #4cc2ff; --fg: #1b1b1b; --fg-soft: #5c5c5c; --card: rgba(255, 255, 255, 0.7); }
  @media (prefers-color-scheme: dark) {
    :root { --fg: #f3f3f3; --fg-soft: #b9b9b9; --card: rgba(255, 255, 255, 0.06); }
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body {
    font-family: "Segoe UI Variable Display", "Segoe UI", "Microsoft YaHei UI", sans-serif;
    color: var(--fg); background: #f3f3f3;
    display: flex; align-items: center; justify-content: center; padding: 28px;
  }
  @media (prefers-color-scheme: dark) { body { background: #202020; } }
  .card {
    width: 100%; max-width: 460px; padding: 28px 28px 22px; border-radius: 14px;
    background: var(--card); border: 1px solid rgba(140, 140, 140, 0.22);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
    backdrop-filter: blur(24px) saturate(140%);
  }
  .logo {
    width: 56px; height: 56px; border-radius: 12px;
    background: linear-gradient(135deg, #4cc2ff, #0067c0 70%);
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-weight: 700; font-size: 22px; letter-spacing: -0.5px;
    margin-bottom: 16px; box-shadow: 0 4px 12px rgba(0, 103, 192, 0.35);
  }
  h1 { font-size: 22px; font-weight: 600; margin: 0 0 4px; }
  .channel { color: var(--accent); font-size: 13px; font-weight: 600; margin-bottom: 18px; }
  .row { display: flex; justify-content: space-between; font-size: 13px; padding: 7px 0; border-bottom: 1px solid rgba(140,140,140,0.14); }
  .row span:first-child { color: var(--fg-soft); }
  .note { margin: 18px 0 0; font-size: 12px; line-height: 1.6; color: var(--fg-soft); }
  .close {
    margin-top: 22px; width: 100%; height: 34px; border-radius: 6px;
    border: 1px solid rgba(140,140,140,0.3); background: rgba(255,255,255,0.5);
    color: var(--fg); font-size: 13px; cursor: pointer; font-family: inherit;
  }
  @media (prefers-color-scheme: dark) { .close { background: rgba(255,255,255,0.08); } }
  .close:hover { border-color: var(--accent); }
</style>
</head>
<body>
  <main class="card">
    <div class="logo">C++</div>
    <h1>Classworks++ Desktop</h1>
    <div class="channel">${CHANNEL}</div>
    <div class="row"><span>程序版本</span><span>${version}</span></div>
    <div class="row"><span>发布通道</span><span>${CHANNEL}</span></div>
    <div class="row"><span>Electron</span><span>${electron}</span></div>
    <div class="row"><span>Chromium</span><span>${chrome}</span></div>
    <div class="row" style="border-bottom:none"><span>许可协议</span><span>AGPL-3.0-only</span></div>
    <p class="note">本项目替代原 Classworks++ Desktop Installer（CDI）。内容与 Classworks++ 网页版保持一致，每次启动都会检查线上版本并自动刷新缓存。</p>
    <button class="close" onclick="window.close()">关闭</button>
  </main>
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
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  splashWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(buildSplashHtml()))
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
  const wait = Math.max(0, 650 - (Date.now() - splashShownAt))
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
    title: `关于 Classworks++ Desktop ${CHANNEL}`,
    backgroundColor: '#202020',
    autoHideMenuBar: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  aboutWindow.setMenu(null)
  aboutWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(buildAboutHtml()))
  aboutWindow.on('closed', () => {
    aboutWindow = null
  })
}

function loadRemote() {
  if (!mainWindow) return
  mainWindow.loadURL(REMOTE_URL)
}

function loadOffline() {
  if (!mainWindow) return
  // 必须用根路径：/index.html 会让前端路由器匹配不到首页
  mainWindow.loadURL(`${SCHEME}://${HOST}/`)
}

function hideScrollbars(win) {
  if (!win || win.isDestroyed()) return
  win.webContents.on('dom-ready', () => {
    win.webContents
      .insertCSS(
        '::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}html{scrollbar-width:none!important;-ms-overflow-style:none!important}',
      )
      .catch(() => {})
  })
}

function applyWindowLayer(win, layer) {
  if (!win || win.isDestroyed()) return
  if (layer === 'top') {
    win.setAlwaysOnTop(true, 'floating')
    return
  }
  win.setAlwaysOnTop(false)
  if (layer === 'bottom' && process.platform === 'win32') {
    try {
      const buffer = win.getNativeWindowHandle()
      const hwnd =
        buffer.length >= 8 ? buffer.readBigUInt64LE(0).toString() : String(buffer.readUInt32LE(0))
      const script =
        'Add-Type -MemberDefinition \'[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);\' -Name U32 -Namespace Win32; ' +
        `[Win32.U32]::SetWindowPos([IntPtr]${hwnd}, [IntPtr]1, 0, 0, 0, 0, 3)`
      spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', script], {
        windowsHide: true,
      }).unref()
    } catch (error) {
      console.warn('[cwd] 置底失败:', error.message)
    }
  }
}

function createFloatingWindow({
  width,
  height,
  x,
  y,
  title,
  transparent = false,
  alwaysOnTop = false,
  opacity = 1,
  query = '',
}) {
  const win = new BrowserWindow({
    width,
    height,
    x,
    y,
    minWidth: 220,
    minHeight: 140,
    show: false,
    title: title || APP_NAME,
    frame: false,
    transparent,
    backgroundColor: transparent ? '#00000000' : '#202020',
    resizable: true,
    alwaysOnTop,
    hasShadow: !transparent,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: true,
    },
  })
  hideScrollbars(win)
  if (opacity && opacity < 1) win.setOpacity(Math.max(0.2, Math.min(1, Number(opacity) || 1)))
  if (alwaysOnTop) win.setAlwaysOnTop(true, 'floating')
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('did-fail-load', (_event, errorCode, _desc, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return
    if (hasOfflineAssets()) win.loadURL(`${SCHEME}://${HOST}/floating?${query}`)
  })
  if (process.env.CWD_FORCE_OFFLINE === '1' && hasOfflineAssets()) {
    win.loadURL(`${SCHEME}://${HOST}/floating?${query}`)
  } else {
    win.loadURL(`${REMOTE_URL}floating?${query}`)
  }
  return win
}

function closeCardWindows() {
  cardWindows.forEach((win) => {
    if (win && !win.isDestroyed()) win.close()
  })
  cardWindows = []
}

function openCardWindows(subjects = [], options = {}) {
  closeCardWindows()
  const list = Array.isArray(subjects) && subjects.length ? subjects : ['']
  const display = screen.getPrimaryDisplay().workArea
  const layer = options.layer || 'top'
  const opacity = Number(options.opacity) || 0.82
  const max = Math.min(list.length, 10)
  for (let i = 0; i < max; i++) {
    const raw = list[i]
    const subject = typeof raw === 'string' ? raw : raw?.name || ''
    const query = `view=cards${subject ? `&subject=${encodeURIComponent(subject)}` : ''}`
    const width = 340
    const height = 240
    const x = Math.min(display.x + display.width - width - 20, display.x + 24 + (i % 4) * 36)
    const y = Math.min(display.y + display.height - height - 20, display.y + 40 + Math.floor(i / 4) * 36)
    const win = createFloatingWindow({
      width,
      height,
      x,
      y,
      title: subject ? `${subject} - 作业` : '卡片视图',
      transparent: true,
      alwaysOnTop: layer === 'top',
      opacity,
      query,
    })
    applyWindowLayer(win, layer)
    cardWindows.push(win)
    win.on('closed', () => {
      cardWindows = cardWindows.filter((item) => item !== win)
    })
  }
  return cardWindows.length
}

function openSidebarWindow(options = {}) {
  if (sidebarWindow && !sidebarWindow.isDestroyed()) sidebarWindow.close()
  const display = screen.getPrimaryDisplay().workArea
  const width = 380
  const height = Math.min(820, Math.max(360, display.height - 80))
  const x = display.x + display.width - width - 20
  const y = display.y + 40
  const layer = options.layer || 'top'
  const win = createFloatingWindow({
    width,
    height,
    x,
    y,
    title: '边栏视图',
    transparent: true,
    alwaysOnTop: layer === 'top',
    opacity: Number(options.opacity) || 0.82,
    query: 'view=sidebar',
  })
  applyWindowLayer(win, layer)
  sidebarWindow = win
  win.on('closed', () => {
    sidebarWindow = null
  })
  return true
}

function openPickerWindow() {
  if (pickerWindow && !pickerWindow.isDestroyed()) {
    pickerWindow.show()
    pickerWindow.focus()
    return true
  }
  const win = createFloatingWindow({
    width: 560,
    height: 780,
    title: '随机点名',
    transparent: false,
    alwaysOnTop: true,
    opacity: 1,
    query: 'view=picker',
  })
  pickerWindow = win
  win.on('closed', () => {
    pickerWindow = null
    const state = readState()
    if (state.pickerWindowEnabled) writeState({ ...state, pickerWindowEnabled: false })
  })
  return true
}

function createWindow() {
  openSplash()
  const state = readState()
  const bounds = state.windowBounds || {}
  const forceOffline = process.env.CWD_FORCE_OFFLINE === '1' && hasOfflineAssets()

  mainWindow = new BrowserWindow({
    width: bounds.width || 1280,
    height: bounds.height || 820,
    x: bounds.x,
    y: bounds.y,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: `${APP_NAME} Desktop ${CHANNEL}`,
    backgroundColor: '#202020',
    autoHideMenuBar: true,
    // 隐藏系统标题栏，由网页顶栏充当标题栏并提供最小化 / 最大化 / 关闭
    frame: process.platform === 'darwin',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    icon: path.join(WEB_ROOT, 'pwa', 'image', 'pwa-512x512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: true,
    },
  })
  hideScrollbars(mainWindow)
  applyWindowLayer(mainWindow, state.windowLayer || 'normal')

  if (state.maximized) mainWindow.maximize()

  mainWindow.once('ready-to-show', () => {
    closeSplash()
    mainWindow.show()
  })

  mainWindow.webContents.on('did-finish-load', () => {
    console.log(`[cwd] 页面已加载: ${mainWindow?.webContents.getURL()}`)
  })

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return
    closeSplash()
    if (url.startsWith(REMOTE_URL) && hasOfflineAssets()) {
      loadOffline()
      return
    }
    if (mainWindow) {
      mainWindow.loadURL(
        'data:text/html;charset=utf-8,' +
          encodeURIComponent(buildErrorHtml(`${errorCode} ${errorDescription || ''}`)),
      )
    }
  })

  // 外部链接交给系统浏览器
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = url.startsWith(REMOTE_URL) || url.startsWith(`${SCHEME}://`)
    const localPreview = url.startsWith('http://localhost:')
    if (!allowed && !localPreview) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    }
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    if (input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen())
      event.preventDefault()
    }
    if (input.key === 'F12' && isDevMode()) {
      mainWindow.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return
    dialog
      .showMessageBox(mainWindow, {
        type: 'error',
        title: '页面进程已退出',
        message: `渲染进程异常退出（${details.reason}）。`,
        buttons: ['重新加载', '退出'],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        if (response === 0) mainWindow?.reload()
        else app.quit()
      })
  })

  mainWindow.on('close', () => {
    if (!mainWindow) return
    const boundsNow = mainWindow.getNormalBounds()
    writeState({
      ...readState(),
      windowBounds: boundsNow,
      maximized: mainWindow.isMaximized(),
    })
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (process.env.CWD_SMOKE) {
    mainWindow.webContents.on('console-message', (_event, level, message) => {
      console.log(`[cwd:console] ${message}`)
    })
  }

  if (forceOffline) loadOffline()
  else loadRemote()
  setupSmokeTest()
}

/** 自动冒烟：CWD_SMOKE=/path/shot.png 时截图并退出，用于打包前验证渲染 */
function setupSmokeTest() {
  const out = process.env.CWD_SMOKE
  if (!out || !mainWindow) return
  mainWindow.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const image = await mainWindow.webContents.capturePage()
        fs.writeFileSync(out, image.toPNG())
        const info = await mainWindow.webContents.executeJavaScript(
          `JSON.stringify({
            title: document.title,
            text: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 160),
            appChildren: document.querySelector('#app') ? document.querySelector('#app').children.length : -1,
            size: [window.innerWidth, window.innerHeight],
          })`,
        )
        console.log(`[cwd] smoke ok ${info} shot=${out}`)
      } catch (error) {
        console.error('[cwd] smoke failed:', error.message)
      }
      app.quit()
    }, 5000)
  })
}

function isDevMode() {
  return !app.isPackaged || process.env.CWD_DEV === '1'
}

function showMainWindow() {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function toggleFullscreen() {
  if (!mainWindow) return false
  mainWindow.setFullScreen(!mainWindow.isFullScreen())
  return mainWindow.isFullScreen()
}

function isAutoLaunchEnabled() {
  try {
    return app.getLoginItemSettings().openAtLogin
  } catch {
    return false
  }
}

function setAutoLaunch(enabled) {
  try {
    app.setLoginItemSettings({ openAtLogin: enabled })
    return true
  } catch {
    return false
  }
}

/** 托盘常驻：教室大屏被切走时可以快速拉回 */
function createTray() {
  try {
    const iconPath = path.join(WEB_ROOT, 'pwa', 'image', 'pwa-512x512.png')
    if (!fs.existsSync(iconPath)) return
    const image = nativeImage.createFromPath(iconPath)
    if (image.isEmpty()) return

    tray = new Tray(image.resize({ width: 20, height: 20 }))
    tray.setToolTip(`${APP_NAME} Desktop ${CHANNEL}`)
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '显示主界面', click: showMainWindow },
        { label: '全屏切换', click: toggleFullscreen },
        { label: '随机点名浮窗', click: () => openPickerWindow() },
        { label: '卡片视图', click: () => openCardWindows([], { layer: 'top' }) },
        { label: '边栏视图', click: () => openSidebarWindow({ layer: 'top' }) },
        { type: 'separator' },
        { label: '检查更新', click: () => checkForUpdates(true) },
        { type: 'separator' },
        { label: '退出', click: () => app.quit() },
      ]),
    )
    tray.on('double-click', showMainWindow)
  } catch (error) {
    // 部分 Linux 桌面没有托盘服务，降级为无托盘
    console.warn('[cwd] 托盘创建失败:', error.message)
  }
}

function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '重新加载', accelerator: 'CmdOrCtrl+R', click: () => mainWindow?.reload() },
        { label: '检查更新', click: () => checkForUpdates(true) },
        { label: '检查桌面端更新', click: () => checkAppUpdate(true) },
        {
          label: '离线模式（内置资源）',
          click: () => {
            if (hasOfflineAssets()) {
              loadOffline()
            } else {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: '离线模式',
                message: '当前安装包没有内置离线资源，请联网使用，或重新安装带离线资源的版本。',
                buttons: ['好'],
              })
            }
          },
        },
        {
          label: '开机自动启动',
          type: 'checkbox',
          checked: isAutoLaunchEnabled(),
          click: (item) => {
            if (!setAutoLaunch(item.checked)) item.checked = !item.checked
            buildMenu()
          },
        },
        { type: 'separator' },
        { label: '退出', accelerator: 'CmdOrCtrl+Q', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '视图',
      submenu: [
        {
          label: '全屏',
          accelerator: 'F11',
          click: () => mainWindow?.setFullScreen(!mainWindow.isFullScreen()),
        },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        ...(isDevMode()
          ? [
              { type: 'separator' },
              {
                label: '开发者工具',
                accelerator: 'F12',
                click: () => mainWindow?.webContents.toggleDevTools(),
              },
            ]
          : []),
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: '关于 Classworks++ Desktop', click: () => openAboutWindow(mainWindow) },
        { label: '打开官网', click: () => shell.openExternal(OFFICIAL_URL) },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/**
 * 启动与手动检查共用：线上构建 hash 变化时清缓存并重新加载
 * @param {boolean} manual 是否由用户手动触发（需要反馈结果）
 */
async function checkForUpdates(manual = false) {
  const remoteBuildId = await fetchRemoteBuildId()
  const state = readState()

  if (!remoteBuildId) {
    if (manual) {
      dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: '检查更新',
        message: '暂时无法连接线上版本信息，请检查网络。',
        buttons: ['好'],
      })
    }
    return { updated: false, buildId: state.buildId || null }
  }

  const changed = Boolean(state.buildId) && state.buildId !== remoteBuildId
  writeState({ ...state, buildId: remoteBuildId })

  if (changed) {
    await resetWebCaches()
    if (mainWindow) {
      const current = mainWindow.webContents.getURL()
      // 离线模式升级后回到线上；线上模式直接绕过缓存刷新
      if (current.startsWith(`${SCHEME}://`)) loadRemote()
      else mainWindow.webContents.reloadIgnoringCache()
    }
  }

  if (manual) {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '检查更新',
      message: changed
        ? `已同步到最新网页版（${remoteBuildId}）。`
        : `当前已是最新网页版${remoteBuildId ? `（${remoteBuildId}）` : ''}。`,
      buttons: ['好'],
    })
  }
  return { updated: changed, buildId: remoteBuildId }
}

function registerPermissions() {
  const ses = session.defaultSession
  const trusted = (url) => url.startsWith(REMOTE_URL) || url.startsWith(`${SCHEME}://`)
  const allowed = new Set([
    'media',
    'audioCapture',
    'videoCapture',
    'notifications',
    'geolocation',
    'clipboard-read',
    'clipboard-sanitized-write',
    'fullscreen',
    'background-sync',
    'persistent-storage',
    'idle-detection',
  ])

  // 噪音监测、天气定位、通知等能力按站点放行，避免教室大屏被静默拒绝
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const url = details?.requestingUrl || webContents?.getURL() || ''
    callback(trusted(url) && allowed.has(permission))
  })
  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return trusted(requestingOrigin || '') && allowed.has(permission)
  })
}

applyBootstrapStorageDir()

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.setAppUserModelId('com.classworks.plusplus.cwd')
  app.commandLine.appendSwitch('force-color-profile', 'srgb')
  app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512')

  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(async () => {
    registerOfflineProtocol()
    registerPermissions()
    buildMenu()

    ipcMain.handle('cwd:app-info', () => ({
      name: APP_NAME,
      channel: CHANNEL,
      version: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      platform: process.platform,
      remoteUrl: REMOTE_URL,
      offline: hasOfflineAssets(),
    }))
    ipcMain.handle('cwd:open-about', () => openAboutWindow(mainWindow))
    ipcMain.handle('cwd:check-update', () => checkForUpdates(true))
    ipcMain.handle('cwd:reload', () => mainWindow?.reload())
    ipcMain.handle('cwd:toggle-fullscreen', () => toggleFullscreen())
    ipcMain.handle('cwd:window-control', (_event, action) => {
      if (!mainWindow) return false
      if (action === 'minimize') mainWindow.minimize()
      else if (action === 'maximize') {
        if (mainWindow.isMaximized()) mainWindow.unmaximize()
        else mainWindow.maximize()
      } else if (action === 'close') mainWindow.close()
      return mainWindow.isMaximized()
    })
    ipcMain.handle('cwd:open-external', (_event, url) => {
      if (/^https?:\/\//i.test(String(url || ''))) return shell.openExternal(url)
      return null
    })
    ipcMain.handle('cwd:get-settings', () => {
      const state = readState()
      return {
        autoLaunch: isAutoLaunchEnabled(),
        windowLayer: state.windowLayer || 'normal',
        storageDir: app.getPath('userData'),
        pickerWindow: Boolean(pickerWindow && !pickerWindow.isDestroyed()),
      }
    })
    ipcMain.handle('cwd:set-auto-launch', (_event, enabled) => {
      const ok = setAutoLaunch(Boolean(enabled))
      if (ok) writeState({ ...readState(), autoLaunch: Boolean(enabled) })
      return ok
    })
    ipcMain.handle('cwd:set-window-layer', (_event, layer) => {
      const value = ['normal', 'top', 'bottom'].includes(layer) ? layer : 'normal'
      writeState({ ...readState(), windowLayer: value })
      applyWindowLayer(mainWindow, value)
      return true
    })
    ipcMain.handle('cwd:choose-storage-dir', async () => {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: '选择数据存储位置',
        properties: ['openDirectory', 'createDirectory'],
      })
      if (result.canceled || !result.filePaths?.[0]) return null
      const dir = result.filePaths[0]
      saveBootstrapStorageDir(dir)
      return { storageDir: dir, needRestart: dir !== app.getPath('userData') }
    })
    ipcMain.handle('cwd:open-storage-dir', () => shell.openPath(app.getPath('userData')))
    ipcMain.handle('cwd:relaunch', () => {
      app.relaunch()
      app.exit(0)
    })
    ipcMain.handle('cwd:set-picker-window', (_event, enabled) => {
      const value = Boolean(enabled)
      writeState({ ...readState(), pickerWindowEnabled: value })
      if (value) openPickerWindow()
      else if (pickerWindow && !pickerWindow.isDestroyed()) pickerWindow.close()
      return true
    })
    ipcMain.handle('cwd:open-card-view', (_event, payload = {}) => {
      return openCardWindows(payload.subjects || [], payload.options || {})
    })
    ipcMain.handle('cwd:open-sidebar-view', (_event, options = {}) => {
      return openSidebarWindow(options || {})
    })

    createWindow()
    createTray()
    const bootState = readState()
    if (bootState.pickerWindowEnabled) openPickerWindow()
    if (app.isPackaged) {
      setTimeout(() => {
        checkAppUpdate(false)
      }, 8000)
    }

    // 教室大屏长时间展示，阻止系统息屏
    try {
      sleepingBlockerId = powerSaveBlocker.start('prevent-display-sleep')
    } catch {
      /* 某些平台不支持，忽略 */
    }

    // 记住当前构建版本，下次启动对比线上，实现“随网页版更新”
    fetchRemoteBuildId().then((buildId) => {
      if (!buildId) return
      const state = readState()
      if (state.buildId === buildId) return
      const changed = Boolean(state.buildId)
      writeState({ ...state, buildId })
      if (changed && mainWindow) {
        resetWebCaches().then(() => {
          if (mainWindow) mainWindow.webContents.reloadIgnoringCache()
        })
      }
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  app.on('before-quit', () => {
    if (sleepingBlockerId !== null && powerSaveBlocker.isStarted(sleepingBlockerId)) {
      powerSaveBlocker.stop(sleepingBlockerId)
    }
  })
}
