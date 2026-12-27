const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('classworksDesktop', {
  isDesktop: true,
  channel: 'CWD-202612-Beta-4',
  getAppInfo: () => ipcRenderer.invoke('cwd:app-info'),
  openAbout: () => ipcRenderer.invoke('cwd:open-about'),
  checkUpdate: () => ipcRenderer.invoke('cwd:check-update'),
  reload: () => ipcRenderer.invoke('cwd:reload'),
  toggleFullscreen: () => ipcRenderer.invoke('cwd:toggle-fullscreen'),
  windowControl: (action) => ipcRenderer.invoke('cwd:window-control', action),
  openExternal: (url) => ipcRenderer.invoke('cwd:open-external', url),
  getDesktopSettings: () => ipcRenderer.invoke('cwd:get-settings'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('cwd:set-auto-launch', enabled),
  setWindowLayer: (layer) => ipcRenderer.invoke('cwd:set-window-layer', layer),
  chooseStorageDir: () => ipcRenderer.invoke('cwd:choose-storage-dir'),
  openStorageDir: () => ipcRenderer.invoke('cwd:open-storage-dir'),
  relaunch: () => ipcRenderer.invoke('cwd:relaunch'),
  setPickerWindow: (enabled) => ipcRenderer.invoke('cwd:set-picker-window', enabled),
  openCardView: (subjects, options) =>
    ipcRenderer.invoke('cwd:open-card-view', { subjects, options }),
  openSidebarView: (options) => ipcRenderer.invoke('cwd:open-sidebar-view', options),
})
