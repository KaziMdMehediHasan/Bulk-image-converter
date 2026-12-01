import type { Job } from './types'

/**
 * What the main process sends when the queue changes: the full order of job ids, and only the jobs
 * that changed since the last message. Jobs carry a base64 thumbnail each, so resending the whole
 * list for one progress tick grows with the batch; a patch stays the size of what changed.
 */
export interface JobsPatch {
  ids: string[]
  changed: Job[]
}

/**
 * Applies a patch to the current list. Unchanged jobs keep their object identity, so memoised rows
 * skip rendering; ids missing from the patch's order are dropped (removed or cleared jobs).
 */
export function applyJobsPatch(current: Job[], patch: JobsPatch): Job[] {
  const byId = new Map<string, Job>()
  for (const j of current) byId.set(j.id, j)
  for (const j of patch.changed) byId.set(j.id, j)
  const next: Job[] = []
  for (const id of patch.ids) {
    const j = byId.get(id)
    if (j) next.push(j)
  }
  return next
}
