import { useEffect, useRef, useState } from 'react'
import maplibregl, { Map as MlMap, Marker, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Venue } from '../lib/types'
import type { Track } from '../lib/gpx'
import { tracksToGeoJSON } from '../lib/gpx'
import { categoryColor, CYCLING_COLOR } from '../lib/categories'
import ElevationProfile from './ElevationProfile'

interface Props {
  venues: Venue[]
  tracks: Track[]
  focusTracks: boolean
  selectedTrack: string | null
  selectedId: string | null
  adding: boolean
  pendingLocation: { lng: number; lat: number } | null
  onPickLocation: (lngLat: { lng: number; lat: number }) => void
  onSelect: (id: string) => void
  onSelectTrack: (file: string | null) => void
}

const KTMCENTER: [number, number] = [85.324, 27.7172]

// Yomari-shaped map marker, based on the real photo in /graphic:
// plump asymmetric body, a narrow bent neck at the top ending in a
// small kinked two-point tip (the pinched dough end), and a long
// gently curved spike at the bottom anchored at the map location.
function yomariElement(color: string, selected: boolean): HTMLElement {
  const el = document.createElement('div')
  el.className = 'yomari-marker' + (selected ? ' selected' : '')
  const face = color.toLowerCase() !== '#0a0a0a'
  el.innerHTML = `
    <svg width="30" height="38" viewBox="0 0 32 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="M16 39.5
           C 10 33, 5.5 26, 5.5 17
           C 5.5 11, 11 7, 13.6 2.6
           C 14.4 3.8, 15 4.7, 15.6 5.6
           C 16.2 4.6, 17 3.6, 17.4 3.4
           C 17.5 4.6, 17.9 5.4, 18.5 6
           C 23 7.5, 26.5 10.5, 26.5 17
           C 26.5 26, 22 33, 16 39.5 Z"
        fill="${color}"
      />
      <ellipse cx="11" cy="14" rx="2.6" ry="5" transform="rotate(15 11 14)" fill="rgba(255,255,255,0.3)" />
      ${
        face
          ? `<circle cx="13.5" cy="20.5" r="1.4" fill="rgba(0,0,0,0.75)" />
             <circle cx="18.5" cy="20.5" r="1.4" fill="rgba(0,0,0,0.75)" />
             <path d="M13 24 Q 16 27.5 19 24" fill="none" stroke="rgba(0,0,0,0.75)" stroke-width="1.6" stroke-linecap="round" />`
          : ''
      }
    </svg>`
  return el
}

export default function Map({
  venues,
  tracks,
  focusTracks,
  selectedTrack,
  selectedId,
  adding,
  pendingLocation,
  onPickLocation,
  onSelect,
  onSelectTrack,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const markersRef = useRef<Marker[]>([])
  const pendingMarkerRef = useRef<Marker | null>(null)
  const pickMarkerRef = useRef<Marker | null>(null)
  // Elevation profile: picked point index + user-hidden flag.
  const [pickedIdx, setPickedIdx] = useState<number | null>(null)
  const [elevHidden, setElevHidden] = useState(false)
  // Keep latest callbacks/flags in a ref so the click listener added once
  // on map init always calls the current ones without re-binding.
  const stateRef = useRef({ adding, onPickLocation, onSelect, onSelectTrack })
  stateRef.current = { adding, onPickLocation, onSelect, onSelectTrack }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = new MlMap({
      container: containerRef.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: KTMCENTER,
      zoom: 12,
    })
    mapRef.current = map
    map.on('click', (e) => {
      if (!stateRef.current.adding) return
      stateRef.current.onPickLocation({ lng: e.lngLat.lng, lat: e.lngLat.lat })
    })
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Venue markers: rebuilt on venues/selection change (dataset is small).
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = venues
      // Skip rows with missing/bad coordinates so one bad record
      // (e.g. from a CSV import) can never break the whole map.
      .filter((v) => Number.isFinite(v.lng) && Number.isFinite(v.lat))
      .map((v) => {
      const marker = new Marker({
        element: yomariElement(
          v.id === selectedId ? '#0a0a0a' : categoryColor(v.category),
          v.id === selectedId,
        ),
        anchor: 'bottom',
      })
        .setLngLat([v.lng, v.lat])
        .addTo(map)
      marker.getElement().addEventListener('click', (e) => {
        e.stopPropagation()
        stateRef.current.onSelect(v.id)
      })
      return marker
    })
  }, [venues, selectedId])

  // Cycling tracks: a GeoJSON line layer, kept in sync with the `tracks` prop.
  // Empty `tracks` removes the layers; non-empty adds/updates them.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const applyTracks = () => {
      if (tracks.length === 0) {
        if (map.getSource('tracks')) {
          map.off('click', 'tracks-line', onTrackClick)
          map.off('mouseenter', 'tracks-line', onTrackEnter)
          map.off('mouseleave', 'tracks-line', onTrackLeave)
          map.removeLayer('tracks-line')
          map.removeLayer('tracks-selected')
          map.removeLayer('tracks-casing')
          map.removeSource('tracks')
        }
        return
      }

      const data = tracksToGeoJSON(tracks)
      if (map.getSource('tracks')) {
        ;(map.getSource('tracks') as GeoJSONSource).setData(data)
        return
      }
      map.addSource('tracks', { type: 'geojson', data })
      map.addLayer({
        id: 'tracks-casing',
        type: 'line',
        source: 'tracks',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.6 },
      })
      map.addLayer({
        id: 'tracks-line',
        type: 'line',
        source: 'tracks',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': CYCLING_COLOR, 'line-width': 3.5, 'line-opacity': 0.95 },
      })
      // Highlight overlay for the selected track; filter is updated by the
      // selectedTrack effect below (matches nothing when nothing is selected).
      map.addLayer({
        id: 'tracks-selected',
        type: 'line',
        source: 'tracks',
        filter: ['==', ['get', 'file'], ''],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#0a0a0a', 'line-width': 5.5, 'line-opacity': 0.9 },
      })
      map.on('click', 'tracks-line', onTrackClick)
      map.on('mouseenter', 'tracks-line', onTrackEnter)
      map.on('mouseleave', 'tracks-line', onTrackLeave)
    }

    function onTrackClick(e: maplibregl.MapLayerMouseEvent) {
      const file = e.features?.[0]?.properties?.file
      if (typeof file === 'string') stateRef.current.onSelectTrack(file)
    }
    function onTrackEnter() {
      map!.getCanvas().style.cursor = 'pointer'
    }
    function onTrackLeave() {
      map!.getCanvas().style.cursor = stateRef.current.adding ? 'crosshair' : ''
    }

    if (map.isStyleLoaded()) {
      applyTracks()
    } else {
      map.once('load', applyTracks)
    }
  }, [tracks])

  // Zoom to fit the tracks when entering the cycling category.
  useEffect(() => {
    const map = mapRef.current
    if (!focusTracks || tracks.length === 0 || !map) return
    const bounds = new maplibregl.LngLatBounds()
    tracks.forEach((t) => t.coordinates.forEach((c) => bounds.extend(c)))
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 800 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTracks])

  // Highlight the selected track's line.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !map.getLayer('tracks-selected')) return
    map.setFilter('tracks-selected', ['==', ['get', 'file'], selectedTrack ?? ''])
  }, [selectedTrack, tracks])

  // Fly to fit the selected track (mirrors the venue fly-to).
  useEffect(() => {
    const map = mapRef.current
    if (!selectedTrack || !map) return
    const t = tracks.find((x) => x.file === selectedTrack)
    if (!t || t.coordinates.length === 0) return
    const bounds = new maplibregl.LngLatBounds()
    t.coordinates.forEach((c) => bounds.extend(c))
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 80, maxZoom: 15, duration: 800 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTrack])

  // "Placing" marker while adding a venue.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (pendingLocation) {
      if (!pendingMarkerRef.current) {
        // Position must be set BEFORE addTo(): MapLibre reads the marker
        // coordinates when adding it to the map.
        pendingMarkerRef.current = new Marker({ color: '#f59e0b' })
          .setLngLat([pendingLocation.lng, pendingLocation.lat])
          .addTo(map)
      } else {
        pendingMarkerRef.current.setLngLat([pendingLocation.lng, pendingLocation.lat])
      }
    } else if (pendingMarkerRef.current) {
      pendingMarkerRef.current.remove()
      pendingMarkerRef.current = null
    }
  }, [pendingLocation])

  // Fly to the selected venue.
  useEffect(() => {
    if (!selectedId) return
    const v = venues.find((x) => x.id === selectedId)
    const map = mapRef.current
    if (v && map) map.flyTo({ center: [v.lng, v.lat], zoom: Math.max(map.getZoom(), 14) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  // Crosshair cursor in add mode.
  useEffect(() => {
    const map = mapRef.current
    if (map) map.getCanvas().style.cursor = adding ? 'crosshair' : ''
  }, [adding])

  // Elevation profile: reset hide/pick state when the selection changes.
  useEffect(() => {
    setElevHidden(false)
    setPickedIdx(null)
  }, [selectedTrack])

  // Marker + fly-to for the point picked on the elevation profile.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const t = selectedTrack ? tracks.find((x) => x.file === selectedTrack) : null
    if (pickedIdx == null || !t) {
      pickMarkerRef.current?.remove()
      pickMarkerRef.current = null
      return
    }
    const c = t.coordinates[pickedIdx]
    if (!c) return
    if (!pickMarkerRef.current) {
      pickMarkerRef.current = new Marker({ color: '#0a0a0a' }).setLngLat(c).addTo(map)
    } else {
      pickMarkerRef.current.setLngLat(c)
    }
    map.flyTo({ center: c, zoom: Math.max(map.getZoom(), 15), duration: 600 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedIdx, selectedTrack])

  const selectedTrackObj = selectedTrack
    ? (tracks.find((t) => t.file === selectedTrack) ?? null)
    : null

  return (
    <>
      <div ref={containerRef} className="map" />
      {selectedTrackObj && !elevHidden && (
        <div className="elev-overlay">
          <div className="elev-head">
            <span>Elevation profile</span>
            <button
              className="elev-close"
              onClick={() => setElevHidden(true)}
              aria-label="Hide elevation profile"
            >
              ✕
            </button>
          </div>
          <ElevationProfile track={selectedTrackObj} onPickPoint={setPickedIdx} />
        </div>
      )}
    </>
  )
}
