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
import { join, resolve } from 'path'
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

// Use the same scheme as defined in electron-builder.yml
const PROTOCOL = 'risee'

// Register protocol
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [resolve(process.argv[1])])
  }
} else {
  app.setAsDefaultProtocolClient(PROTOCOL)
}

const sendDeepLink = (url: string): void => {
  // We can broadcast to all windows or pick specific ones.
  // Ideally, we focus the 'login' window if it exists, otherwise settings/history.
  // For now, let's broadcast to all, and the renderer can decide if it cares.
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) {
      win.webContents.send('deep-link', url)
      // Also ensure the app is focused
      if (win.isVisible()) {
        if (win.isMinimized()) win.restore()
        win.focus()
      }
    }
  })
}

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



function createSettingsWindow(subPath?: string): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus()
    if (subPath) {
      settingsWindow.webContents.send('navigate-to', `/settings/${subPath}`)
    }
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

  const hash = subPath ? `#/settings/${subPath}` : '#/settings'

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    settingsWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}${hash}`)
  } else {
    settingsWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: hash.replace('#', '') })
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
    movable: false,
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
    // Wait for the global shortcut's modifier keys (e.g. Shift) to be physically released
    // before simulating Cmd+C. Without this delay, the browser receives Cmd+Shift+C
    // (because Shift is still held), which opens DevTools instead of copying selection.
    await new Promise((resolve) => setTimeout(resolve, 150))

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

  ipcMain.handle('open-external', (_, url: string) => {
    shell.openExternal(url)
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

  ipcMain.handle('open-settings-window', (_, subPath?: string) => {
    createSettingsWindow(subPath)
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

  ipcMain.handle('review-panel-get-display-work-area', (_e, x: number, y: number) => {
    // Work area (excluding taskbar/dock) of the display containing the point,
    // so snapping works correctly on multi-monitor setups.
    const display = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) })
    const wa = display.workArea
    return [wa.x, wa.y, wa.width, wa.height]
  })

  let loginWindow: BrowserWindow | null = null

  ipcMain.handle('open-login-window', () => {
    if (loginWindow && !loginWindow.isDestroyed()) {
      loginWindow.focus()
      return
    }

    loginWindow = new BrowserWindow({
      width: 400,
      height: 600,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: false
      }
    })

    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
      loginWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/login`)
    } else {
      loginWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'login' })
    }

    loginWindow.on('ready-to-show', () => {
      loginWindow?.show()
    })

    // Close login window on successful signal if needed, or user closes it manually
  })

  ipcMain.handle('review-panel-set-position', (_, x: number, y: number) => {
    if (reviewWindow && !reviewWindow.isDestroyed()) {
      reviewWindow.setPosition(Math.round(x), Math.round(y))
    }
  })

  ipcMain.handle('review-panel-set-bounds', (_, x: number, y: number, width: number, height?: number) => {
    if (reviewWindow && !reviewWindow.isDestroyed()) {
      const bounds = reviewWindow.getBounds()
      reviewWindow.setBounds({
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height ?? bounds.height)
      })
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

  createTray()
  createReviewWindow()

  app.on('activate', () => {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    // if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  // Handle open-url (macOS)
  app.on('open-url', (event, url) => {
    event.preventDefault()
    // It's possible this fires before windows are created if app wasn't running.
    // In that case, we might need to store it and send it later.
    // But since `whenReady` is fired, usually windows are creating.
    console.log('[Main] open-url:', url)
    sendDeepLink(url)
  })
})

const gotTheLock = app.requestSingleInstanceLock()

if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, commandLine) => {
    // Someone tried to run a second instance, we should focus our window.
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      if (settingsWindow.isMinimized()) settingsWindow.restore()
      settingsWindow.focus()
    }

    // Find the protocol url in commandLine (Windows/Linux)
    const url = commandLine.find(arg => arg.startsWith(PROTOCOL + '://'))
    if (url) {
      console.log('[Main] second-instance url:', url)
      sendDeepLink(url)
    }
  })
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  // Do nothing, keep app running in tray
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})
