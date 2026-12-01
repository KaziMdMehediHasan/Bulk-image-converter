import { describe, expect, it } from 'vitest'
import { applyJobsPatch } from '../src/shared/jobs'
import type { Job } from '../src/shared/types'

const job = (id: string, progress = 0): Job =>
  ({ id, fileId: `f-${id}`, input: `${id}.png`, name: `${id}.png`, status: 'working', progress, options: {} }) as unknown as Job

describe('applyJobsPatch', () => {
  it('replaces changed jobs and keeps the identity of the rest', () => {
    const a = job('a')
    const b = job('b')
    const b2 = job('b', 50)
    const next = applyJobsPatch([a, b], { ids: ['a', 'b'], changed: [b2] })
    expect(next[0]).toBe(a)
    expect(next[1]).toBe(b2)
  })
  it('adds new jobs in the order the patch gives', () => {
    const a = job('a')
    const c = job('c')
    expect(applyJobsPatch([a], { ids: ['a', 'c'], changed: [c] }).map((j) => j.id)).toEqual(['a', 'c'])
  })
  it('drops jobs that are no longer in the order', () => {
    const a = job('a')
    const b = job('b')
    expect(applyJobsPatch([a, b], { ids: ['b'], changed: [] })).toEqual([b])
  })
  it('ignores ids it has never seen', () => {
    expect(applyJobsPatch([], { ids: ['ghost'], changed: [] })).toEqual([])
  })
})
