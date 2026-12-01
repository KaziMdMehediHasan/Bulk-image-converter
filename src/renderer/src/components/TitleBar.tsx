import type { JSX } from 'react'
import { useEffect, useState } from 'react'
import { Copy, Gem, Minus, Square, X } from 'lucide-react'

export function TitleBar(): JSX.Element {
  const isMac = window.api.platform === 'darwin'
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    void window.api.windowIsMaximized().then(setMaximized)
    return window.api.onWindowMaximized(setMaximized)
  }, [])

  return (
    <header className={`titlebar${isMac ? ' titlebar--mac' : ''}`}>
      <div className="titlebar__brand">
        <span className="titlebar__logo">
          <Gem size={13} strokeWidth={2.5} />
        </span>
        Facet
      </div>
      {!isMac && (
        <div className="winctl">
          <button className="winctl__btn" title="Minimize" onClick={() => void window.api.windowMinimize()}>
            <Minus size={15} />
          </button>
          <button
            className="winctl__btn"
            title={maximized ? 'Restore' : 'Maximize'}
            onClick={() => void window.api.windowToggleMaximize()}
          >
            {maximized ? <Copy size={13} style={{ transform: 'scaleX(-1)' }} /> : <Square size={13} />}
          </button>
          <button className="winctl__btn winctl__btn--close" title="Close" onClick={() => void window.api.windowClose()}>
            <X size={16} />
          </button>
        </div>
      )}
    </header>
  )
}
