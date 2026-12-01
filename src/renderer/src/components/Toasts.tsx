import type { JSX } from 'react'
import { AlertCircle, Check, Info } from 'lucide-react'
import { Glass } from './ui'
import type { ToastKind } from '../store'

export interface ToastItem {
  id: number
  message: string
  kind: ToastKind
}

export function Toasts({ items }: { items: ToastItem[] }): JSX.Element {
  return (
    <div className="toasts">
      {items.map((t) => (
        <Glass pill key={t.id} className={`toast toast--${t.kind}`}>
          {t.kind === 'ok' ? <Check size={16} /> : t.kind === 'err' ? <AlertCircle size={16} /> : <Info size={16} />}
          {t.message}
        </Glass>
      ))}
    </div>
  )
}
