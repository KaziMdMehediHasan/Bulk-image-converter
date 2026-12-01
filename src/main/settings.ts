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

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...getSettings(), ...patch }
  cache = next
  fs.mkdirSync(path.dirname(file()), { recursive: true })
  fs.writeFileSync(file(), JSON.stringify(next, null, 2))
  return next
}
