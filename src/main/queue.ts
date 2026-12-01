import { EventEmitter } from 'node:events'
import path from 'node:path'
import type { JobsPatch } from '@shared/jobs'
import type { ConvertOptions, Job, JobStage } from '@shared/types'

let seq = 0
const newId = (): string => `job-${Date.now().toString(36)}-${(seq++).toString(36)}`

/**
 * Runs conversions with a concurrency cap. Background-removal inference is also serialised inside
 * `removeBackground`, so a cap of 2 or 3 keeps the machine responsive either way.
 */
export class Queue extends EventEmitter<{ update: [JobsPatch] }> {
  jobs: Job[] = []
  private running = new Set<string>()
  private cancelled = new Set<string>()
  /** Jobs changed since the last update message. */
  private dirty = new Set<string>()
  private timer: ReturnType<typeof setTimeout> | null = null
  maxConcurrent = 2

  add(inputs: { fileId: string; path: string }[], options: ConvertOptions): Job[] {
    const added = inputs.map<Job>((f) => ({
      id: newId(),
      fileId: f.fileId,
      input: f.path,
      name: path.basename(f.path),
      status: 'queued',
      progress: 0,
      options
    }))
    this.jobs.push(...added)
    this.emitUpdate(...added)
    this.pump()
    return added
  }

  cancel(id: string): void {
    const j = this.jobs.find((x) => x.id === id)
    if (!j) return
    if (j.status === 'queued') {
      j.status = 'cancelled'
      j.finishedAt = Date.now()
      this.emitUpdate(j)
    } else if (j.status === 'working') {
      this.cancelled.add(id)
    }
  }

  cancelAll(): void {
    for (const j of this.jobs) if (j.status === 'queued' || j.status === 'working') this.cancel(j.id)
  }

  retry(id: string): void {
    const j = this.jobs.find((x) => x.id === id)
    if (!j || (j.status !== 'error' && j.status !== 'cancelled')) return
    j.status = 'queued'
    j.progress = 0
    j.error = undefined
    j.stage = undefined
    this.emitUpdate(j)
    this.pump()
  }

  remove(id: string): void {
    this.cancel(id)
    this.jobs = this.jobs.filter((j) => j.id !== id)
    this.emitUpdate()
  }

  clearFinished(): void {
    this.jobs = this.jobs.filter((j) => j.status === 'queued' || j.status === 'working')
    this.emitUpdate()
  }

  private pump(): void {
    while (this.running.size < this.maxConcurrent) {
      const next = this.jobs.find((j) => j.status === 'queued')
      if (!next) break
      void this.run(next)
    }
  }

  private async run(job: Job): Promise<void> {
    this.running.add(job.id)
    job.status = 'working'
    job.startedAt = Date.now()
    job.progress = 2
    this.emitUpdate(job)

    const stageProgress: Record<JobStage, number> = { reading: 5, removing: 20, encoding: 65, writing: 92 }
    const onStage = (s: JobStage): void => {
      job.stage = s
      job.progress = stageProgress[s]
      this.emitUpdate(job)
    }
    try {
      // Loaded on first use: the image engine is not needed to show the window.
      const { convert } = await import('./convert')
      const r = await convert(job.input, job.options, onStage, () => this.cancelled.has(job.id))
      if (this.cancelled.has(job.id)) throw new Error('cancelled')
      Object.assign(job, r)
      job.status = 'done'
      job.progress = 100
      job.stage = undefined
    } catch (e) {
      const msg = (e as Error).message
      job.status = this.cancelled.has(job.id) || msg === 'cancelled' ? 'cancelled' : 'error'
      if (job.status === 'error') job.error = msg
      job.stage = undefined
    } finally {
      job.finishedAt = Date.now()
      this.cancelled.delete(job.id)
      this.running.delete(job.id)
      this.emitUpdate(job)
      this.pump()
    }
  }

  /**
   * Coalesce bursts of progress into one IPC message per frame, carrying only the jobs that changed
   * (each job holds a base64 thumbnail, so resending the whole list per tick grows with the batch).
   */
  private emitUpdate(...changed: Job[]): void {
    for (const j of changed) this.dirty.add(j.id)
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = null
      const dirty = this.dirty
      this.dirty = new Set()
      this.emit('update', { ids: this.jobs.map((j) => j.id), changed: this.jobs.filter((j) => dirty.has(j.id)) })
    }, 16)
  }
}
