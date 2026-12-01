import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import sharp from 'sharp'
import type { InferenceSession } from 'onnxruntime-node'
import type { BgModel, ModelProgress, ModelStatus } from '@shared/types'

/**
 * Salient-object segmentation networks from the rembg project (Apache-2.0), fetched on first use.
 * "quality" is IS-Net (DIS), "fast" is the small U2-Net.
 */
interface ModelSpec {
  file: string
  url: string
  sizeMB: number
  /** Network input is a square of this many pixels. */
  side: number
  mean: [number, number, number]
  std: [number, number, number]
}

export const MODELS: Record<BgModel, ModelSpec> = {
  quality: {
    file: 'isnet-general-use.onnx',
    url: 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx',
    sizeMB: 176,
    side: 1024,
    mean: [0.5, 0.5, 0.5],
    std: [1, 1, 1]
  },
  fast: {
    file: 'u2netp.onnx',
    url: 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx',
    sizeMB: 4.7,
    side: 320,
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225]
  }
}

const modelDir = (): string => path.join(app.getPath('userData'), 'models')
const modelPath = (m: BgModel): string => path.join(modelDir(), MODELS[m].file)

export function getModelStatus(model: BgModel): ModelStatus {
  const p = modelPath(model)
  let ready = false
  try {
    // A truncated download is not a model: require at least 90% of the published size.
    ready = fs.statSync(p).size > MODELS[model].sizeMB * 1024 * 1024 * 0.9
  } catch {
    ready = false
  }
  return { model, ready, path: p, sizeMB: MODELS[model].sizeMB }
}

let downloading: Promise<void> | null = null

export async function ensureModel(model: BgModel, onProgress?: (p: ModelProgress) => void): Promise<ModelStatus> {
  if (getModelStatus(model).ready) return getModelStatus(model)
  if (downloading) await downloading
  if (getModelStatus(model).ready) return getModelStatus(model)

  downloading = (async () => {
    const spec = MODELS[model]
    const dest = modelPath(model)
    const part = `${dest}.part`
    fs.mkdirSync(modelDir(), { recursive: true })
    onProgress?.({ model, stage: `Downloading ${spec.file}`, percent: 0 })
    const res = await fetch(spec.url)
    if (!res.ok || !res.body) throw new Error(`Model download failed: HTTP ${res.status}`)
    const total = Number(res.headers.get('content-length')) || spec.sizeMB * 1024 * 1024
    let got = 0
    let lastTick = 0
    const counter = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        got += chunk.length
        const now = Date.now()
        if (now - lastTick > 120) {
          lastTick = now
          onProgress?.({ model, stage: `Downloading ${spec.file}`, percent: Math.min(99, (got / total) * 100) })
        }
        cb(null, chunk)
      }
    })
    await pipeline(Readable.fromWeb(res.body as never), counter, fs.createWriteStream(part))
    fs.renameSync(part, dest)
    onProgress?.({ model, stage: 'Ready', percent: 100 })
  })()
  try {
    await downloading
  } catch (e) {
    onProgress?.({ model, stage: 'Failed', percent: 0, error: (e as Error).message })
    throw e
  } finally {
    downloading = null
  }
  return getModelStatus(model)
}

const sessions = new Map<BgModel, Promise<InferenceSession>>()

async function getSession(model: BgModel): Promise<InferenceSession> {
  let s = sessions.get(model)
  if (!s) {
    s = (async () => {
      const ort = await import('onnxruntime-node')
      const p = modelPath(model)
      // CPU on purpose: DirectML compiles the graph for over a minute on first use and then runs
      // no faster than the CPU provider for these networks (about 1.7 s per image).
      return await ort.InferenceSession.create(p, { graphOptimizationLevel: 'all', executionProviders: ['cpu'] })
    })()
    sessions.set(model, s)
    s.catch(() => sessions.delete(model))
  }
  return s
}

/** Inference is memory hungry; run one image at a time. */
let chain: Promise<unknown> = Promise.resolve()
function serialize<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn)
  chain = next.catch(() => undefined)
  return next
}

export interface Cutout {
  /** RGBA pixels, straight (not premultiplied) alpha */
  rgba: Buffer
  width: number
  height: number
}

/**
 * Predicts a foreground mask and returns the image with that mask as its alpha channel. Any alpha
 * the source already had is kept (multiplied in). `input` is a file path or an encoded buffer.
 */
export async function removeBackground(input: string | Buffer, model: BgModel): Promise<Cutout> {
  const spec = MODELS[model]
  const src = sharp(input, { limitInputPixels: false }).rotate()
  const { data: rgba, info } = await src.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info

  // Network input: RGB, stretched to a square, normalised, channel-major.
  const side = spec.side
  const rgb = await src
    .clone()
    .removeAlpha()
    .resize(side, side, { fit: 'fill', kernel: 'lanczos3' })
    .raw()
    .toBuffer()
  const plane = side * side
  const tensorData = new Float32Array(3 * plane)
  for (let i = 0; i < plane; i++) {
    tensorData[i] = (rgb[i * 3] / 255 - spec.mean[0]) / spec.std[0]
    tensorData[plane + i] = (rgb[i * 3 + 1] / 255 - spec.mean[1]) / spec.std[1]
    tensorData[2 * plane + i] = (rgb[i * 3 + 2] / 255 - spec.mean[2]) / spec.std[2]
  }

  const maskSmall = await serialize(async () => {
    const ort = await import('onnxruntime-node')
    const session = await getSession(model)
    const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', tensorData, [1, 3, side, side]) }
    const out = await session.run(feeds)
    const pred = out[session.outputNames[0]].data as Float32Array
    // Min-max normalise the prediction to 0..255, as rembg does.
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < plane; i++) {
      const v = pred[i]
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
    const range = hi - lo || 1
    const m = Buffer.alloc(plane)
    for (let i = 0; i < plane; i++) m[i] = Math.round(((pred[i] - lo) / range) * 255)
    return m
  })

  // Back to the image's own size and into the alpha channel. Resizing promotes a one-channel raw
  // image to sRGB, so force it back to a single channel before reading the bytes.
  const { data: mask, info: mi } = await sharp(maskSmall, { raw: { width: side, height: side, channels: 1 } })
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (mi.channels !== 1 || mask.length !== width * height) throw new Error('Mask has an unexpected layout')
  const n = width * height
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3]
    rgba[i * 4 + 3] = a === 255 ? mask[i] : Math.round((a * mask[i]) / 255)
  }
  return { rgba, width, height }
}
