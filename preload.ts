import { contextBridge, ipcRenderer } from 'electron'
import type { CleanerAPI, ScanProgress } from '../shared/model.js'

// Keep this module self-contained. Sandboxed preloads cannot require local modules.
const cleaner: CleanerAPI = {
  startup: () => ipcRenderer.invoke('cleaner:startup'),
  volumes: () => ipcRenderer.invoke('cleaner:volumes'),
  chooseFolder: () => ipcRenderer.invoke('cleaner:choose-folder'),
  savePreferences: (value) => ipcRenderer.invoke('cleaner:preferences', value),
  scan: (root) => ipcRenderer.invoke('cleaner:scan', root),
  inspectTemp: () => ipcRenderer.invoke('cleaner:inspect-temp'),
  cancel: () => ipcRenderer.invoke('cleaner:cancel'),
  reveal: (path) => ipcRenderer.invoke('cleaner:reveal', path),
  onProgress(listener) {
    const forward = (_event: Electron.IpcRendererEvent, progress: ScanProgress) => listener(progress)
    ipcRenderer.on('cleaner:progress', forward)
    return () => {
      ipcRenderer.removeListener('cleaner:progress', forward)
    }
  },
}

contextBridge.exposeInMainWorld('cleaner', cleaner)
