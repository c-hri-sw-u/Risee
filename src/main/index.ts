import dotenv from 'dotenv'
import {
  app,
  shell,
  BrowserWindow,
  ipcMain,
  Tray,
  Menu,
  nativeImage,
  systemPreferences,
  clipboard,
  globalShortcut,
  screen
} from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
// import icon from '../../resources/icon.png?asset'
import trayIcon from '../../resources/iconTemplate.png?asset'
import { exec } from 'child_process'
import fs from 'fs'

let tray: Tray | null = null

let settingsWindow: BrowserWindow | null = null
let quickInputWindow: BrowserWindow | null = null
let reviewWindow: BrowserWindow | null = null
let historyWindow: BrowserWindow | null = null
let isQuickInputPinned = false

const getEnvPaths = (): string[] => {
  const candidates = new Set<string>()
  candidates.add(join(process.cwd(), '.env'))
  candidates.add(join(__dirname, '../../.env'))
  if (app.isReady()) {
    candidates.add(join(app.getAppPath(), '.env'))
    candidates.add(join(app.getPath('userData'), '.env'))
  }
  return Array.from(candidates)
}

const loadEnv = (): void => {
  for (const envPath of getEnvPaths()) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false })
    }
  }
}

loadEnv()

app.commandLine.appendSwitch('disable-pinch')

const lockZoom = (window: BrowserWindow): void => {
  const applyZoomLock = (): void => {
    window.webContents.setZoomFactor(1)
    window.webContents.setZoomLevel(0)
  }

  applyZoomLock()
  window.webContents.setVisualZoomLevelLimits(1, 1).catch(() => { })
  window.webContents.on('did-finish-load', applyZoomLock)
  window.webContents.on('zoom-changed', applyZoomLock)
  window.webContents.on('before-input-event', (event, input) => {
    if (
      (input.control || input.meta) &&
      (input.key === '+' || input.key === '-' || input.key === '=' || input.key === '0')
    ) {
      event.preventDefault()
      applyZoomLock()
    }
  })
}

// Hide dock icon (standard for menu bar apps)
if (process.platform === 'darwin') {
  app.dock?.hide()
}

if (is.dev) {
  app.commandLine.appendSwitch('no-sandbox')
  app.commandLine.appendSwitch('disable-gpu-sandbox')
  // Use appData (Application Support) for persistent dev storage instead of temp
  const userData = join(app.getPath('appData'), 'risee-electron-dev')
  app.setPath('userData', userData)
}



function createSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus()
    return
  }

  settingsWindow = new BrowserWindow({
    width: 800,
    height: 600,
    minWidth: 620,
    minHeight: 400,
    show: false,
    title: 'Settings - Risee',
    titleBarStyle: 'hidden', // Custom traffic lights
    trafficLightPosition: { x: -100, y: -100 }, // Hide native traffic lights
    transparent: true,
    frame: false, // Ensure full control over window frame
    hasShadow: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      devTools: !app.isPackaged
    }
  })

  lockZoom(settingsWindow)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    settingsWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/settings`)
  } else {
    settingsWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'settings' })
  }

  settingsWindow.on('ready-to-show', () => {
    settingsWindow?.show()

  })

  settingsWindow.on('closed', () => {
    settingsWindow = null

  })
}

function createQuickInputWindow(): void {
  if (quickInputWindow && !quickInputWindow.isDestroyed()) {
    return
  }

  quickInputWindow = new BrowserWindow({
    width: 546,
    height: 60, // Slightly larger for shadow
    show: false,
    frame: false,
    fullscreenable: false,
    resizable: false,
    transparent: true,
    hasShadow: false, // We use CSS shadow
    // vibrancy: 'menu', // Removed to avoid the gray background box
    visualEffectState: 'active',
    roundedCorners: false, // Let CSS handle rounded corners
    type: 'panel',
    alwaysOnTop: true,
    skipTaskbar: true,
    useContentSize: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      backgroundThrottling: false,
      devTools: !app.isPackaged
    }
  })

  lockZoom(quickInputWindow)

  quickInputWindow.on('blur', () => {
    console.log('[QuickInput] Blur event fired. Pinned:', isQuickInputPinned)
    if (!isQuickInputPinned) {
      console.log('[QuickInput] Not pinned, hiding window.')
      quickInputWindow?.hide()
    } else {
      console.log('[QuickInput] Pinned, keeping open.')
    }
  })

  quickInputWindow.on('focus', () => {
    console.log('[QuickInput] Focus event fired.')
  })

  // Load renderer route
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    quickInputWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/quick-input`)
  } else {
    quickInputWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'quick-input' })
  }
}

function createReviewWindow(): void {
  if (reviewWindow && !reviewWindow.isDestroyed()) {
    return
  }

  reviewWindow = new BrowserWindow({
    width: 200,
    height: 160,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    fullscreenable: false,
    roundedCorners: true,
    type: 'panel',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      backgroundThrottling: false,
      devTools: !app.isPackaged
    }
  })

  // Position Top-Rightish
  const primaryDisplay = screen.getPrimaryDisplay()
  const { width } = primaryDisplay.workAreaSize
  reviewWindow.setPosition(width - 520, 100)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    reviewWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/review-panel`)
  } else {
    reviewWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'review-panel' })
  }

  lockZoom(reviewWindow)

  reviewWindow.on('ready-to-show', () => {
    reviewWindow?.showInactive()
  })
}

function createHistoryWindow(): void {
  if (historyWindow && !historyWindow.isDestroyed()) {
    historyWindow.show()
    historyWindow.focus()
    return
  }

  historyWindow = new BrowserWindow({
    width: 494,
    height: 684,
    minWidth: 494,
    minHeight: 316,
    show: false,
    title: 'Risee',
    titleBarStyle: 'hidden', // Custom traffic lights/titlebar
    trafficLightPosition: { x: 12, y: 12 },
    // frame: false, // Commented out to rely on titleBarStyle: hidden for macOS unified look
    transparent: true,
    hasShadow: true,
    resizable: true,
    fullscreenable: false,
    roundedCorners: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      backgroundThrottling: false,
      devTools: !app.isPackaged
    }
  })

  const primaryDisplay = screen.getPrimaryDisplay()
  const { width } = primaryDisplay.workAreaSize
  historyWindow.setPosition(width - 600, 120)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    historyWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/history-panel`)
  } else {
    historyWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'history-panel' })
  }

  lockZoom(historyWindow)

  historyWindow.on('ready-to-show', () => {
    historyWindow?.show()
    historyWindow?.focus()
  })
}

function createTray(): void {
  // Create native image and resize it to standard menu bar size (16-22px height)
  let iconImage = nativeImage.createFromPath(trayIcon)
  iconImage = iconImage.resize({ height: 18, width: 18 })
  iconImage.setTemplateImage(true) // macOS dark mode support

  tray = new Tray(iconImage)

  tray.setToolTip('Risee')

  const contextMenu = Menu.buildFromTemplate([
    { label: '🕑 History', click: () => createHistoryWindow() },
    { label: '⚙️ Settings', click: () => createSettingsWindow() },
    { type: 'separator' },
    { label: '😢 Quit Risee', click: () => app.quit() }
  ])

  tray.setContextMenu(contextMenu)
  tray.setIgnoreDoubleClickEvents(true)
}



function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

async function tryCopySelection(): Promise<string | null> {
  if (process.platform !== 'darwin') return null

  // Check for accessibility permissions without prompting first
  if (!systemPreferences.isTrustedAccessibilityClient(false)) {
    console.warn('Accessibility permission missing. Cannot simulate Command+C.')
    return null
  }

  const originalText = clipboard.readText()

  try {
    // Use 'key code 8' (C) instead of keystroke "c" for better reliability
    // and ensure we are targeting System Events correctly
    const script = 'tell application "System Events" to key code 8 using {command down}'

    await new Promise<void>((resolve, reject) => {
      exec(`osascript -e '${script}'`, (error) => {
        if (error) reject(error)
        else resolve()
      })
    })

    // Poll for clipboard change (max 600ms)
    for (let i = 0; i < 30; i++) {
      const text = clipboard.readText()
      // If clipboard content changed, return the new text
      if (text !== originalText) {
        return text
      }
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  } catch (error) {
    console.error('Failed to copy selection:', error)
  }

  // If we reach here, it means either:
  // 1. Selection copy failed
  // 2. No text was selected
  // 3. Selected text was identical to clipboard content
  // In all cases, returning null lets the caller decide to use originalText
  return null
}

async function showQuickInputAtCursor(): Promise<void> {
  // Capture clipboard content BEFORE creating/showing any windows to avoid focus issues
  const currentClipboard = clipboard.readText()

  // Check config for auto-copy preference
  let autoCopy = true
  try {
    const storePath = app.getPath('userData')
    const configPath = join(storePath, 'risee-config-storage.json')
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf-8')
      const json = JSON.parse(raw)
      if (json?.state?.autoCopySelection === false) {
        autoCopy = false
      }
    }
  } catch (e) {
    console.error('Failed to read config for auto-copy:', e)
  }

  // 1. Try to get selected text first
  // This will try to copy new text. If successful, it returns the new text.
  // If null, it means we should probably use the current clipboard content.
  // If auto-copy is disabled, we show nothing (empty input).
  let textToShow = ''
  if (autoCopy) {
    const selectedText = await tryCopySelection()
    textToShow = selectedText !== null ? selectedText : currentClipboard
  }

  const initialText = (textToShow || '').trim()

  // Now create/show window
  createQuickInputWindow()
  if (!quickInputWindow) return

  // Position around cursor
  const cursor = screen.getCursorScreenPoint()
  const { width, height } = quickInputWindow.getBounds()
  const display = screen.getDisplayNearestPoint(cursor).workArea
  const x = clamp(cursor.x - Math.round(width / 2), display.x, display.x + display.width - width)
  const y = clamp(cursor.y - Math.round(height / 2), display.y, display.y + display.height - height)

  quickInputWindow.setPosition(x, y, false)

  // Ensure we send data whether it's a new window or reused one
  const sendData = (): void => {
    quickInputWindow?.webContents.send('quick-input:init', {
      value: initialText,
      placeholder: initialText ? '' : 'Input text and press Return'
    })
  }

  if (quickInputWindow.webContents.isLoading()) {
    quickInputWindow.webContents.once('did-finish-load', sendData)
  } else {
    sendData()
  }

  quickInputWindow.showInactive() // show without stealing focus aggressively
  quickInputWindow.focus()
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  loadEnv()
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.chriswu.risee')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // createWindow() // Legacy Home window removed in favor of native menu
  createTray()
  createReviewWindow()

  // IPC Handlers
  ipcMain.handle('check-accessibility', (_, prompt: boolean = false) => {
    if (process.platform === 'darwin') {
      const isTrusted = systemPreferences.isTrustedAccessibilityClient(prompt)
      return isTrusted
    }
    return true // Assume true on other platforms for now
  })

  ipcMain.handle('open-accessibility-settings', () => {
    if (process.platform === 'darwin') {
      shell.openExternal(
        'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility'
      )
    }
  })

  ipcMain.handle('read-clipboard', () => {
    return clipboard.readText()
  })

  ipcMain.handle('get-launch-at-login', () => {
    return app.getLoginItemSettings().openAtLogin
  })

  ipcMain.handle('set-launch-at-login', (_, enabled: boolean) => {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      openAsHidden: true // Standard for menu bar apps
    })
    return app.getLoginItemSettings().openAtLogin
  })

  ipcMain.handle('open-settings-window', () => {
    createSettingsWindow()
    // Hide the main popup window
  })

  ipcMain.handle('open-history-window', () => {
    createHistoryWindow()
  })

  ipcMain.handle('quit-app', () => {
    app.quit()
  })

  ipcMain.handle('settings-window-minimize', () => {
    settingsWindow?.minimize()
  })

  ipcMain.handle('settings-window-close', () => {
    settingsWindow?.close()
  })

  ipcMain.handle('settings-window-maximize', () => {
    if (settingsWindow?.isMaximized()) {
      settingsWindow.unmaximize()
    } else {
      settingsWindow?.maximize()
    }
  })

  ipcMain.handle('history-window-minimize', () => {
    historyWindow?.minimize()
  })

  ipcMain.handle('history-window-close', () => {
    historyWindow?.close()
  })

  ipcMain.handle('history-window-maximize', () => {
    if (historyWindow?.isMaximized()) {
      historyWindow.unmaximize()
    } else {
      historyWindow?.maximize()
    }
  })

  ipcMain.handle('quick-input-hide', () => {
    quickInputWindow?.hide()
  })

  ipcMain.handle('quick-input-set-pin', (_, pinned: boolean) => {
    console.log(`[QuickInput] Set Pin: ${pinned} (Current IsFocused: ${quickInputWindow?.isFocused()})`)
    isQuickInputPinned = pinned

    // If unpinning...
    if (!pinned) {
      // If the window is not focused, hide it immediately because we won't get a blur event if we aren't focused.
      // This handles the case where the user might click the button without fully activating the window (if possible),
      // or if the focus state is desynced.
      if (quickInputWindow && !quickInputWindow.isFocused()) {
        console.log('[QuickInput] Unpinning and not focused, hiding immediately.')
        quickInputWindow.hide()
      } else {
        console.log('[QuickInput] Unpinning but focused. Forcing focus refresh and waiting for blur.')
        // Validated: sometimes 'focus' event is missed, so 'blur' won't fire next time.
        // Forcing focus here helps reset the event state.

        // Force the app to become active (stealing focus from other apps if needed)
        // This ensures the OS considers this application the "active" one.
        app.focus({ steal: true })

        // Ensure the window is top-most in z-order
        quickInputWindow?.moveTop()

        // We use show() instead of just focus() because on macOS it more reliably
        // re-asserts the "Key" window status for panel-type windows.
        quickInputWindow?.show()

        // Explicitly focus again just to be sure
        quickInputWindow?.focus()
      }
    }
  })

  ipcMain.handle('quick-input-update-height', (_, height: number) => {
    if (quickInputWindow && !quickInputWindow.isDestroyed()) {
      // Add some padding for shadow/rendering if needed, 
      // but usually the renderer sends the full desired height.
      // We also enforce a max height to avoid covering the whole screen.
      const maxHeight = 600
      const newHeight = Math.min(Math.max(height, 60), maxHeight) // Min 60 matches our initial creation

      const bounds = quickInputWindow.getBounds()

      // If height changes, we might want to keep the top position fixed, or center it?
      // Standard behavior for dropdowns/expanding inputs is to grow downwards.
      // setContentSize maintains the window's top-left position by default on macOS/Windows usually,
      // but let's be explicit if needed. For now setContentSize is sufficient.
      quickInputWindow.setContentSize(bounds.width, newHeight)
    }
  })

  ipcMain.handle('review-panel-update-height', (_, height: number) => {
    if (reviewWindow && !reviewWindow.isDestroyed()) {
      // Add some padding/buffer if necessary. 
      // The renderer should send the full scrollHeight.
      // We enforce a min and max height.
      const minHeight = 40 // Minimal height
      const maxHeight = 600
      const newHeight = Math.min(Math.max(height, minHeight), maxHeight)

      const bounds = reviewWindow.getBounds()
      reviewWindow.setSize(bounds.width, newHeight)
    }
  })

  ipcMain.handle('review-panel-get-position', () => {
    if (reviewWindow && !reviewWindow.isDestroyed()) {
      return reviewWindow.getPosition()
    }
    return [0, 0]
  })

  ipcMain.handle('review-panel-set-position', (_, x: number, y: number) => {
    if (reviewWindow && !reviewWindow.isDestroyed()) {
      reviewWindow.setPosition(Math.round(x), Math.round(y))
    }
  })

  ipcMain.handle('llm-request', async (_, service: any, messages: any[]) => {
    loadEnv()
    const { provider, apiKey, baseUrl, model } = service
    const resolvedApiKey = provider === 'openrouter' ? (process.env.OPENROUTER_API_KEY || apiKey) : apiKey

    if (!resolvedApiKey) {
      const searched = getEnvPaths().join(', ')
      return {
        error: {
          message: `API Key is missing. Set OPENROUTER_API_KEY in .env or environment. Searched: ${searched}`
        }
      }
    }

    let url = 'https://api.openai.com/v1/chat/completions'

    if (provider === 'openrouter') {
      url = 'https://openrouter.ai/api/v1/chat/completions'
    } else if (provider === 'custom' && baseUrl) {
      url = `${baseUrl}/chat/completions`
    } else if (provider === 'deepseek') {
      url = 'https://api.deepseek.com/chat/completions'
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${resolvedApiKey}`
    }

    const body = JSON.stringify({
      model,
      messages,
      temperature: 0.3
    })

    const controller = new AbortController()
    const timeoutMs = 60000
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal
      })

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '')
        const summary = `API request failed with status ${response.status}`
        const detail = errorBody ? `\n${errorBody}` : ''
        return {
          error: {
            message: `${summary}${detail}`,
            status: response.status,
            body: errorBody
          }
        }
      }

      const data = (await response.json()) as any
      const content = data.choices?.[0]?.message?.content || ''

      return {
        content,
        usage: data.usage
      }
    } catch (error: any) {
      const message =
        error?.name === 'AbortError'
          ? 'Request timed out after 30s. Please check OpenRouter status or network.'
          : error.message || 'Unknown LLM Error'
      console.error('LLM Call Error:', error)
      throw new Error(message)
    } finally {
      clearTimeout(timeoutId)
    }
  })

  ipcMain.handle(
    'tts-request',
    async (
      _,
      _service: any,
      text: string,
      ttsConfig?: { languageCode?: string; voiceName?: string }
    ) => {
      loadEnv()
      const apiKey = process.env.GOOGLE_CLOUD_TTS_API_KEY || process.env.GOOGLE_TTS_API_KEY
      if (!apiKey) {
        const searched = getEnvPaths().join(', ')
        return {
          error: {
            message: `API Key is missing. Set GOOGLE_CLOUD_TTS_API_KEY in .env or environment. Searched: ${searched}`
          }
        }
      }

      const trimmed = String(text ?? '').trim()
      if (!trimmed) {
        return {
          error: {
            message: 'Text to synthesize is empty.'
          }
        }
      }

      const hasCjk = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(trimmed)
      const fallbackLanguageCode = hasCjk ? 'cmn-CN' : 'en-US'
      const fallbackVoiceName = hasCjk ? 'cmn-CN-Wavenet-A' : 'en-US-Wavenet-F'
      const languageCode = ttsConfig?.languageCode || fallbackLanguageCode
      const voiceName =
        ttsConfig?.voiceName ?? (ttsConfig?.languageCode ? undefined : fallbackVoiceName)

      const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      }
      const voice = voiceName ? { languageCode, name: voiceName } : { languageCode }
      const body = JSON.stringify({
        input: { text: trimmed },
        voice,
        audioConfig: {
          audioEncoding: 'MP3'
        }
      })

      const controller = new AbortController()
      const timeoutMs = 60000
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body,
          signal: controller.signal
        })

        if (!response.ok) {
          const errorBody = (await response.json().catch(() => null)) as any
          const message =
            errorBody?.error?.message ||
            `API request failed with status ${response.status}`
          return {
            error: {
              message
            }
          }
        }

        const data = (await response.json()) as any
        const audioContent = data?.audioContent
        if (!audioContent) {
          return {
            error: {
              message: 'No audio data returned from TTS service.'
            }
          }
        }

        return {
          audioBase64: audioContent,
          audioFormat: 'mp3',
          languageCode,
          voiceName: voiceName ?? null
        }
      } catch (error: any) {
        const message =
          error?.name === 'AbortError'
            ? `Request timed out after ${Math.round(timeoutMs / 1000)}s. Please check Google TTS status or network.`
            : error.message || 'Unknown TTS Error'
        console.error('TTS Call Error:', error)
        return {
          error: {
            message
          }
        }
      } finally {
        clearTimeout(timeoutId)
      }
    })

  // Storage IPC
  const storePath = app.getPath('userData')

  ipcMain.handle('store-get', (_, key) => {
    try {
      const filePath = join(storePath, `${key}.json`)
      console.log(`[Main] Loading store: ${key} from ${filePath}`)

      if (!fs.existsSync(filePath)) {
        console.log(`[Main] Store ${key} does not exist at ${filePath}`)
        return null
      }

      const content = fs.readFileSync(filePath, 'utf-8')
      console.log(`[Main] Loaded store ${key} (Size: ${content.length} bytes)`)
      return content
    } catch (e) {
      console.error(`Failed to read store ${key}:`, e)
      return null
    }
  })

  ipcMain.handle('store-set', (_, key, content) => {
    try {
      if (!fs.existsSync(storePath)) {
        fs.mkdirSync(storePath, { recursive: true })
      }
      const filePath = join(storePath, `${key}.json`)

      // Check if content matches to avoid redundant writes and infinite loops
      if (fs.existsSync(filePath)) {
        const currentContent = fs.readFileSync(filePath, 'utf-8')
        if (currentContent === content) {
          return true
        }
      }

      fs.writeFileSync(filePath, content)
      // Broadcast to all windows
      BrowserWindow.getAllWindows().forEach((win) => {
        win.webContents.send('store-updated', key)
      })
      return true
    } catch (e) {
      console.error(`Failed to write store ${key}:`, e)
      return false
    }
  })

  ipcMain.handle('store-delete', (_, key) => {
    try {
      const filePath = join(storePath, `${key}.json`)
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
      BrowserWindow.getAllWindows().forEach((win) => {
        win.webContents.send('store-updated', key)
      })
      return true
    } catch (e) {
      console.error(`Failed to delete store ${key}:`, e)
      return false
    }
  })

  // Register global shortcut: Option+Space
  const ok = globalShortcut.register('Shift+Option+Space', () => {
    showQuickInputAtCursor()
  })
  if (!ok) {
    // Fallback: if failed to register, do nothing
  }

  app.on('activate', () => {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    // if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  // Do nothing, keep app running in tray
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})
