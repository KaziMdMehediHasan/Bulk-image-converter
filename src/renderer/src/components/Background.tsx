import type { JSX } from 'react'
import lensMap from '../assets/lens-map.png'
import bubbleMap from '../assets/bubble-map.png'
import edgeMap from '../assets/edge-map.png'
import { SwitchGlassFilter } from './Switch'

/**
 * A flat page colour with a whisper of grain, plus the SVG filter that gives the sliding pill its
 * water-drop edge. The filter is referenced from CSS as `url(#lens)` inside backdrop-filter: the
 * displacement image is a pill-shaped field that pulls whatever lies under the rim inwards, so the
 * backdrop bends around the edge like light through the curved side of a drop. Bounding-box units
 * stretch the one image over pills of any size.
 */
export function Background(): JSX.Element {
  return (
    <div className="bg" aria-hidden="true">
      <div className="bg__noise" />
      <svg width="0" height="0" style={{ position: 'absolute' }} focusable="false">
        <filter id="lens" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage href={lensMap} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0.5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <SwitchGlassFilter />
        {/* Scroll-edge glass (tools/edgemap.py), applied as a `filter` on the scroller itself. In a thin
            band at its top and bottom the content is shown as a glass rim shows it: a mirror of the strip
            just inside the band, folded on the band's inner line and kept subtle, with a touch of light on
            the rim; the scroller's mask fade (global.css) softens the edge itself. It has to be a filter,
            not a backdrop-filter: over Mica/Acrylic the page is translucent and a backdrop filter composites
            its bent copy over the original, doubling every line.
            Cost: every primitive that does work is confined to its band with a primitive subregion, and the
            middle of the scroller is passed through untouched, so the GPU touches ~9% of the pixels
            instead of all of them on every scrolled frame (this alone halved the frame time before).
            Chromium scales both displacement axes by the element's width, so the scale is
            112px / 1040px: full green reaches 56px on a 1040px scroller. */}
        <filter id="scroll-edge" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage href={edgeMap} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map" />
          <ScrollEdgeBand id="t" y={0} height={0.046} scale={0.1077} />
          <ScrollEdgeBand id="b" y={0.954} height={0.046} scale={0.1077} />
          {/* The untouched middle is the source with the bands' own rectangles cut out ("out" against
              the bands' opaque floods), rather than a crop to a third rectangle: a band boundary falls on
              a fractional device pixel, and two rectangles rounded outward onto the same row painted a
              translucent card twice there, which showed as a light hairline across the content. */}
          <feMerge result="bands">
            <feMergeNode in="white-t" />
            <feMergeNode in="white-b" />
          </feMerge>
          <feComposite in="SourceGraphic" in2="bands" operator="out" result="mid" />
          <feMerge>
            <feMergeNode in="mid" />
            <feMergeNode in="shaped-t" />
            <feMergeNode in="sheen-t" />
            <feMergeNode in="shaped-b" />
            <feMergeNode in="sheen-b" />
          </feMerge>
        </filter>
        {/* Selection pills (nav, segmented controls, dropdown highlight): a clear capsule laid OVER the
            active option. The bubble field pulls the backdrop toward the centre with a magnitude that
            is zero in the middle and rises steeply toward the edge, so the label stays crisp while the
            bar's edge and the label's extremes bend like light through the wall of a drop.
            Chromium scales both displacement axes by the element's width, so useDrop tags each pill
            with a width bucket and the matching filter keeps the bend at ~12px on every pill. */}
        <filter id="glass-s" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage href={bubbleMap} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="raw" />
          <feGaussianBlur in="raw" stdDeviation="0.006" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0.1185" xChannelSelector="R" yChannelSelector="G" result="bent" />
          <feGaussianBlur in="bent" stdDeviation="0.004" />
        </filter>
        <filter id="glass-m" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage href={bubbleMap} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="raw" />
          <feGaussianBlur in="raw" stdDeviation="0.006" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0.1185" xChannelSelector="R" yChannelSelector="G" result="bent" />
          <feGaussianBlur in="bent" stdDeviation="0.004" />
        </filter>
        <filter id="glass-l" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage href={bubbleMap} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="raw" />
          <feGaussianBlur in="raw" stdDeviation="0.006" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0.1185" xChannelSelector="R" yChannelSelector="G" result="bent" />
          <feGaussianBlur in="bent" stdDeviation="0.004" />
        </filter>
        <filter id="glass-xl" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage href={bubbleMap} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="raw" />
          <feGaussianBlur in="raw" stdDeviation="0.006" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0.1185" xChannelSelector="R" yChannelSelector="G" result="bent" />
          <feGaussianBlur in="bent" stdDeviation="0.004" />
        </filter>
        <filter id="glass-xxl" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage href={bubbleMap} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="raw" />
          <feGaussianBlur in="raw" stdDeviation="0.006" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0.1185" xChannelSelector="R" yChannelSelector="G" result="bent" />
          <feGaussianBlur in="bent" stdDeviation="0.004" />
        </filter>
      </svg>
    </div>
  )
}

/**
 * One scroll-edge band of the #scroll-edge filter, confined to the subregion [y, y + height] of the
 * scroller (bounding-box units). Reads the stretched map ("map") and the source, and leaves
 * `shaped-<id>` (the bent, weighted content) and `sheen-<id>` (the rim light) for the merge.
 * The map's blue channel is the edge coverage (0 in the middle, 1 at the very edge). As a white
 * image with that alpha every channel equals the coverage, so arithmetic composites can scale by it:
 * the bent content is dimmed to 55% at the edge and, inside the band, weighted by its own opacity
 * once more, so solid content and text keep their strength while a card's drop shadow (what the band
 * mirrors when a card rests at an edge) all but vanishes instead of smearing as a grey glow.
 */
function ScrollEdgeBand({ id, y, height, scale }: { id: string; y: number; height: number; scale: number }): JSX.Element {
  const r = { x: 0, y, width: 1, height }
  return (
    <>
      <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="G" {...r} result={`bent-${id}`} />
      <feColorMatrix in="map" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 2 0 -1" {...r} result={`coverA-${id}`} />
      <feFlood floodColor="#ffffff" floodOpacity="1" {...r} result={`white-${id}`} />
      <feComposite in={`white-${id}`} in2={`coverA-${id}`} operator="in" result={`cover-${id}`} />
      <feComposite in={`bent-${id}`} in2={`cover-${id}`} operator="arithmetic" k1="-0.45" k2="1" k3="0" k4="0" result={`faded-${id}`} />
      <feComposite in={`white-${id}`} in2={`bent-${id}`} operator="in" result={`alpha-${id}`} />
      <feComposite in={`faded-${id}`} in2={`alpha-${id}`} operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result={`weighted-${id}`} />
      <feComposite in={`faded-${id}`} in2={`cover-${id}`} operator="arithmetic" k1="-1" k2="1" k3="0" k4="0" result={`outside-${id}`} />
      <feComposite in={`weighted-${id}`} in2={`cover-${id}`} operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result={`inside-${id}`} />
      <feComposite in={`outside-${id}`} in2={`inside-${id}`} operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result={`shaped-${id}`} />
      <feFlood floodColor="#ffffff" floodOpacity="0.08" {...r} result={`dim-${id}`} />
      <feComposite in={`dim-${id}`} in2={`coverA-${id}`} operator="in" result={`sheenBand-${id}`} />
      <feComposite in={`sheenBand-${id}`} in2={`bent-${id}`} operator="in" result={`sheen-${id}`} />
    </>
  )
}
