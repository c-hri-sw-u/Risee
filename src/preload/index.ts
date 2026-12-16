import { contextBridge, ipcRenderer } from 'electron'

if (!process.contextIsolated) {
  throw new Error('ContextIsolation must be enabled in the BrowserWindow')
}

try {
  contextBridge.exposeInMainWorld('electronAPI', {
    checkAccessibility: (prompt?: boolean) => ipcRenderer.invoke('check-accessibility', prompt),
    openAccessibilitySettings: () => ipcRenderer.invoke('open-accessibility-settings'),
    readClipboard: () => ipcRenderer.invoke('read-clipboard'),
    onQuickInputInit: (handler: (payload: { value: string; placeholder: string }) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: { value: string; placeholder: string }) =>
        handler(payload)
      ipcRenderer.removeAllListeners('quick-input:init')
      ipcRenderer.on('quick-input:init', listener)
      return () => ipcRenderer.off('quick-input:init', listener)
    },
    hideQuickInput: () => ipcRenderer.invoke('quick-input-hide'),
    updateQuickInputHeight: (height: number) => ipcRenderer.invoke('quick-input-update-height', height),
    setQuickInputPin: (pinned: boolean) => ipcRenderer.invoke('quick-input-set-pin', pinned),
    getLaunchAtLogin: () => ipcRenderer.invoke('get-launch-at-login'),
    setLaunchAtLogin: (enabled: boolean) => ipcRenderer.invoke('set-launch-at-login', enabled),
    openSettingsWindow: (subPath?: string) => ipcRenderer.invoke('open-settings-window', subPath),
    onNavigateTo: (callback: (path: string) => void) => {
      const listener = (_: any, path: string) => callback(path)
      ipcRenderer.on('navigate-to', listener)
      return () => ipcRenderer.off('navigate-to', listener)
    },
    openLoginWindow: () => ipcRenderer.invoke('open-login-window'),
    openHistoryWindow: () => ipcRenderer.invoke('open-history-window'),
    quitApp: () => ipcRenderer.invoke('quit-app'),
    minimizeSettingsWindow: () => ipcRenderer.invoke('settings-window-minimize'),
    closeSettingsWindow: () => ipcRenderer.invoke('settings-window-close'),
    maximizeSettingsWindow: () => ipcRenderer.invoke('settings-window-maximize'),
    minimizeHistoryWindow: () => ipcRenderer.invoke('history-window-minimize'),
    closeHistoryWindow: () => ipcRenderer.invoke('history-window-close'),
    maximizeHistoryWindow: () => ipcRenderer.invoke('history-window-maximize'),
    updateReviewPanelHeight: (height: number) => ipcRenderer.invoke('review-panel-update-height', height),
    getReviewPanelDisplayWorkArea: (x: number, y: number) => ipcRenderer.invoke('review-panel-get-display-work-area', x, y),
    getReviewPanelPosition: () => ipcRenderer.invoke('review-panel-get-position'),
    setReviewPanelPosition: (x: number, y: number) => ipcRenderer.invoke('review-panel-set-position', x, y),
    setReviewPanelBounds: (x: number, y: number, width: number, height?: number) => ipcRenderer.invoke('review-panel-set-bounds', x, y, width, height),
    callLLM: (service: any, messages: any[]) => ipcRenderer.invoke('llm-request', service, messages),
    ttsRequest: (
      service: any,
      text: string,
      ttsConfig?: { languageCode: string; voiceName?: string }
    ) => ipcRenderer.invoke('tts-request', service, text, ttsConfig),
    store: {
      get: (key: string) => ipcRenderer.invoke('store-get', key),
      set: (key: string, value: any) => ipcRenderer.invoke('store-set', key, value),
      delete: (key: string) => ipcRenderer.invoke('store-delete', key),
      onUpdate: (callback: (key: string) => void) => {
        const listener = (_: any, key: string) => callback(key)
        ipcRenderer.on('store-updated', listener)
        ipcRenderer.on('store-updated', listener)
        return () => ipcRenderer.off('store-updated', listener)
      }
    },
    onDeepLink: (callback: (url: string) => void) => {
      const listener = (_event: any, url: string) => callback(url)
      ipcRenderer.on('deep-link', listener)
      return () => ipcRenderer.off('deep-link', listener)
    },
    sendNotification: (title: string, body: string) => {
      new Notification(title, { body })
    },
    openExternal: (url: string) => ipcRenderer.invoke('open-external', url)
  })
} catch (error) {
  console.error(error)
}
