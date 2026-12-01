import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { Settings } from '@shared/types'

const file = (): string => path.join(app.getPath('userData'), 'settings.json')

export const defaultSettings = (): Settings => ({
  outputMode: 'beside',
  outputDir: path.join(app.getPath('pictures'), 'Facet'),
  suffix: '',
  overwrite: false,
  format: 'png',
  quality: 85,
  maxSize: 0,
  removeBackground: false,
  bgModel: 'quality',
  bgFill: '#ffffff',
  maxConcurrent: 2,
  theme: 'system',
  // Mica (Windows 11) or vibrancy (macOS) lets the desktop show through the glass; elsewhere the
  // page is a flat colour.
  windowEffect: process.platform === 'win32' || process.platform === 'darwin' ? 'mica' : 'none',
  effects: 'auto'
})

let cache: Settings | null = null

export function getSettings(): Settings {
  if (cache) return cache
  const defaults = defaultSettings()
  try {
    const raw = JSON.parse(fs.readFileSync(file(), 'utf8')) as Partial<Settings>
    cache = { ...defaults, ...raw }
  } catch {
    cache = defaults
  }
  return cache
}

let writeTimer: ReturnType<typeof setTimeout> | null = null
let writing: Promise<void> = Promise.resolve()

/**
 * Settings change in memory at once and reach the disk a moment later, asynchronously: dragging the
 * quality slider saves on every step, and a synchronous write per step blocked the main process.
 */
export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...getSettings(), ...patch }
  cache = next
  if (writeTimer) clearTimeout(writeTimer)
  writeTimer = setTimeout(() => {
    writeTimer = null
    const data = JSON.stringify(cache, null, 2)
    writing = writing
      .then(async () => {
        await fs.promises.mkdir(path.dirname(file()), { recursive: true })
        await fs.promises.writeFile(file(), data)
      })
      .catch(() => undefined)
  }, 250)
  return next
}

/** Writes a pending change now; called when the app quits so nothing is lost. */
export function flushSettings(): void {
  if (!writeTimer) return
  clearTimeout(writeTimer)
  writeTimer = null
  try {
    fs.mkdirSync(path.dirname(file()), { recursive: true })
    fs.writeFileSync(file(), JSON.stringify(cache, null, 2))
  } catch {
    /* nothing to do at quit */
  }
}
