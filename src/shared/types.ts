export type Theme = 'system' | 'dark' | 'light'
export type WindowEffect = 'none' | 'acrylic' | 'mica'
export type Effects = 'auto' | 'full' | 'lite'

/** Encoders sharp can write. */
export type ConcreteFormat = 'png' | 'jpg' | 'webp' | 'avif' | 'tiff' | 'gif'
/** What the user picks: a concrete encoder, or 'same' to keep each file's own format. */
export type OutputFormat = ConcreteFormat | 'same'
/** Where converted files go. */
export type OutputMode = 'beside' | 'folder'
/** Background-removal network. */
export type BgModel = 'quality' | 'fast'

export interface Settings {
  outputMode: OutputMode
  outputDir: string
  /** Appended to the file name before the extension, e.g. "-converted". Empty keeps the name. */
  suffix: string
  overwrite: boolean
  format: OutputFormat
  /** 1..100 for lossy encoders. */
  quality: number
  /** Optional longest-side cap in pixels; 0 keeps the original size. */
  maxSize: number
  removeBackground: boolean
  bgModel: BgModel
  /** Fill used when a transparent result is written to a format without alpha. */
  bgFill: string
  maxConcurrent: number
  theme: Theme
  windowEffect: WindowEffect
  effects: Effects
}

export interface ImageFile {
  id: string
  path: string
  name: string
  ext: string
  size: number
  width: number
  height: number
  format: string
  hasAlpha: boolean
  /** Small data URL preview, made by the main process. */
  thumb: string
  /** Set when the file could not be read as an image. */
  error?: string
}

export type JobStatus = 'queued' | 'working' | 'done' | 'error' | 'cancelled'
export type JobStage = 'reading' | 'removing' | 'encoding' | 'writing'

export interface ConvertOptions {
  format: OutputFormat
  quality: number
  maxSize: number
  removeBackground: boolean
  bgModel: BgModel
  bgFill: string
  outputMode: OutputMode
  outputDir: string
  suffix: string
  overwrite: boolean
}

export interface Job {
  id: string
  fileId: string
  input: string
  name: string
  status: JobStatus
  stage?: JobStage
  /** 0..100 */
  progress: number
  options: ConvertOptions
  output?: string
  outputSize?: number
  outputThumb?: string
  width?: number
  height?: number
  error?: string
  startedAt?: number
  finishedAt?: number
}

export interface ModelStatus {
  model: BgModel
  ready: boolean
  path: string
  sizeMB: number
}

export interface ModelProgress {
  model: BgModel
  stage: string
  percent: number
  error?: string
}

export interface AppInfo {
  version: string
  platform: string
  userData: string
  sharp: string
}

export const FORMAT_LABELS: Record<OutputFormat, string> = {
  same: 'Keep format',
  png: 'PNG',
  jpg: 'JPG',
  webp: 'WebP',
  avif: 'AVIF',
  tiff: 'TIFF',
  gif: 'GIF'
}

export const LOSSY_FORMATS: ConcreteFormat[] = ['jpg', 'webp', 'avif']
export const ALPHA_FORMATS: ConcreteFormat[] = ['png', 'webp', 'avif', 'tiff', 'gif']

/** File extensions the picker and drop zone accept. */
export const INPUT_EXTENSIONS = [
  'jpg', 'jpeg', 'jpe', 'jfif', 'png', 'webp', 'avif', 'gif', 'tif', 'tiff', 'svg', 'bmp', 'heic', 'heif'
]
