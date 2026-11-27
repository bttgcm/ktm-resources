import { useMemo, useState } from 'react'
import type { Track } from '../lib/gpx'
import { cumulativeDistances, totalAscentM } from '../lib/gpx'

interface Props {
  track: Track
  /** Called with the track-point index the user tapped on the profile. */
  onPickPoint: (index: number) => void
}

// Chart geometry in viewBox units; the SVG scales to its container width.
const W = 340
const H = 96
const PAD_X = 6
const PAD_TOP = 10
const PAD_BOTTOM = 16

/** Elevation profile of a track as an SVG area chart. */
export default function ElevationProfile({ track, onPickPoint }: Props) {
  const [hover, setHover] = useState<number | null>(null)

  const { dists, pts, minEle, maxEle, gain, totalKm } = useMemo(() => {
    const dists = cumulativeDistances(track.coordinates)
    const eles = track.elevations
    const minEle = Math.min(...eles)
    const maxEle = Math.max(...eles)
    // Give a flat track some vertical room to draw in.
    const span = Math.max(maxEle - minEle, 10)
    const x = (km: number) =>
      PAD_X + (km / Math.max(dists[dists.length - 1], 0.001)) * (W - 2 * PAD_X)
    const y = (ele: number) =>
      PAD_TOP + (1 - (ele - minEle) / span) * (H - PAD_TOP - PAD_BOTTOM)
    const pts = track.coordinates.map((_, i) => [x(dists[i]), y(eles[i])] as const)
    return {
      dists,
      pts,
      minEle,
      maxEle,
      gain: totalAscentM(eles),
      totalKm: dists[dists.length - 1],
    }
  }, [track])

  const line = pts.map((p) => p.join(',')).join(' ')
  const area = `${PAD_X},${H - PAD_BOTTOM} ${line} ${W - PAD_X},${H - PAD_BOTTOM}`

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
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        onMouseMove={(e) => setHover(indexAt(e.currentTarget, e.clientX))}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => onPickPoint(indexAt(e.currentTarget, e.clientX))}
      >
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
