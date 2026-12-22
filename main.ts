import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, screen, session, shell } from 'electron'
import { promises as fs } from 'original-fs'
import { isAbsolute, join, parse, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { Startup, Volume } from '../shared/model.js'
import { scanFolder } from './scan.js'
import { loadSettings, writeSettings } from './settings.js'
import { inspectTemp } from './temp.js'
import { authorizedPath, isLocalPath, validatePreferences, validateRequest } from './validate.js'

// Use physical files for metadata. Electron's virtual filesystem expands ASAR archives.
const { lstat, realpath, statfs } = fs
const development = !app.isPackaged && process.env.CLEANER_DEV === '1'
const uiDirectory = join(app.getAppPath(), 'dist', 'ui')
const index = join(uiDirectory, 'index.html')
const entryUrl = development ? 'http://127.0.0.1:5173/' : pathToFileURL(index).href
const mac = process.platform === 'darwin'
let mainWindow: BrowserWindow | null = null
let activeScan: AbortController | undefined
let startup: Startup
let pendingWrite: Promise<void> | undefined
const locations = new Set<string>()
let indexedPaths = new Set<string>()
const labels = {
  en: {
    choose: 'Choose folder',
    failure: 'The application could not start. Check the installation and try again.',
  },
  ru: {
    choose: 'Выбрать папку',
    failure: 'Не удалось запустить приложение. Проверьте установку и повторите попытку.',
  },
}

app.enableSandbox()
app.commandLine.appendSwitch('disable-background-networking')

function permittedResource(url: string) {
  if (url.startsWith('data:')) return true
  if (development) return url.startsWith(entryUrl) || url.startsWith('ws://127.0.0.1:5173/')
  if (!url.startsWith('file:///')) return false
  try {
    const path = relative(uiDirectory, fileURLToPath(url))
    return !isAbsolute(path) && !path.startsWith('..')
  } catch {
    return false
  }
}

function restrictSession() {
  const local = session.defaultSession
  local.setPermissionCheckHandler(() => false)
  local.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
  local.on('will-download', (event) => event.preventDefault())
  local.webRequest.onBeforeRequest(({ url }, respond) => respond({ cancel: !permittedResource(url) }))
}

/** Limit discovery to known paths. Probing drive letters can wake remote shares. */
async function volumes(): Promise<Volume[]> {
  const home = app.getPath('home')
  const roots = new Set<string>()
  for (const location of [home, app.getAppPath(), ...locations]) {
    if (!isLocalPath(location)) continue
    const external = mac && location.match(/^\/Volumes\/[^/]+/)
    roots.add(external ? external[0] : parse(location).root)
  }
  const disks = await Promise.allSettled(
    [...roots].map(async (root) => {
      const stats = await statfs(mac && root === '/' ? home : root, { bigint: true })
      const total = Number(stats.blocks * stats.bsize)
      const available = Number(stats.bavail * stats.bsize)
      if (total <= 0 || available < 0 || available > total) throw new Error('INVALID_VOLUME')
      return { root, total, available }
    }),
  )
  const result: Volume[] = []
  for (const disk of disks) {
    if (disk.status === 'fulfilled') {
      locations.add(disk.value.root)
      result.push(disk.value)
    } else {
      console.warn('A known volume is unavailable')
    }
  }
  if (!result.length) throw new Error('VOLUME_UNAVAILABLE')
  return result
}

function overlay() {
  return nativeTheme.shouldUseDarkColors
    ? { color: '#101219', symbolColor: '#a5a9bd', height: 42 }
    : { color: '#f5f6fa', symbolColor: '#51566b', height: 42 }
}

function refreshTheme() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.setBackgroundColor(overlay().color)
  if (!mac) mainWindow.setTitleBarOverlay(overlay())
}

async function runScan(win: BrowserWindow, arg: unknown) {
  const root = authorizedPath(arg, locations)
  if (activeScan) throw new Error('SCAN_BUSY')
  const controller = new AbortController()
  activeScan = controller
  try {
    const result = await scanFolder(root, startup.preferences, controller.signal, (progress) => {
      if (!controller.signal.aborted && !win.isDestroyed()) {
        win.webContents.send('cleaner:progress', progress)
      }
    })
    if (controller.signal.aborted) return null
    indexedPaths = new Set(result.items.map((item) => item.path))
    return result
  } catch (error) {
    if (controller.signal.aborted) return null
    throw error
  } finally {
    activeScan = undefined
  }
}

function registerIPC() {
  function handle(
    channel: string,
    count: 0 | 1,
    handler: (win: BrowserWindow, value: unknown) => unknown,
  ) {
    ipcMain.handle('cleaner:' + channel, async (event, ...args: unknown[]) => {
      const win = mainWindow
      if (!win || win.isDestroyed()) throw new Error('INVALID_WINDOW')
      const frame = event.senderFrame
      validateRequest(
        event.sender === win.webContents && frame === win.webContents.mainFrame,
        frame?.url ?? '',
        entryUrl,
        args,
        count,
      )
      try {
        return await handler(win, args[0])
      } catch {
        // Node errors may include full user paths. Renderer reports localized errors per action.
        throw new Error('FAILED_' + channel)
      }
    })
  }

  handle('startup', 0, () => startup)
  handle('volumes', 0, volumes)
  handle('choose-folder', 0, async (win) => {
    const text = labels[startup.preferences.language]
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: text.choose,
      buttonLabel: text.choose,
      properties: ['openDirectory', 'dontAddToRecent', 'noResolveAliases'],
    })
    if (canceled) return null
    const path = filePaths[0]
    if (!isLocalPath(path) || !(await lstat(path)).isDirectory()) throw new Error('INVALID_ROOT')
    locations.add(path)
    return path
  })

  handle('preferences', 1, (_win, value) => {
    const preferences = validatePreferences(value, locations)
    const save = (pendingWrite ?? Promise.resolve()).then(async () => {
      await writeSettings(app.getPath('userData'), preferences)
      startup = { ...startup, preferences, settingsWarning: false }
      nativeTheme.themeSource = preferences.theme
    })
    // Keep the queue usable after a failed write. The caller observes that failure via save.
    const complete = () => {
      if (pendingWrite === queued) pendingWrite = undefined
    }
    const queued = save.then(complete, complete)
    pendingWrite = queued
    return save
  })
  handle('scan', 1, runScan)
  let inspectingTemp = false
  handle('inspect-temp', 0, async () => {
    if (inspectingTemp) throw new Error('TEMP_BUSY')
    inspectingTemp = true
    try {
      return await inspectTemp()
    } finally {
      inspectingTemp = false
    }
  })
  handle('cancel', 0, () => activeScan?.abort())
  handle('reveal', 1, async (_win, value) => {
    const path = authorizedPath(value, indexedPaths)
    const info = await lstat(path)
    if ((!info.isFile() && !info.isDirectory()) || relative(path, await realpath(path)) !== '') {
      throw new Error('STALE_ITEM')
    }
    shell.showItemInFolder(path)
  })
}

async function openWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    width: Math.min(width, 1280),
    height: Math.min(height, 830),
    minWidth: 890,
    minHeight: 640,
    show: false,
    title: 'CLEANER',
    icon: join(app.getAppPath(), 'build', 'icon.png'),
    backgroundColor: overlay().color,
    titleBarStyle: 'hidden',
    ...(mac ? { trafficLightPosition: { x: 16, y: 14 } } : { titleBarOverlay: overlay() }),
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
    },
  })
  mainWindow = win
  const contents = win.webContents
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-navigate', (event) => event.preventDefault())
  contents.on('will-redirect', (event) => event.preventDefault())
  contents.on('will-attach-webview', (event) => event.preventDefault())
  contents.on('render-process-gone', () => activeScan?.abort())
  contents.on('did-start-navigation', (event) => {
    if (event.isMainFrame && !event.isSameDocument) activeScan?.abort()
  })
  win.once('closed', () => {
    activeScan?.abort()
    indexedPaths.clear()
    locations.clear()
    mainWindow = null
  })
  if (startup.preferences.defaultFolder) locations.add(startup.preferences.defaultFolder)
  win.once('ready-to-show', () => win.show())
  if (development) await win.loadURL(entryUrl)
  else await win.loadFile(index)
}

function fatalStartupError(error: unknown) {
  console.error(error)
  dialog.showErrorBox('CLEANER', labels[startup?.preferences.language ?? 'en'].failure)
  app.quit()
}

app
  .whenReady()
  .then(async () => {
    const { preferences, settingsWarning } = await loadSettings(app.getPath('userData'))
    const platform = mac ? 'darwin' : process.platform === 'win32' ? 'win32' : 'linux'
    startup = { preferences, settingsWarning, version: app.getVersion(), platform }
    nativeTheme.themeSource = preferences.theme
    nativeTheme.on('updated', refreshTheme)
    Menu.setApplicationMenu(null)
    restrictSession()
    registerIPC()
    await openWindow()
    app.on('activate', () => {
      if (!mainWindow) openWindow().catch(fatalStartupError)
    })
  })
  .catch(fatalStartupError)

app.on('window-all-closed', () => {
  if (!mac) app.quit()
})

app.on('before-quit', (event) => {
  if (!pendingWrite) return
  event.preventDefault()
  void pendingWrite.then(() => app.quit())
})
