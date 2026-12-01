import type { JSX } from 'react'
import { Images, ListChecks, Settings } from 'lucide-react'
import { Glass } from './ui'
import { useDrop } from '../lib/useDrop'
import type { Tab } from '../store'

const items: { id: Tab; label: string; icon: JSX.Element }[] = [
  { id: 'convert', label: 'Convert', icon: <Images size={16} /> },
  { id: 'results', label: 'Results', icon: <ListChecks size={16} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={16} /> }
]

export function Nav({
  tab,
  onChange,
  badges
}: {
  tab: Tab
  onChange: (t: Tab) => void
  badges: Partial<Record<Tab, number>>
}): JSX.Element {
  const dropRef = useDrop(tab)
  return (
    <Glass pill liquid className="nav">
      <div ref={dropRef} className="drop" aria-hidden="true" />
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          data-key={it.id}
          className={`nav__item${tab === it.id ? ' is-active' : ''}`}
          onClick={() => onChange(it.id)}
        >
          {it.icon}
          {it.label}
          {badges[it.id] ? <span className="nav__badge">{badges[it.id]}</span> : null}
        </button>
      ))}
    </Glass>
  )
}
