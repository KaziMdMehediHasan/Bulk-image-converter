import path from 'node:path'
import { ALPHA_FORMATS, type ConcreteFormat, type OutputFormat, type OutputMode } from '@shared/types'

export const EXT_FOR: Record<ConcreteFormat, string> = {
  png: '.png',
  jpg: '.jpg',
  webp: '.webp',
  avif: '.avif',
  tiff: '.tiff',
  gif: '.gif'
}

/** Source extensions sharp can also write back; anything else (SVG, BMP, HEIC) becomes PNG. */
const SAME_AS: Record<string, ConcreteFormat> = {
  jpg: 'jpg',
  jpeg: 'jpg',
  jpe: 'jpg',
  jfif: 'jpg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
  tif: 'tiff',
  tiff: 'tiff',
  gif: 'gif'
}

/**
 * The encoder a file actually gets. 'same' keeps the file's own format, except that a cut-out
 * needs transparency, so a JPG source with background removal is written as PNG.
 */
export function resolveFormat(input: string, format: OutputFormat, removeBackground: boolean): ConcreteFormat {
  if (format !== 'same') return format
  const ext = path.extname(input).slice(1).toLowerCase()
  const own = SAME_AS[ext] ?? 'png'
  return removeBackground && !ALPHA_FORMATS.includes(own) ? 'png' : own
}

export interface NamingInput {
  input: string
  format: ConcreteFormat
  outputMode: OutputMode
  outputDir: string
  suffix: string
}

/** The output path before any collision handling. */
/**
 * Where a converted file goes. "Next to the original" means a folder named after the output
 * format (png, webp, ...) inside the original's folder, so a converted batch is already sorted;
 * an original that already sits in such a folder is written beside itself rather than nested again.
 */
export function plannedOutput(n: NamingInput): string {
  const base = path.basename(n.input, path.extname(n.input))
  const file = `${base}${n.suffix}${EXT_FOR[n.format]}`
  if (n.outputMode === 'folder' && n.outputDir) return path.join(n.outputDir, file)
  const home = path.dirname(n.input)
  const inFormatFolder = path.basename(home).toLowerCase() === n.format
  return path.join(inFormatFolder ? home : path.join(home, n.format), file)
}

/**
 * Picks a path that does not exist yet: "name.png", then "name (2).png", "name (3).png" ...
 * `exists` is injected so the rule can be tested without touching the disk.
 */
export function uniquePath(planned: string, exists: (p: string) => boolean): string {
  if (!exists(planned)) return planned
  const dir = path.dirname(planned)
  const ext = path.extname(planned)
  const base = path.basename(planned, ext)
  for (let i = 2; i < 10_000; i++) {
    const candidate = path.join(dir, `${base} (${i})${ext}`)
    if (!exists(candidate)) return candidate
  }
  throw new Error(`Could not find a free file name for ${planned}`)
}

/** Human file size, "1.2 MB" style. */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return ''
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
