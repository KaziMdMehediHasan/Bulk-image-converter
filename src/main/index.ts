import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, session, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { Queue } from './queue'
import { flushSettings, getSettings, saveSettings } from './settings'
import {
  INPUT_EXTENSIONS,
  type AppInfo,
  type BgModel,
  type ConvertOptions,
  type Settings,
  type Theme,
  type WindowEffect
} from '@shared/types'

const isWin = process.platform === 'win32'
const isMac = process.platform === 'darwin'

// The image engine (sharp, ~70 ms to load) and the model code are not needed to show the window,
// so they are loaded on first use; `warmUp` below pulls them in once the window is on screen, so
// the first dropped image does not pay for it either.
const loadConvert = (): Promise<typeof import('./convert')> => import('./convert')
const loadBgRemove = (): Promise<typeof import('./bgremove')> => import('./bgremove')

// The window is frameless with its own controls; building Electron's default menu is wasted work.
// macOS keeps it: the app menu supplies the standard shortcuts there.
if (!isMac) Menu.setApplicationMenu(null)

let mainWindow: BrowserWindow | null = null
const queue = new Queue()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_e, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
    // Files dropped on the executable or "Open with" while running.
    const files = argv.filter((a) => isImagePath(a))
    if (files.length) send('files:open', files)
  })
}

function send(channel: string, ...args: unknown[]): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, ...args)
}

function hasImageExt(p: string): boolean {
  return INPUT_EXTENSIONS.includes(path.extname(p).slice(1).toLowerCase())
}

function isImagePath(p: string): boolean {
  return hasImageExt(p) && fs.existsSync(p)
}

/** Expands folders to the image files inside them (one level), keeps files as they are. Async:
 *  a dropped folder can hold thousands of entries and must not stall the main process. */
async function expandPaths(paths: string[]): Promise<string[]> {
  const out: string[] = []
  for (const p of paths) {
    try {
      const st = await fs.promises.stat(p)
      if (st.isDirectory()) {
        const entries = await fs.promises.readdir(p, { withFileTypes: true })
        for (const e of entries) if (e.isFile() && hasImageExt(e.name)) out.push(path.join(p, e.name))
      } else if (hasImageExt(p)) {
        out.push(p)
      }
    } catch {
      /* unreadable entry: skip */
    }
  }
  return out
}

/** The material the window is actually drawn with (Windows 11 materials, macOS vibrancy). */
let activeEffect: WindowEffect = 'none'
const hasMaterials = isWin || isMac

/** macOS has no Mica/Acrylic; the same two settings map to native vibrancy, which the compositor
 *  draws for free, so the renderer can skip its own panel blur there exactly as it does over Mica. */
function macVibrancy(effect: WindowEffect): 'under-window' | 'hud' | null {
  return effect === 'mica' ? 'under-window' : effect === 'acrylic' ? 'hud' : null
}

function solidBackground(): string {
  return nativeTheme.shouldUseDarkColors ? '#444545' : '#ffffff'
}

/** Switches Mica/Acrylic on the live window and tells the renderer what it got. */
function applyWindowEffect(effect: WindowEffect): void {
  if (!mainWindow) return
  const next: WindowEffect = hasMaterials ? effect : 'none'
  try {
    if (isWin) mainWindow.setBackgroundMaterial(next === 'none' ? 'none' : next)
    if (isMac) mainWindow.setVibrancy(macVibrancy(next))
    mainWindow.setBackgroundColor(next === 'none' ? solidBackground() : '#00000000')
    activeEffect = next
  } catch {
    activeEffect = 'none'
  }
  send('window:effect', activeEffect)
}

/** Mica tints itself from the OS theme, so the OS theme must follow the app's theme setting. */
function applyTheme(theme: Theme): void {
  nativeTheme.themeSource = theme
  if (mainWindow && activeEffect === 'none') mainWindow.setBackgroundColor(solidBackground())
}

function createWindow(): void {
  const s = getSettings()
  applyTheme(s.theme)
  const effect: WindowEffect = hasMaterials && s.windowEffect !== 'none' ? s.windowEffect : 'none'
  activeEffect = effect

  mainWindow = new BrowserWindow({
    width: 1100,
    height: 780,
    minWidth: 860,
    minHeight: 620,
    show: false,
    frame: isMac,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    trafficLightPosition: isMac ? { x: 16, y: 16 } : undefined,
    backgroundColor: effect !== 'none' ? '#00000000' : solidBackground(),
    ...(effect !== 'none' && isWin ? { backgroundMaterial: effect } : {}),
    ...(effect !== 'none' && isMac ? { vibrancy: macVibrancy(effect) ?? undefined, visualEffectState: 'active' as const } : {}),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true
    }
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
    // Load the image engine while the user is still looking at the window.
    setTimeout(() => void loadConvert().catch(() => undefined), 300)
  })
  mainWindow.on('maximize', () => send('window:maximized', true))
  mainWindow.on('unmaximize', () => send('window:maximized', false))
  mainWindow.on('closed', () => {
    mainWindow = null
  })
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  mainWindow.webContents.on('did-finish-load', () => send('window:effect', activeEffect))
  nativeTheme.on('updated', () => {
    if (mainWindow && activeEffect === 'none') mainWindow.setBackgroundColor(solidBackground())
  })

  const initial = process.argv.slice(1).filter((a) => isImagePath(a))
  if (initial.length) mainWindow.webContents.once('did-finish-load', () => send('files:open', initial))
}

function registerIpc(): void {
  ipcMain.handle(
    'app:info',
    async (): Promise<AppInfo> => ({
      version: app.getVersion(),
      platform: process.platform,
      userData: app.getPath('userData'),
      sharp: (await import('sharp')).default.versions.sharp
    })
  )

  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:save', (_e, patch: Partial<Settings>) => {
    const next = saveSettings(patch)
    queue.maxConcurrent = Math.max(1, Math.min(8, next.maxConcurrent))
    if (patch.theme !== undefined) applyTheme(next.theme)
    if (patch.windowEffect !== undefined) applyWindowEffect(next.windowEffect)
    return next
  })
  ipcMain.handle('window:effect', () => activeEffect)

  ipcMain.handle('files:probe', async (_e, paths: string[]) => {
    const [files, { probe }] = await Promise.all([expandPaths(paths), loadConvert()])
    // Probe in small parallel batches: thumbnails are cheap but a hundred at once is not.
    const out = []
    for (let i = 0; i < files.length; i += 6) out.push(...(await Promise.all(files.slice(i, i + 6).map(probe))))
    return out
  })
  ipcMain.handle('files:preview', async (_e, file: string, size?: number) => (await loadConvert()).preview(file, size))
  ipcMain.handle('files:pick', async () => {
    if (!mainWindow) return []
    const r = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Images', extensions: INPUT_EXTENSIONS },
        { name: 'All files', extensions: ['*'] }
      ]
    })
    return r.canceled ? [] : r.filePaths
  })
  ipcMain.handle('files:pick-folder', async () => {
    if (!mainWindow) return []
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] })
    return r.canceled ? [] : r.filePaths
  })
  ipcMain.handle('clipboard:read-image', async () => {
    // Electron's clipboard is the W3C-style async API: items carry MIME types and Blobs.
    const items = await clipboard.read()
    for (const item of items) {
      const type = item.types.find((t) => /^image\/(png|jpeg|webp|gif|bmp|tiff)$/.test(t))
      if (!type) continue
      const blob = (await item.getType(type)) as Blob
      const ext = type === 'image/jpeg' ? 'jpg' : type.slice(6)
      const dir = path.join(app.getPath('userData'), 'clipboard')
      await fs.promises.mkdir(dir, { recursive: true })
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const file = path.join(dir, `Pasted ${stamp}.${ext}`)
      await fs.promises.writeFile(file, Buffer.from(await blob.arrayBuffer()))
      return file
    }
    return null
  })

  ipcMain.handle('jobs:add', (_e, inputs: { fileId: string; path: string }[], options: ConvertOptions) =>
    queue.add(inputs, options)
  )
  ipcMain.handle('jobs:list', () => queue.jobs)
  ipcMain.handle('jobs:cancel', (_e, id: string) => queue.cancel(id))
  ipcMain.handle('jobs:cancel-all', () => queue.cancelAll())
  ipcMain.handle('jobs:retry', (_e, id: string) => queue.retry(id))
  ipcMain.handle('jobs:remove', (_e, id: string) => queue.remove(id))
  ipcMain.handle('jobs:clear-finished', () => queue.clearFinished())
  queue.on('update', (patch) => send('jobs:update', patch))

  ipcMain.handle('model:status', async (_e, model: BgModel) => (await loadBgRemove()).getModelStatus(model))
  ipcMain.handle('model:ensure', async (_e, model: BgModel) => {
    try {
      return await (await loadBgRemove()).ensureModel(model, (p) => send('model:progress', p))
    } catch (e) {
      send('model:progress', { model, stage: 'Failed', percent: 0, error: (e as Error).message })
      throw e
    }
  })

  ipcMain.handle('shell:open-path', (_e, p: string) => shell.openPath(p))
  ipcMain.handle('shell:show-in-folder', (_e, p: string) => shell.showItemInFolder(p))
  ipcMain.handle('shell:open-external', (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url)
    return Promise.resolve()
  })
  ipcMain.handle('dialog:choose-dir', async () => {
    if (!mainWindow) return null
    const r = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: getSettings().outputDir
    })
    return r.canceled ? null : r.filePaths[0]
  })

  ipcMain.handle('window:minimize', () => mainWindow?.minimize())
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.handle('window:close', () => mainWindow?.close())
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false)
}

app.setAppUserModelId('io.facet.converter')

function applyCsp(): void {
  // In development Vite injects inline scripts for HMR, so the policy is only enforced for packaged builds.
  if (!app.isPackaged) return
  const csp =
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
    "font-src 'self' data:; connect-src 'self'; object-src 'none'"
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] } })
  })
}

app.whenReady().then(() => {
  queue.maxConcurrent = Math.max(1, Math.min(8, getSettings().maxConcurrent))
  applyCsp()
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})

app.on('before-quit', () => {
  queue.cancelAll()
  flushSettings()
})
