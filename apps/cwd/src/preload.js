const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('classworksDesktop', {
  isDesktop: true,
  channel: 'CWD-202612-Beta-2',
  getAppInfo: () => ipcRenderer.invoke('cwd:app-info'),
  openAbout: () => ipcRenderer.invoke('cwd:open-about'),
  checkUpdate: () => ipcRenderer.invoke('cwd:check-update'),
  reload: () => ipcRenderer.invoke('cwd:reload'),
  toggleFullscreen: () => ipcRenderer.invoke('cwd:toggle-fullscreen'),
  windowControl: (action) => ipcRenderer.invoke('cwd:window-control', action),
  openExternal: (url) => ipcRenderer.invoke('cwd:open-external', url),
})
