import fs from 'node:fs'
import path from 'node:path'
import sharp, { type Sharp } from 'sharp'
import { removeBackground } from './bgremove'
import { plannedOutput, resolveFormat, uniquePath } from './naming'
import { ALPHA_FORMATS, type ConcreteFormat, type ConvertOptions, type ImageFile, type JobStage } from '@shared/types'

const THUMB = 192

async function thumbnail(img: Sharp): Promise<string> {
  const buf = await img
    .clone()
    .resize(THUMB, THUMB, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 70, alphaQuality: 80 })
    .toBuffer()
  return `data:image/webp;base64,${buf.toString('base64')}`
}

/** A larger preview for the compare view. */
export async function preview(file: string, size = 1024): Promise<string> {
  const buf = await sharp(file, { limitInputPixels: false })
    .rotate()
    .resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90 })
    .toBuffer()
  return `data:image/webp;base64,${buf.toString('base64')}`
}

let nextId = 0
const newId = (): string => `${Date.now().toString(36)}-${(nextId++).toString(36)}`

/** Reads what the UI needs to show a file: dimensions, format, and a small preview. */
export async function probe(file: string): Promise<ImageFile> {
  const name = path.basename(file)
  const ext = path.extname(file).slice(1).toLowerCase()
  const base: ImageFile = {
    id: newId(),
    path: file,
    name,
    ext,
    size: 0,
    width: 0,
    height: 0,
    format: ext,
    hasAlpha: false,
    thumb: ''
  }
  try {
    base.size = fs.statSync(file).size
    const img = sharp(file, { limitInputPixels: false }).rotate()
    const meta = await img.metadata()
    // After rotate() the stored orientation may swap the axes.
    const swap = (meta.orientation ?? 1) >= 5
    base.width = swap ? (meta.height ?? 0) : (meta.width ?? 0)
    base.height = swap ? (meta.width ?? 0) : (meta.height ?? 0)
    base.format = meta.format ?? ext
    base.hasAlpha = Boolean(meta.hasAlpha)
    base.thumb = await thumbnail(img)
  } catch (e) {
    base.error = (e as Error).message.replace(/^Input file contains unsupported image format$/, 'Not a supported image')
  }
  return base
}

export interface ConvertResult {
  output: string
  outputSize: number
  outputThumb: string
  width: number
  height: number
}

function encoder(img: Sharp, format: ConcreteFormat, quality: number): Sharp {
  switch (format) {
    case 'png':
      return img.png({ compressionLevel: 9, effort: 7 })
    case 'jpg':
      return img.jpeg({ quality, mozjpeg: true })
    case 'webp':
      return img.webp({ quality, effort: 4 })
    case 'avif':
      return img.avif({ quality, effort: 4 })
    case 'tiff':
      return img.tiff({ quality, compression: 'lzw' })
    case 'gif':
      return img.gif({ effort: 7 })
  }
}

/**
 * One file through the pipeline: decode, cut out (optional), fit (optional), flatten (if the
 * target has no alpha), encode, write. `onStage` reports coarse progress; `isCancelled` is polled
 * between stages.
 */
export async function convert(
  input: string,
  o: ConvertOptions,
  onStage: (s: JobStage) => void,
  isCancelled: () => boolean
): Promise<ConvertResult> {
  onStage('reading')
  const format = resolveFormat(input, o.format, o.removeBackground)
  const inExt = path.extname(input).slice(1).toLowerCase()
  // Keep every frame when an animation goes to a format that can hold one.
  const animated = ['gif', 'webp'].includes(inExt) && ['gif', 'webp'].includes(format) && !o.removeBackground
  let img: Sharp

  if (o.removeBackground) {
    onStage('removing')
    const cut = await removeBackground(input, o.bgModel)
    if (isCancelled()) throw new Error('cancelled')
    img = sharp(cut.rgba, { raw: { width: cut.width, height: cut.height, channels: 4 }, limitInputPixels: false })
  } else {
    img = sharp(input, { animated, limitInputPixels: false }).rotate()
  }

  onStage('encoding')
  if (o.maxSize > 0) img = img.resize(o.maxSize, o.maxSize, { fit: 'inside', withoutEnlargement: true })
  if (!ALPHA_FORMATS.includes(format)) img = img.flatten({ background: o.bgFill || '#ffffff' })
  const buf = await encoder(img, format, o.quality).toBuffer({ resolveWithObject: true })
  if (isCancelled()) throw new Error('cancelled')

  onStage('writing')
  const planned = plannedOutput({
    input,
    format,
    outputMode: o.outputMode,
    outputDir: o.outputDir,
    suffix: o.suffix
  })
  fs.mkdirSync(path.dirname(planned), { recursive: true })
  const same = path.resolve(planned).toLowerCase() === path.resolve(input).toLowerCase()
  const output = o.overwrite || same ? planned : uniquePath(planned, fs.existsSync)
  // Never leave a half-written file where a reader might pick it up: write beside, then rename.
  const tmp = `${output}.${process.pid}.tmp`
  fs.writeFileSync(tmp, buf.data)
  fs.renameSync(tmp, output)

  const outImg = sharp(buf.data, { limitInputPixels: false })
  return {
    output,
    outputSize: buf.data.length,
    outputThumb: await thumbnail(outImg),
    width: buf.info.width,
    height: buf.info.pageHeight ?? buf.info.height
  }
}
