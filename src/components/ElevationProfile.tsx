import { useMemo, useState } from 'react'
import type { Track } from '../lib/gpx'
import { cumulativeDistances, totalAscentM } from '../lib/gpx'

interface Props {
  track: Track
  /** Called with the track-point index the user tapped on the profile. */
  onPickPoint: (index: number) => void
}

// Chart geometry in viewBox units; the SVG scales to its container width.
// PAD_LEFT reserves room for the y-axis labels, which are rendered as HTML
// on top of the chart so they stay crisp under the non-uniform SVG scaling.
const W = 340
const H = 96
const PAD_LEFT = 42
const PAD_X = 6
const PAD_TOP = 10
const PAD_BOTTOM = 16

/** Elevation profile of a track as an SVG area chart with a y-axis. */
export default function ElevationProfile({ track, onPickPoint }: Props) {
  const [hover, setHover] = useState<number | null>(null)

  const { dists, pts, minEle, maxEle, gain, totalKm, ticks } = useMemo(() => {
    const dists = cumulativeDistances(track.coordinates)
    const eles = track.elevations
    const minEle = Math.min(...eles)
    const maxEle = Math.max(...eles)
    // Give a flat track some vertical room to draw in.
    const span = Math.max(maxEle - minEle, 10)
    const x = (km: number) =>
      PAD_LEFT +
      (km / Math.max(dists[dists.length - 1], 0.001)) * (W - PAD_LEFT - PAD_X)
    const y = (ele: number) =>
      PAD_TOP + (1 - (ele - minEle) / span) * (H - PAD_TOP - PAD_BOTTOM)
    const pts = track.coordinates.map((_, i) => [x(dists[i]), y(eles[i])] as const)
    // Three y-axis ticks: max, middle, min elevation.
    const tickEles = [maxEle, (maxEle + minEle) / 2, minEle]
    const ticks = tickEles.map((ele) => ({ ele, y: y(ele) }))
    return {
      dists,
      pts,
      minEle,
      maxEle,
      gain: totalAscentM(eles),
      totalKm: dists[dists.length - 1],
      ticks,
    }
  }, [track])

  const line = pts.map((p) => p.join(',')).join(' ')
  const area = `${PAD_LEFT},${H - PAD_BOTTOM} ${line} ${W - PAD_X},${H - PAD_BOTTOM}`

  // SVG user units → track point index for hover/tap.
  function indexAt(svg: SVGSVGElement, clientX: number): number {
    const rect = svg.getBoundingClientRect()
    const vx = ((clientX - rect.left) / rect.width) * W
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < pts.length; i++) {
      const d = Math.abs(pts[i][0] - vx)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  const hi = hover != null ? pts[hover] : null

  return (
    <div className="elev-profile">
      <div className="elev-plot">
        <div className="elev-ylabels" aria-hidden="true">
          {ticks.map((t, i) => (
            <span key={i} style={{ top: `${(t.y / H) * 100}%` }}>
              {Math.round(t.ele)} m
            </span>
          ))}
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          onMouseMove={(e) => setHover(indexAt(e.currentTarget, e.clientX))}
          onMouseLeave={() => setHover(null)}
          onClick={(e) => onPickPoint(indexAt(e.currentTarget, e.clientX))}
        >
          {/* horizontal gridlines at the y-axis ticks */}
          {ticks.map((t, i) => (
            <line
              key={i}
              x1={PAD_LEFT}
              x2={W - PAD_X}
              y1={t.y}
              y2={t.y}
              stroke="#e5e7eb"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polygon points={area} fill={CYCLING_FILL} opacity={0.25} />
          <polyline
            points={line}
            fill="none"
            stroke={CYCLING_FILL}
            strokeWidth={1.6}
            vectorEffect="non-scaling-stroke"
          />
          {hi && (
            <line
              x1={hi[0]}
              y1={PAD_TOP}
              x2={hi[0]}
              y2={H - PAD_BOTTOM}
              stroke="#0a0a0a"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </div>
      <div className="elev-stats">
        <span>
          {hover != null
            ? `${dists[hover].toFixed(1)} km · ${Math.round(track.elevations[hover])} m`
            : `↗ ${gain} m ascent`}
        </span>
        <span>
          {Math.round(minEle)}–{Math.round(maxEle)} m · {totalKm.toFixed(1)} km
        </span>
      </div>
    </div>
  )
}

const CYCLING_FILL = '#1d4ed8'
