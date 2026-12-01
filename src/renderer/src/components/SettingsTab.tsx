import type { JSX } from 'react'
import { useEffect, useState, type ReactNode } from 'react'
import { Check, Cpu, Download, Eraser, Info, Palette, Settings as SettingsIcon } from 'lucide-react'
import { Button, Glass, Segmented, Select, Spinner } from './ui'
import { useApp } from '../store'
import type { AppInfo, BgModel, Effects, ModelStatus, Theme, WindowEffect } from '@shared/types'

// Defined at module scope on purpose: a component created inside the render function would be a
// new type on every settings change, remounting every control (and killing their animations).
function Setting({ label, hint, children }: { label: string; hint?: string; children: ReactNode }): JSX.Element {
  return (
    <div className="setting">
      <div className="setting__text">
        <div className="setting__label">{label}</div>
        {hint && <div className="setting__hint">{hint}</div>}
      </div>
      <div className="setting__ctl">{children}</div>
    </div>
  )
}

const MODEL_NAMES: Record<BgModel, string> = { quality: 'Quality · IS-Net', fast: 'Fast · U²-Net small' }

function ModelRow({ model }: { model: BgModel }): JSX.Element {
  const { toast } = useApp()
  const [status, setStatus] = useState<ModelStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const refresh = (): Promise<void> => window.api.modelStatus(model).then(setStatus)
  useEffect(() => {
    void refresh()
    return window.api.onModelProgress((p) => {
      if (p.model === model && (p.percent >= 100 || p.error)) void refresh()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model])
  const download = async (): Promise<void> => {
    setBusy(true)
    try {
      setStatus(await window.api.ensureModel(model))
      toast(`${MODEL_NAMES[model]} is ready`, 'ok')
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Setting
      label={MODEL_NAMES[model]}
      hint={status ? `${status.sizeMB} MB · ${status.ready ? 'downloaded' : 'not downloaded yet'}` : ''}
    >
      {status?.ready ? (
        <span className="kv">
          <Check size={15} style={{ color: 'var(--ok)' }} /> Ready
        </span>
      ) : (
        <Button size="sm" disabled={busy} onClick={() => void download()}>
          {busy ? <Spinner /> : <Download size={14} />} Download now
        </Button>
      )}
    </Setting>
  )
}

export function SettingsTab(): JSX.Element {
  const { settings, updateSettings } = useApp()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const isWin = window.api.platform === 'win32'
  const isMac = window.api.platform === 'darwin'

  useEffect(() => {
    void window.api.getAppInfo().then(setInfo)
  }, [])

  return (
    <>
      <Glass className="card fade-up">
        <div className="card__head">
          <h2 className="card__title">
            <Palette size={16} /> Appearance
          </h2>
        </div>
        <Setting label="Theme">
          <Segmented<Theme>
            value={settings.theme}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' }
            ]}
            onChange={(theme) => void updateSettings({ theme })}
          />
        </Setting>
        {(isWin || isMac) && (
          <Setting
            label="Window material"
            hint={isMac ? 'Lets the desktop show through the glass, drawn by macOS.' : 'Lets the desktop show through the glass on Windows 11.'}
          >
            <Segmented<WindowEffect>
              value={settings.windowEffect}
              options={[
                { value: 'none', label: 'Solid' },
                { value: 'mica', label: isMac ? 'Tinted' : 'Mica' },
                { value: 'acrylic', label: isMac ? 'Frosted' : 'Acrylic' }
              ]}
              onChange={(windowEffect) => void updateSettings({ windowEffect })}
            />
          </Setting>
        )}
        <Setting label="Effects" hint="Auto turns the ambient motion and refraction off on small machines.">
          <Segmented<Effects>
            value={settings.effects}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'full', label: 'Full' },
              { value: 'lite', label: 'Lite' }
            ]}
            onChange={(effects) => void updateSettings({ effects })}
          />
        </Setting>
      </Glass>

      <Glass className="card fade-up">
        <div className="card__head">
          <h2 className="card__title">
            <Cpu size={16} /> Performance
          </h2>
        </div>
        <Setting label="Parallel conversions" hint="Background removal always runs one image at a time regardless.">
          <Select
            value={String(settings.maxConcurrent)}
            options={[1, 2, 3, 4, 6, 8].map((n) => ({ value: String(n), label: `${n} at a time` }))}
            onChange={(v) => void updateSettings({ maxConcurrent: Number(v) })}
            minWidth={140}
          />
        </Setting>
      </Glass>

      <Glass className="card fade-up">
        <div className="card__head">
          <div>
            <h2 className="card__title">
              <Eraser size={16} /> Background removal models
            </h2>
            <p className="card__sub">
              Open-source segmentation networks from the rembg project, run locally with ONNX Runtime. Nothing leaves
              this computer.
            </p>
          </div>
        </div>
        <ModelRow model="quality" />
        <ModelRow model="fast" />
      </Glass>

      <Glass className="card fade-up">
        <div className="card__head">
          <h2 className="card__title">
            <Info size={16} /> About
          </h2>
        </div>
        <div className="stack">
          <div className="kv">
            <SettingsIcon size={14} className="muted" /> Facet <span className="kv__v">{info?.version ?? '…'}</span>
          </div>
          <div className="kv">
            <span className="muted">Image engine</span> <span className="kv__v">sharp {info?.sharp ?? '…'} (libvips)</span>
          </div>
          <div className="kv">
            <span className="muted">Data folder</span>
            <span className="kv__v sel" style={{ userSelect: 'text' }}>
              {info?.userData ?? '…'}
            </span>
          </div>
        </div>
      </Glass>
    </>
  )
}
