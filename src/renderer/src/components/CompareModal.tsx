import type { JSX } from 'react'
import { useEffect, useState } from 'react'
import { Folder, X } from 'lucide-react'
import { Button, Glass, Spinner } from './ui'
import { formatBytes, formatName, outputFormatName } from '../store'
import type { ImageFile, Job } from '@shared/types'

/** Before and after, side by side, on a checkerboard so transparency is visible. */
export function CompareModal({ job, file, onClose }: { job: Job; file?: ImageFile; onClose: () => void }): JSX.Element {
  const [before, setBefore] = useState<string | null>(null)
  const [after, setAfter] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void window.api.previewFile(job.input).then((d) => alive && setBefore(d)).catch(() => alive && setBefore(file?.thumb ?? ''))
    if (job.output)
      void window.api
        .previewFile(job.output)
        .then((d) => alive && setAfter(d))
        .catch(() => alive && setAfter(job.outputThumb ?? ''))
    return () => {
      alive = false
    }
  }, [job, file])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <Glass className="compare">
        <div className="compare__head">
          <h2 className="compare__title" title={job.output}>
            {job.output?.split(/[\\/]/).pop() ?? job.name}
          </h2>
          <div className="row">
            {job.output && (
              <Button size="sm" onClick={() => void window.api.showInFolder(job.output!)}>
                <Folder size={14} /> Show in folder
              </Button>
            )}
            <Button size="sm" icon variant="ghost" onClick={onClose} title="Close">
              <X size={16} />
            </Button>
          </div>
        </div>
        <div className="compare__panes">
          <div className="compare__pane">
            <div className="compare__img checker">{before === null ? <Spinner /> : <img src={before} alt="Original" />}</div>
            <div className="compare__cap">
              <b>Original · {formatName(file?.format)}</b>
              <span>
                {file ? `${file.width} × ${file.height} · ${formatBytes(file.size)}` : ''}
              </span>
            </div>
          </div>
          <div className="compare__pane">
            <div className="compare__img checker">{after === null ? <Spinner /> : <img src={after} alt="Result" />}</div>
            <div className="compare__cap">
              <b>
                Result · {outputFormatName(job.output)}
                {job.options.removeBackground ? ' · cut out' : ''}
              </b>
              <span>
                {job.width} × {job.height} · {formatBytes(job.outputSize)}
              </span>
            </div>
          </div>
        </div>
      </Glass>
    </div>
  )
}
