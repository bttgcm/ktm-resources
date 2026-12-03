// Cycling tracks: GPX files recorded with a phone app and dropped into the
// project-root `tracks/` folder. The Vite dev server / build serves them at
// /tracks/<file>.gpx with an auto-generated /tracks/index.json manifest.

export interface Track {
  /** Track name, from the GPX metadata (falls back to the file name). */
  name: string
  /** File name inside the tracks folder, e.g. '27_Nov_2026,_08_41_30.gpx'. */
  file: string
  /** Track points as [lng, lat], in order. */
  coordinates: [number, number][]
  /** Elevation in metres per track point, same order as `coordinates`
   * (0 where the GPX file has no <ele>). */
  elevations: number[]
  /** Approximate path length in km (haversine sum). */
  distanceKm: number
}

/** Fetch the manifest and every GPX file it lists. */
export async function loadTracks(): Promise<Track[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}tracks/index.json`)
  if (!res.ok) return []
  const { tracks } = (await res.json()) as { tracks: string[] }
  const parsed = await Promise.all(
    (tracks ?? []).map(async (file) => {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}tracks/${encodeURIComponent(file)}`)
        if (!r.ok) return null
        return parseGpx(await r.text(), file)
      } catch {
        return null
      }
    }),
  )
  return parsed.filter((t): t is Track => t !== null && t.coordinates.length > 1)
}

/** Parse a GPX document into a Track. Only <trkpt> points are used. */
function parseGpx(xml: string, file: string): Track {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error(`Invalid GPX: ${file}`)
  }

  const coordinates: [number, number][] = []
  const elevations: number[] = []
  for (const pt of Array.from(doc.getElementsByTagName('trkpt'))) {
    const lat = Number(pt.getAttribute('lat'))
    const lng = Number(pt.getAttribute('lon'))
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      coordinates.push([lng, lat])
      const ele = Number(pt.querySelector('ele')?.textContent)
      elevations.push(Number.isFinite(ele) ? ele : 0)
    }
  }

  // Prefer the <trk><name>, fall back to <metadata><name>, then the file name.
  const trkName = doc.querySelector('trk > name')?.textContent?.trim()
  const metaName = doc.querySelector('metadata > name')?.textContent?.trim()
  const name = trkName || metaName || file.replace(/\.gpx$/i, '')

  return { name, file, coordinates, elevations, distanceKm: pathLengthKm(coordinates) }
}

/** Great-circle distance between two [lng, lat] points, in km. */
function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b[1] - a[1])
  const dLng = toRad(b[0] - a[0])
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

function pathLengthKm(coordinates: [number, number][]): number {
  let total = 0
  for (let i = 1; i < coordinates.length; i++) {
    total += haversineKm(coordinates[i - 1], coordinates[i])
  }
  return Math.round(total * 10) / 10
}

/** Cumulative distance in km at each track point (index-aligned with it). */
export function cumulativeDistances(coordinates: [number, number][]): number[] {
  const dists: number[] = [0]
  for (let i = 1; i < coordinates.length; i++) {
    dists.push(dists[i - 1] + haversineKm(coordinates[i - 1], coordinates[i]))
  }
  return dists
}

/** Total ascent in metres (sum of positive elevation deltas). */
export function totalAscentM(elevations: number[]): number {
  let gain = 0
  for (let i = 1; i < elevations.length; i++) {
    const d = elevations[i] - elevations[i - 1]
    if (d > 0) gain += d
  }
  return Math.round(gain)
}

/** Tracks as a GeoJSON FeatureCollection for MapLibre. */
export function tracksToGeoJSON(tracks: Track[]) {
  return {
    type: 'FeatureCollection' as const,
    features: tracks.map((t) => ({
      type: 'Feature' as const,
      properties: { name: t.name, file: t.file, distanceKm: t.distanceKm },
      geometry: { type: 'LineString' as const, coordinates: t.coordinates },
    })),
  }
}
