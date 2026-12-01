import type { JSX, ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { animateKnob } from '../lib/useDrop'
import switchMap from '../assets/switch-map.png'
import '../styles/switch.css'

/**
 * Liquid-glass toggle. The track is a flat 50×14 capsule; the knob is a 30×20 clear capsule that
 * stands 3px proud of it top and bottom and 1px past each end, and travels with the squash-and-
 * stretch of `animateKnob`. Its look comes from `switch.css` and the `SwitchGlassFilter` below,
 * which Background.tsx mounts once inside the page's hidden SVG.
 */

const KNOB_TRAVEL = 22 // track 50 + 2px overhang - knob 30 (see .switch__knob in switch.css)

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }): JSX.Element {
  const knob = useRef<HTMLSpanElement>(null)
  const prev = useRef(on)
  useLayoutEffect(() => {
    const el = knob.current
    if (!el) return
    if (prev.current !== on) animateKnob(el, prev.current ? KNOB_TRAVEL : 0, on ? KNOB_TRAVEL : 0)
    else el.style.transform = `translateX(${on ? KNOB_TRAVEL : 0}px)`
    prev.current = on
  }, [on])
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`switch${on ? ' is-on' : ''}`}
      onClick={() => onChange(!on)}
    >
      <span ref={knob} className="switch__knob" aria-hidden="true" />
    </button>
  )
}

export function Toggle({
  label,
  on,
  onChange
}: {
  label: ReactNode
  on: boolean
  onChange: (v: boolean) => void
}): JSX.Element {
  return (
    <label className="toggle" onClick={(e) => e.preventDefault()}>
      <Switch on={on} onChange={onChange} />
      <span onClick={() => onChange(!on)}>{label}</span>
    </label>
  )
}

/**
 * The `#switch` backdrop filter, shared with the quality slider's knob (same 30×20 capsule). The
 * map (tools/glassmap.py) is stretched over the knob in
 * bounding-box units: the body is a mild true magnification of whatever lies beneath, and the rim
 * refracts OUTWARD so the edge shows what sits just beyond the knob. Over the ON track that leaves
 * a band of the page around the teal, which is what makes the knob read as clear glass rather than
 * a teal pill. Displacement is sampled per device pixel, so the field and the result are softened
 * by under half a pixel to keep the rim smooth at any display scale.
 */
export function SwitchGlassFilter(): JSX.Element {
  return (
    <filter id="switch" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
      <feImage href={switchMap} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="raw" />
      <feGaussianBlur in="raw" stdDeviation="0.008" result="map" />
      <feDisplacementMap in="SourceGraphic" in2="map" scale="1" xChannelSelector="R" yChannelSelector="G" result="bent" />
      <feGaussianBlur in="bent" stdDeviation="0.012" />
    </filter>
  )
}
