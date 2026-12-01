import type { JSX } from 'react'
import { Eraser } from 'lucide-react'
import { Glass, Progress } from './ui'
import type { ModelProgress } from '@shared/types'

const NAMES = { quality: 'IS-Net (176 MB)', fast: 'U²-Net small (5 MB)' }

export function ModelOverlay({ progress }: { progress: ModelProgress }): JSX.Element {
  return (
    <div className="overlay">
      <Glass className="setup">
        <div className="setup__icon">
          <Eraser size={26} />
        </div>
        <h2 className="setup__title">Getting background removal ready</h2>
        <p className="setup__sub">
          The {NAMES[progress.model]} network is being downloaded to this computer. This happens once; afterwards
          background removal works offline.
        </p>
        <Progress value={progress.percent} state={progress.percent > 0 ? 'active' : 'indeterminate'} />
        <div className="setup__row">
          <span>{progress.stage}</span>
          <span>{progress.percent > 0 ? `${Math.round(progress.percent)}%` : ''}</span>
        </div>
      </Glass>
    </div>
  )
}
