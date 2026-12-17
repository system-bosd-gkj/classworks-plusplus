const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('classworksDesktop', {
  isDesktop: true,
  channel: 'CDI-202612-Beta-1',
  getAppInfo: () => ipcRenderer.invoke('cdi:app-info'),
  openAbout: () => ipcRenderer.invoke('cdi:open-about'),
})
