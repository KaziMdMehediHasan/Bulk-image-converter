import { createContext, useContext } from 'react'
import type { Settings } from '@shared/types'

export type ToastKind = 'ok' | 'err' | 'info'
export type Tab = 'convert' | 'results' | 'settings'

export interface AppContextValue {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  toast: (message: string, kind?: ToastKind) => void
  goTo: (tab: Tab) => void
}

export const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const v = useContext(AppContext)
  if (!v) throw new Error('AppContext missing')
  return v
}

/** Human file size, "1.2 MB" style. */
export function formatBytes(n: number | undefined): string {
  if (n === undefined || !Number.isFinite(n) || n < 0) return ''
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB']
  let v = n / 1024
  let u = 0
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024
    u++
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[u]}`
}

/** The format a finished job was really written in, read from its output file name. */
export function outputFormatName(output: string | undefined): string {
  if (!output) return ''
  return formatName(output.split('.').pop()?.toLowerCase() ?? '')
}

/** Display name of a decoded format: sharp says "jpeg", people say "JPG". */
export function formatName(f: string | undefined): string {
  if (!f) return ''
  return f === 'jpeg' ? 'JPG' : f === 'heif' ? 'HEIC' : f.toUpperCase()
}
