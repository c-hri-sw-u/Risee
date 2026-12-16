export interface ElectronAPI {
  checkAccessibility: (prompt?: boolean) => Promise<boolean>
  openAccessibilitySettings: () => Promise<void>
  readClipboard: () => Promise<string>
  onQuickInputInit: (
    handler: (payload: { value: string; placeholder: string }) => void
  ) => () => void
  hideQuickInput: () => Promise<void>
  updateQuickInputHeight: (height: number) => Promise<void>
  setQuickInputPin: (pinned: boolean) => Promise<void>
  getLaunchAtLogin: () => Promise<boolean>
  setLaunchAtLogin: (enabled: boolean) => Promise<boolean>
  openSettingsWindow: (subPath?: string) => Promise<void>
  onNavigateTo: (callback: (path: string) => void) => () => void
  openLoginWindow: () => Promise<void>
  openHistoryWindow: () => Promise<void>
  quitApp: () => Promise<void>
  minimizeSettingsWindow: () => Promise<void>
  closeSettingsWindow: () => Promise<void>
  maximizeSettingsWindow: () => Promise<void>
  minimizeHistoryWindow: () => Promise<void>
  closeHistoryWindow: () => Promise<void>
  maximizeHistoryWindow: () => Promise<void>
  updateReviewPanelHeight: (height: number) => Promise<void>
  getReviewPanelDisplayWorkArea: (x: number, y: number) => Promise<[number, number, number, number]>
  getReviewPanelPosition: () => Promise<[number, number]>
  setReviewPanelPosition: (x: number, y: number) => Promise<void>
  setReviewPanelBounds: (x: number, y: number, width: number, height?: number) => Promise<void>
  callLLM: (service: any, messages: any[]) => Promise<any>
  ttsRequest: (
    service: any,
    text: string,
    ttsConfig?: { languageCode: string; voiceName?: string }
  ) => Promise<any>
  store: {
    get: (key: string) => Promise<string | null>
    set: (key: string, value: string) => Promise<boolean>
    delete: (key: string) => Promise<boolean>
    onUpdate: (callback: (key: string) => void) => () => void
  }
  onDeepLink: (callback: (url: string) => void) => () => void
  sendNotification: (title: string, body: string) => void
  openExternal: (url: string) => Promise<void>
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
