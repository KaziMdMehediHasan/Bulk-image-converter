import type { JSX } from 'react'
import { memo, useMemo } from 'react'
import {
  AlertCircle,
  Check,
  Eraser,
  FileImage,
  Folder,
  FolderOpen,
  ImagePlus,
  Plus,
  Scaling,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import { Button, Chip, Glass, Progress, Range, Segmented, Select, Spinner, Switch } from './ui'
import { formatBytes, formatName, outputFormatName, useApp } from '../store'
import {
  FORMAT_LABELS,
  LOSSY_FORMATS,
  type BgModel,
  type ImageFile,
  type Job,
  type OutputFormat,
  type OutputMode
} from '@shared/types'

const FORMATS = (Object.keys(FORMAT_LABELS) as OutputFormat[]).map((f) => ({ value: f, label: FORMAT_LABELS[f] }))
const SIZES = [
  { value: '0', label: 'Original size' },
  { value: '4096', label: 'Fit in 4096 px' },
  { value: '2048', label: 'Fit in 2048 px' },
  { value: '1600', label: 'Fit in 1600 px' },
  { value: '1024', label: 'Fit in 1024 px' },
  { value: '512', label: 'Fit in 512 px' }
]
const MODELS: { value: BgModel; label: string }[] = [
  { value: 'quality', label: 'Quality · IS-Net (176 MB)' },
  { value: 'fast', label: 'Fast · U²-Net small (5 MB)' }
]
const FILLS = [
  { value: '#ffffff', label: 'White' },
  { value: '#444545', label: 'Graphite' },
  { value: '#096b72', label: 'Teal' },
  { value: '#d62566', label: 'Magenta' }
]

const STAGE_LABEL: Record<NonNullable<Job['stage']>, string> = {
  reading: 'Reading',
  removing: 'Removing background',
  encoding: 'Encoding',
  writing: 'Saving'
}

export function ConvertTab({
  files,
  jobs,
  adding,
  onAdd,
  onRemove,
  onClear,
  onConvert,
  onCompare
}: {
  files: ImageFile[]
  jobs: Job[]
  adding: boolean
  onAdd: (paths: string[]) => Promise<void>
  onRemove: (id: string) => void
  onClear: () => void
  onConvert: (files: ImageFile[]) => Promise<void>
  onCompare: (job: Job) => void
}): JSX.Element {
  const { settings, updateSettings } = useApp()

  // The newest job for each file, so a tile can show what happened to it last.
  const latest = useMemo(() => {
    const m = new Map<string, Job>()
    for (const j of jobs) m.set(j.fileId, j)
    return m
  }, [jobs])

  const good = files.filter((f) => !f.error)
  const totalBytes = good.reduce((n, f) => n + f.size, 0)
  const busy = good.some((f) => {
    const j = latest.get(f.id)
    return j && (j.status === 'queued' || j.status === 'working')
  })

  const pick = async (): Promise<void> => onAdd(await window.api.pickFiles())
  const pickFolder = async (): Promise<void> => onAdd(await window.api.pickFolder())
  const chooseOut = async (): Promise<void> => {
    const dir = await window.api.chooseDirectory()
    if (dir) await updateSettings({ outputDir: dir, outputMode: 'folder' })
  }

  const keep = settings.format === 'same'
  // With "Keep format" some files may be JPG/WebP, so the quality slider stays available.
  const lossy = keep || LOSSY_FORMATS.includes(settings.format as (typeof LOSSY_FORMATS)[number])
  const needsFill = settings.removeBackground && settings.format === 'jpg'
  const bgOnly = settings.removeBackground && keep

  return (
    <>
      {files.length === 0 ? (
        <Glass className="dropzone fade-up" onClick={() => void pick()} role="button" tabIndex={0}>
          <div className="dropzone__icon">{adding ? <Spinner /> : <ImagePlus size={32} strokeWidth={2.2} />}</div>
          <h1 className="dropzone__title">
            Drop images <span>anywhere</span>
          </h1>
          <p className="dropzone__sub">
            Convert between PNG, JPG, WebP, AVIF, TIFF and GIF, as many files at once as you like. Flip on background
            removal to cut subjects out with a transparent background.
          </p>
          <div className="dropzone__actions" onClick={(e) => e.stopPropagation()}>
            <Button variant="primary" size="lg" onClick={() => void pick()}>
              <Plus size={18} /> Choose images
            </Button>
            <Button size="lg" onClick={() => void pickFolder()}>
              <FolderOpen size={18} /> Add a folder
            </Button>
          </div>
          <div className="dropzone__hint">
            <span>
              Paste with <span className="kbd">Ctrl</span>+<span className="kbd">V</span>
            </span>
            <span>·</span>
            <span>Reads JPG, PNG, WebP, AVIF, GIF, TIFF, SVG, BMP and HEIC</span>
          </div>
        </Glass>
      ) : (
        <>
          <Glass lg className="toolbar fade-up">
            <div className="toolbar__title">
              <FileImage size={18} />
              {good.length} {good.length === 1 ? 'image' : 'images'}
              <span className="muted" style={{ fontWeight: 400 }}>
                {formatBytes(totalBytes)}
              </span>
              {adding && <Spinner />}
            </div>
            <div className="toolbar__actions">
              <Button size="sm" onClick={() => void pick()}>
                <Plus size={15} /> Add
              </Button>
              <Button size="sm" onClick={() => void pickFolder()}>
                <FolderOpen size={15} /> Folder
              </Button>
              <Button size="sm" danger onClick={onClear} disabled={busy}>
                <Trash2 size={15} /> Clear
              </Button>
            </div>
          </Glass>

          <div className="files fade-up">
            {files.map((f) => (
              <Tile key={f.id} file={f} job={latest.get(f.id)} onRemove={onRemove} onCompare={onCompare} />
            ))}
          </div>
        </>
      )}

      <Glass className="card fade-up">
        <div className="card__head">
          <div>
            <h2 className="card__title">
              <Sparkles size={16} /> Output
            </h2>
            <p className="card__sub">These settings apply to every image in the batch and are remembered.</p>
          </div>
        </div>
        <div className="opts">
          <div className="opts__row">
            <span className="opts__label">Format</span>
            <Segmented value={settings.format} options={FORMATS} onChange={(format) => void updateSettings({ format })} />
          </div>
          {keep && (
            <div className="opts__row">
              <span className="opts__label" />
              <span className="opts__note">
                Each file stays in its own format. Use this with background removal to only cut out the subject.
                {settings.removeBackground ? ' JPG originals are saved as PNG so the cut-out keeps its transparency.' : ''}
              </span>
            </div>
          )}
          {lossy && (
            <div className="opts__row">
              <span className="opts__label">Quality</span>
              <Range
                value={settings.quality}
                min={1}
                max={100}
                onChange={(quality) => void updateSettings({ quality })}
                format={(v) => `${v}%`}
              />
            </div>
          )}
          <div className="opts__row">
            <span className="opts__label">Size</span>
            <Select
              value={String(settings.maxSize)}
              options={SIZES}
              onChange={(v) => void updateSettings({ maxSize: Number(v) })}
              minWidth={190}
            />
            <span className="opts__note">Longest side. Images are never enlarged.</span>
          </div>

          <div className="opts__divider" />

          <div className="opts__row">
            <span className="opts__label">
              <span className="row">
                <Eraser size={14} /> Background
              </span>
            </span>
            <label className="toggle" onClick={(e) => e.preventDefault()}>
              <Switch on={settings.removeBackground} onChange={(removeBackground) => void updateSettings({ removeBackground })} />
              <span onClick={() => void updateSettings({ removeBackground: !settings.removeBackground })}>
                Remove the background
              </span>
            </label>
            {settings.removeBackground && (
              <Select
                value={settings.bgModel}
                options={MODELS}
                onChange={(bgModel) => void updateSettings({ bgModel })}
                minWidth={230}
              />
            )}
          </div>
          {settings.removeBackground && (
            <div className="opts__row">
              <span className="opts__label" />
              <span className="opts__note">
                Runs on this computer. The network is downloaded once, the first time it is used.
                {needsFill ? ' JPG cannot hold transparency, so the cut-out is placed on a solid colour:' : ''}
              </span>
              {needsFill && (
                <span className="row">
                  {FILLS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      className={`swatch${settings.bgFill === c.value ? ' is-active' : ''}`}
                      style={{ background: c.value }}
                      onClick={() => void updateSettings({ bgFill: c.value })}
                    />
                  ))}
                </span>
              )}
            </div>
          )}

          <div className="opts__divider" />

          <div className="opts__row">
            <span className="opts__label">Save to</span>
            <Segmented<OutputMode>
              value={settings.outputMode}
              options={[
                { value: 'beside', label: 'Beside the original' },
                { value: 'folder', label: 'A folder' }
              ]}
              onChange={(outputMode) => void updateSettings({ outputMode })}
            />
            {settings.outputMode === 'folder' && (
              <>
                <span className="path" title={settings.outputDir}>
                  {settings.outputDir}
                </span>
                <Button size="sm" onClick={() => void chooseOut()}>
                  <Folder size={14} /> Change
                </Button>
              </>
            )}
          </div>
          <div className="opts__row">
            <span className="opts__label">File name</span>
            <input
              className="input input--sm"
              style={{ width: 180 }}
              placeholder="suffix, e.g. -web"
              value={settings.suffix}
              onChange={(e) => void updateSettings({ suffix: e.target.value.replace(/[\\/:*?"<>|]/g, '') })}
            />
            <label className="toggle" onClick={(e) => e.preventDefault()}>
              <Switch on={settings.overwrite} onChange={(overwrite) => void updateSettings({ overwrite })} />
              <span onClick={() => void updateSettings({ overwrite: !settings.overwrite })}>Overwrite existing files</span>
            </label>
            {!settings.overwrite && <span className="opts__note">Otherwise "name (2).png" is used.</span>}
          </div>
        </div>
      </Glass>

      {good.length > 0 && (
        <Glass lg className="convertbar fade-up">
          <div className="convertbar__summary">
            <span className="convertbar__title">
              {good.length} {good.length === 1 ? 'image' : 'images'}
              {keep ? ', formats kept' : ` → ${FORMAT_LABELS[settings.format]}`}
              {settings.removeBackground ? ', background removed' : ''}
            </span>
            <span className="convertbar__sub">
              {settings.outputMode === 'folder'
                ? `Saved to ${settings.outputDir}`
                : keep
                  ? 'Saved in a folder named after each format, beside the originals'
                  : `Saved in a "${settings.format}" folder beside the originals`}
              {settings.maxSize ? ` · fit in ${settings.maxSize} px` : ''}
              {lossy ? ` · quality ${settings.quality}%` : ''}
            </span>
          </div>
          <Button variant="primary" size="lg" disabled={busy} onClick={() => void onConvert(good)}>
            {busy ? <Spinner /> : <Sparkles size={18} />}
            {busy ? 'Working…' : bgOnly ? 'Remove backgrounds' : settings.removeBackground ? 'Convert and cut out' : 'Convert'}
          </Button>
        </Glass>
      )}
    </>
  )
}

// Memoised: while a batch runs, the job list updates many times a second, and only the tiles whose
// own job changed should render (unchanged jobs keep their identity, see applyJobsPatch).
const Tile = memo(function Tile({
  file,
  job,
  onRemove,
  onCompare
}: {
  file: ImageFile
  job?: Job
  onRemove: (id: string) => void
  onCompare: (job: Job) => void
}): JSX.Element {
  const working = job && (job.status === 'queued' || job.status === 'working')
  const done = job?.status === 'done'
  const failed = job?.status === 'error'
  const shown = done && job.outputThumb ? job.outputThumb : file.thumb
  return (
    <Glass lg flat className={`tile${file.error ? ' tile--error' : ''}`}>
      <div className="tile__img checker">
        {shown ? <img src={shown} alt="" draggable={false} /> : <FileImage size={28} />}
        <Chip tone={done ? 'ok' : 'solid'} className="tile__badge">
          {done ? outputFormatName(job.output) : formatName(file.format)}
        </Chip>
        {!working && (
          <button className="tile__remove" title="Remove from list" onClick={() => onRemove(file.id)}>
            <X size={14} />
          </button>
        )}
        {working && (
          <div className="tile__state">
            {job.status === 'queued' ? 'Waiting' : STAGE_LABEL[job.stage ?? 'reading']}
            <Progress value={job.progress} state={job.status === 'queued' ? 'paused' : 'active'} />
          </div>
        )}
        {done && (
          <span className="tile__done" title="Converted">
            <Check size={15} strokeWidth={3} />
          </span>
        )}
        {failed && (
          <span className="tile__done tile__done--err" title={job.error}>
            <AlertCircle size={15} strokeWidth={2.5} />
          </span>
        )}
      </div>
      <div className="tile__name" title={file.path}>
        {file.name}
      </div>
      {file.error ? (
        <div className="tile__err">{file.error}</div>
      ) : (
        <div className="tile__meta">
          <span>
            {done ? `${job.width} × ${job.height}` : `${file.width} × ${file.height}`}
          </span>
          <span>
            {done ? (
              <>
                <b>{formatBytes(job.outputSize)}</b>
              </>
            ) : (
              formatBytes(file.size)
            )}
          </span>
        </div>
      )}
      {done && (
        <div className="tile__actions">
          <Button size="sm" variant="ghost" icon title="Compare before and after" onClick={() => onCompare(job)}>
            <Scaling size={15} />
          </Button>
          <Button size="sm" variant="ghost" icon title="Show in folder" onClick={() => void window.api.showInFolder(job.output!)}>
            <Folder size={15} />
          </Button>
        </div>
      )}
      {failed && <div className="tile__err">{job.error}</div>}
    </Glass>
  )
})
