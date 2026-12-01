import type { JSX } from 'react'
import { memo } from 'react'
import { AlertCircle, ArrowRight, Check, FileImage, Folder, ListChecks, RotateCcw, Scaling, Trash2, X } from 'lucide-react'
import { Button, Empty, Glass, Progress, Spinner } from './ui'
import { formatBytes, formatName, outputFormatName, useApp } from '../store'
import type { ImageFile, Job } from '@shared/types'

export function ResultsTab({
  jobs,
  files,
  onCompare
}: {
  jobs: Job[]
  files: ImageFile[]
  onCompare: (job: Job) => void
}): JSX.Element {
  const { goTo } = useApp()
  const list = [...jobs].reverse()
  const active = jobs.filter((j) => j.status === 'queued' || j.status === 'working').length
  const finished = jobs.length - active
  const sizes = jobs.filter((j) => j.status === 'done')
  const before = sizes.reduce((n, j) => n + (files.find((f) => f.id === j.fileId)?.size ?? 0), 0)
  const after = sizes.reduce((n, j) => n + (j.outputSize ?? 0), 0)

  return (
    <>
      <Glass lg className="toolbar fade-up">
        <div className="toolbar__title">
          <ListChecks size={18} />
          {active ? `${active} in progress` : `${jobs.length} ${jobs.length === 1 ? 'conversion' : 'conversions'}`}
          {before > 0 && after > 0 && (
            <span className="muted" style={{ fontWeight: 400 }}>
              {formatBytes(before)} <ArrowRight size={12} className="arrow" /> {formatBytes(after)}
            </span>
          )}
        </div>
        <div className="toolbar__actions">
          {active > 0 && (
            <Button size="sm" danger onClick={() => void window.api.cancelAll()}>
              <X size={15} /> Cancel all
            </Button>
          )}
          <Button size="sm" disabled={!finished} onClick={() => void window.api.clearFinished()}>
            <Trash2 size={15} /> Clear finished
          </Button>
        </div>
      </Glass>

      {list.length === 0 ? (
        <Glass className="fade-up">
          <Empty
            icon={<ListChecks size={28} />}
            title="Nothing converted yet"
            sub="Add images on the Convert tab and press Convert. Every finished file shows up here with its new size."
            action={<Button onClick={() => goTo('convert')}>Go to Convert</Button>}
          />
        </Glass>
      ) : (
        list.map((j) => <JobRow key={j.id} job={j} file={files.find((f) => f.id === j.fileId)} onCompare={onCompare} />)
      )}
    </>
  )
}

// Memoised for the same reason as the Convert tiles: one job's progress must not render every row.
const JobRow = memo(function JobRow({ job, file, onCompare }: { job: Job; file?: ImageFile; onCompare: (job: Job) => void }): JSX.Element {
  const thumb = job.outputThumb ?? file?.thumb
  const delta = file && job.outputSize ? ((job.outputSize - file.size) / file.size) * 100 : null
  const working = job.status === 'queued' || job.status === 'working'
  return (
    <Glass lg className="job fade-up">
      <div className="job__thumb checker">{thumb ? <img src={thumb} alt="" draggable={false} /> : <FileImage size={22} />}</div>
      <div className="job__body">
        <p className="job__title" title={job.output ?? job.input}>
          {job.output ? job.output.split(/[\\/]/).pop() : job.name}
        </p>
        {working ? (
          <>
            <Progress value={job.progress} state={job.status === 'queued' ? 'paused' : 'active'} />
            <div className="job__meta">
              <span className="job__status">
                <Spinner /> {job.status === 'queued' ? 'Waiting' : stageText(job)}
              </span>
            </div>
          </>
        ) : (
          <div className="job__meta">
            {job.status === 'done' && (
              <>
                <span className="job__status job__status--ok">
                  <Check size={14} /> Done
                </span>
                <span>
                  {file ? formatName(file.format) : ''} <ArrowRight size={12} className="arrow" /> {outputFormatName(job.output)}
                  {job.options.removeBackground ? ' · cut out' : ''}
                </span>
                <span>
                  {file ? formatBytes(file.size) : ''} <ArrowRight size={12} className="arrow" /> {formatBytes(job.outputSize)}
                  {delta !== null && (
                    <>
                      {' '}
                      <span className={`delta ${delta <= 0 ? 'delta--down' : 'delta--up'}`}>
                        {delta <= 0 ? '−' : '+'}
                        {Math.abs(Math.round(delta))}%
                      </span>
                    </>
                  )}
                </span>
                <span>
                  {job.width} × {job.height}
                </span>
              </>
            )}
            {job.status === 'error' && (
              <span className="job__status job__status--err">
                <AlertCircle size={14} /> Failed
              </span>
            )}
            {job.status === 'cancelled' && <span className="job__status">Cancelled</span>}
          </div>
        )}
        {job.error && <div className="job__err">{job.error}</div>}
      </div>
      <div className="job__actions">
        {job.status === 'done' && (
          <>
            <Button size="sm" variant="ghost" icon title="Compare before and after" onClick={() => onCompare(job)}>
              <Scaling size={15} />
            </Button>
            <Button size="sm" variant="ghost" icon title="Show in folder" onClick={() => void window.api.showInFolder(job.output!)}>
              <Folder size={15} />
            </Button>
          </>
        )}
        {(job.status === 'error' || job.status === 'cancelled') && (
          <Button size="sm" variant="ghost" icon title="Retry" onClick={() => void window.api.retryJob(job.id)}>
            <RotateCcw size={15} />
          </Button>
        )}
        {working ? (
          <Button size="sm" variant="ghost" icon danger title="Cancel" onClick={() => void window.api.cancelJob(job.id)}>
            <X size={15} />
          </Button>
        ) : (
          <Button size="sm" variant="ghost" icon danger title="Remove from list" onClick={() => void window.api.removeJob(job.id)}>
            <Trash2 size={15} />
          </Button>
        )}
      </div>
    </Glass>
  )
})

function stageText(j: Job): string {
  switch (j.stage) {
    case 'removing':
      return 'Removing background'
    case 'encoding':
      return 'Encoding'
    case 'writing':
      return 'Saving'
    default:
      return 'Reading'
  }
}
