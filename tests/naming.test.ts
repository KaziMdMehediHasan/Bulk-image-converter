import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatBytes, plannedOutput, resolveFormat, uniquePath } from '../src/main/naming'

const j = (...p: string[]): string => path.join(...p)

describe('plannedOutput', () => {
  it('writes into a format-named folder beside the original', () => {
    expect(
      plannedOutput({ input: j('C:', 'pics', 'cat.JPG'), format: 'png', outputMode: 'beside', outputDir: '', suffix: '' })
    ).toBe(j('C:', 'pics', 'png', 'cat.png'))
    expect(
      plannedOutput({ input: j('C:', 'pics', 'cat.jpg'), format: 'webp', outputMode: 'beside', outputDir: '', suffix: '-s' })
    ).toBe(j('C:', 'pics', 'webp', 'cat-s.webp'))
  })
  it('does not nest when the original already sits in that format folder', () => {
    expect(
      plannedOutput({ input: j('C:', 'pics', 'webp', 'cat.png'), format: 'webp', outputMode: 'beside', outputDir: '', suffix: '' })
    ).toBe(j('C:', 'pics', 'webp', 'cat.webp'))
  })
  it('uses the chosen folder and suffix', () => {
    expect(
      plannedOutput({ input: j('C:', 'pics', 'cat.jpg'), format: 'webp', outputMode: 'folder', outputDir: j('D:', 'out'), suffix: '-web' })
    ).toBe(j('D:', 'out', 'cat-web.webp'))
  })
  it('falls back to beside when folder mode has no folder', () => {
    expect(
      plannedOutput({ input: j('C:', 'pics', 'a.b.tif'), format: 'jpg', outputMode: 'folder', outputDir: '', suffix: '' })
    ).toBe(j('C:', 'pics', 'jpg', 'a.b.jpg'))
  })
})

describe('uniquePath', () => {
  it('keeps a free name', () => {
    expect(uniquePath(j('x', 'a.png'), () => false)).toBe(j('x', 'a.png'))
  })
  it('counts up past taken names', () => {
    const taken = new Set([j('x', 'a.png'), j('x', 'a (2).png')])
    expect(uniquePath(j('x', 'a.png'), (p) => taken.has(p))).toBe(j('x', 'a (3).png'))
  })
})

describe('resolveFormat', () => {
  it('passes a concrete choice through', () => {
    expect(resolveFormat('a.jpg', 'webp', false)).toBe('webp')
    expect(resolveFormat('a.jpg', 'png', true)).toBe('png')
  })
  it('keeps the file format for "same"', () => {
    expect(resolveFormat('a.JPEG', 'same', false)).toBe('jpg')
    expect(resolveFormat('a.tif', 'same', false)).toBe('tiff')
    expect(resolveFormat('a.webp', 'same', false)).toBe('webp')
  })
  it('falls back to PNG for sources sharp cannot write', () => {
    expect(resolveFormat('logo.svg', 'same', false)).toBe('png')
    expect(resolveFormat('photo.heic', 'same', false)).toBe('png')
  })
  it('promotes JPG to PNG when a cut-out needs transparency', () => {
    expect(resolveFormat('a.jpg', 'same', true)).toBe('png')
    expect(resolveFormat('a.png', 'same', true)).toBe('png')
    expect(resolveFormat('a.webp', 'same', true)).toBe('webp')
  })
})

describe('formatBytes', () => {
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatBytes(120 * 1024 * 1024)).toBe('120 MB')
  })
})
