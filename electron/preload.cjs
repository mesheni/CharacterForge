'use strict'
const { contextBridge, ipcRenderer } = require('electron')

const subscribe = (channel, callback) => {
  const listener = (_event, data) => callback(data)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

contextBridge.exposeInMainWorld('characterForge', {
  updates: {
    mode: () => ipcRenderer.invoke('updates:mode'),
    check: () => ipcRenderer.invoke('updates:check'),
    download: () => ipcRenderer.invoke('updates:download'),
    install: () => ipcRenderer.invoke('updates:install'),
    cancel: () => ipcRenderer.invoke('updates:cancel'),
    healthy: () => ipcRenderer.invoke('updates:healthy'),
    setAutoClose: value => ipcRenderer.send('updates:auto-close', Boolean(value)),
    onProgress: callback => subscribe('updates:progress', callback),
  },
})
