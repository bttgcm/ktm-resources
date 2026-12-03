import { useEffect, useRef, useState } from 'react'
import maplibregl, { Map as MlMap, Marker, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Venue } from '../lib/types'
import type { Track } from '../lib/gpx'
import { tracksToGeoJSON } from '../lib/gpx'
import { categoryColor, CYCLING_COLOR } from '../lib/categories'

interface Props {
  venues: Venue[]
  tracks: Track[]
  focusTracks: boolean
  selectedTrack: string | null
  /** Index of the track point picked on the elevation profile (or null). */
  pickPoint: number | null
  /** The track the pickPoint refers to (or null). */
  pickTrack: Track | null
  selectedId: string | null
  adding: boolean
  pendingLocation: { lng: number; lat: number } | null
  onPickLocation: (lngLat: { lng: number; lat: number }) => void
  onSelect: (id: string) => void
  onSelectTrack: (file: string | null) => void
}

const KTMCENTER: [number, number] = [85.324, 27.7172]

// --- Shops & amenities from OpenStreetMap (Overpass API) ---
// Loaded on demand for the current map view once the user zooms in far
// enough; results are cached so panning back re-shows them for free.
const MIN_POI_ZOOM = 14
const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]
const AMENITY_KINDS =
  'restaurant|cafe|fast_food|bar|pub|food_court|ice_cream|bank|atm|pharmacy|hospital|clinic|doctors|dentist|fuel|marketplace'

interface PoiFeature {
  key: string
  lng: number
  lat: number
  name: string
  kind: string
}

function poisToGeoJSON(cache: Record<string, PoiFeature>) {
  return {
    type: 'FeatureCollection' as const,
    features: Object.values(cache).map((p) => ({
      type: 'Feature' as const,
      properties: { name: p.name, kind: p.kind },
      geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] as [number, number] },
    })),
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

const EMPTY_FEATURE_COLLECTION = { type: 'FeatureCollection' as const, features: [] }

/** Rough circle (polygon) of `radiusM` metres around a point, for the GPS accuracy indicator. */
function accuracyCircle(lng: number, lat: number, radiusM: number) {
  const km = radiusM / 1000
  const dLat = km / 111.32
  const dLng = km / (111.32 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)))
  const ring: [number, number][] = []
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI
    ring.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)])
  }
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [ring] },
  }
}

export default function Map({
  venues,
  tracks,
  focusTracks,
  selectedTrack,
  pickPoint,
  pickTrack,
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
  // NOTE: a Record, not `new Map()` — the component below is named Map and
  // shadows the built-in constructor within this module.
  const poiCacheRef = useRef<Record<string, PoiFeature>>({})
  const poiSeqRef = useRef(0)
  const loadPoisRef = useRef<(() => void) | null>(null)
  const userMarkerRef = useRef<Marker | null>(null)
  const [showPois, setShowPois] = useState(true)
  const [locating, setLocating] = useState(false)
  const [located, setLocated] = useState(false)
  // Keep latest callbacks/flags in a ref so the click listener added once
  // on map init always calls the current ones without re-binding.
  const stateRef = useRef({ adding, onPickLocation, onSelect, onSelectTrack, showPois })
  stateRef.current = { adding, onPickLocation, onSelect, onSelectTrack, showPois }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = new MlMap({
      container: containerRef.current,
      // OpenFreeMap "bright": renders shop/amenity icons and labels at lower
      // zooms than "liberty", and is free with no API key.
      style: 'https://tiles.openfreemap.org/styles/bright',
      center: KTMCENTER,
      zoom: 12,
    })
    mapRef.current = map
    map.on('click', (e) => {
      if (!stateRef.current.adding) return
      stateRef.current.onPickLocation({ lng: e.lngLat.lng, lat: e.lngLat.lat })
    })

    // Fetch shops/amenities for the current view from Overpass. Runs on map
    // load and on every move end; a sequence counter drops stale responses.
    const loadPois = async () => {
      if (!stateRef.current.showPois || map.getZoom() < MIN_POI_ZOOM) return
      const raw = map.getBounds()
      // LngLatBounds has no pad(); expand the box by 25% of its size.
      const latPad = (raw.getNorth() - raw.getSouth()) * 0.25
      const lngPad = (raw.getEast() - raw.getWest()) * 0.25
      const bbox = [
        raw.getSouth() - latPad,
        raw.getWest() - lngPad,
        raw.getNorth() + latPad,
        raw.getEast() + lngPad,
      ].join(',')
      const seq = ++poiSeqRef.current
      const query =
        `[out:json][timeout:25];(` +
        `nwr["shop"](${bbox});` +
        `nwr["amenity"~"^(${AMENITY_KINDS})$"](${bbox});` +
        `);out center 400;`
      for (const url of OVERPASS_URLS) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'data=' + encodeURIComponent(query),
          })
          if (!res.ok) continue
          const json = await res.json()
          for (const el of json.elements ?? []) {
            const lat = el.lat ?? el.center?.lat
            const lon = el.lon ?? el.center?.lon
            const tags = el.tags ?? {}
            const name: string | undefined = tags.name
            if (!Number.isFinite(lat) || !Number.isFinite(lon) || !name) continue
            const kind = tags.shop
              ? `Shop · ${String(tags.shop).replace(/_/g, ' ')}`
              : `Amenity · ${String(tags.amenity).replace(/_/g, ' ')}`
            poiCacheRef.current[`${el.type}/${el.id}`] = {
              key: `${el.type}/${el.id}`,
              lng: lon,
              lat,
              name,
              kind,
            }
          }
          if (Object.keys(poiCacheRef.current).length > 4000) poiCacheRef.current = {}
          if (seq !== poiSeqRef.current) return // a newer request superseded this one
          ;(map.getSource('pois') as GeoJSONSource | undefined)?.setData(
            poisToGeoJSON(poiCacheRef.current),
          )
          return
        } catch {
          // try the next mirror; on total failure keep existing data
        }
      }
    }
    loadPoisRef.current = loadPois

    map.on('load', () => {
      map.addSource('pois', { type: 'geojson', data: poisToGeoJSON(poiCacheRef.current) })
      map.addLayer({
        id: 'pois-circle',
        type: 'circle',
        source: 'pois',
        minzoom: MIN_POI_ZOOM - 1,
        paint: {
          'circle-radius': 5,
          'circle-color': '#7c3aed',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#ffffff',
        },
      })
      map.addLayer({
        id: 'pois-label',
        type: 'symbol',
        source: 'pois',
        minzoom: 15.5,
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 11,
          'text-offset': [0, 1.1],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': '#4c1d95',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.4,
        },
      })
      // Accuracy circle for the user's position (empty until located).
      map.addSource('user-accuracy', { type: 'geojson', data: EMPTY_FEATURE_COLLECTION })
      map.addLayer({
        id: 'user-accuracy-fill',
        type: 'fill',
        source: 'user-accuracy',
        paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.12 },
      })
      map.addLayer({
        id: 'user-accuracy-line',
        type: 'line',
        source: 'user-accuracy',
        paint: { 'line-color': '#2563eb', 'line-width': 1.5, 'line-opacity': 0.5 },
      })

      map.on('click', 'pois-circle', onPoiClick)
      map.on('mouseenter', 'pois-circle', () => {
        map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', 'pois-circle', () => {
        map.getCanvas().style.cursor = 'default'
      })
      map.on('moveend', () => {
        void loadPois()
      })
      void loadPois()
    })

    function onPoiClick(e: maplibregl.MapLayerMouseEvent) {
      const f = e.features?.[0]
      if (!f) return
      const { name, kind } = (f.properties ?? {}) as { name?: string; kind?: string }
      new maplibregl.Popup({ offset: 12, closeButton: false })
        .setLngLat(
          (f.geometry as unknown as { coordinates: [number, number] }).coordinates,
        )
        .setHTML(
          `<strong>${escapeHtml(name ?? 'Unnamed')}</strong>` +
            (kind ? `<br/><span>${escapeHtml(kind)}</span>` : ''),
        )
        .addTo(map)
    }

    return () => {
      map.remove()
      mapRef.current = null
      loadPoisRef.current = null
    }
  }, [])

  // Show/hide the OSM POI layer; fetch fresh data when switching it on.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const vis = showPois ? 'visible' : 'none'
    if (map.getLayer('pois-circle')) map.setLayoutProperty('pois-circle', 'visibility', vis)
    if (map.getLayer('pois-label')) map.setLayoutProperty('pois-label', 'visibility', vis)
    if (showPois && map.isStyleLoaded()) loadPoisRef.current?.()
  }, [showPois])

  // "MY LOCATION": one-shot GPS fix, pulsing dot + accuracy circle + fly-to.
  function showMapMessage(title: string, body: string) {
    const map = mapRef.current
    if (!map) return
    new maplibregl.Popup({ offset: 12, closeButton: false, maxWidth: '240px' })
      .setLngLat(map.getCenter())
      .setHTML(`<strong>${escapeHtml(title)}</strong><br/><span>${escapeHtml(body)}</span>`)
      .addTo(map)
  }

  function locateMe() {
    const map = mapRef.current
    if (!map) return
    if (!('geolocation' in navigator)) {
      showMapMessage('Location unavailable', 'This browser does not support geolocation.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        setLocated(true)
        const { longitude, latitude, accuracy } = pos.coords
        const src = map.getSource('user-accuracy') as GeoJSONSource | undefined
        src?.setData(accuracyCircle(longitude, latitude, Math.min(accuracy ?? 0, 500)))
        if (!userMarkerRef.current) {
          userMarkerRef.current = new Marker({
            element: Object.assign(document.createElement('div'), { className: 'user-dot' }),
          })
            .setLngLat([longitude, latitude])
            .addTo(map)
        } else {
          userMarkerRef.current.setLngLat([longitude, latitude])
        }
        map.flyTo({ center: [longitude, latitude], zoom: Math.max(map.getZoom(), 16), duration: 900 })
      },
      (err) => {
        setLocating(false)
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Allow it in your browser settings and try again.'
            : err.code === err.POSITION_UNAVAILABLE
              ? 'Your position could not be determined right now.'
              : 'Timed out waiting for a GPS fix. Try again.'
        showMapMessage('Location unavailable', msg)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    )
  }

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
      // Standard MapLibre pin, tinted per category; the selected venue is
      // dark and slightly larger.
      const marker = new Marker({
        color: v.id === selectedId ? '#0a0a0a' : categoryColor(v.category),
        scale: v.id === selectedId ? 1.3 : 1,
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
      map!.getCanvas().style.cursor = 'default'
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

  // Normal arrow cursor on the map (instead of MapLibre's grab hand);
  // re-applied when add-mode toggles so nothing else overrides it.
  useEffect(() => {
    const map = mapRef.current
    if (map) map.getCanvas().style.cursor = 'default'
  }, [adding])

  // Marker + fly-to for the point picked on the elevation profile.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (pickPoint == null || !pickTrack) {
      pickMarkerRef.current?.remove()
      pickMarkerRef.current = null
      return
    }
    const c = pickTrack.coordinates[pickPoint]
    if (!c) return
    if (!pickMarkerRef.current) {
      pickMarkerRef.current = new Marker({ color: '#0a0a0a' }).setLngLat(c).addTo(map)
    } else {
      pickMarkerRef.current.setLngLat(c)
    }
    map.flyTo({ center: c, zoom: Math.max(map.getZoom(), 15), duration: 600 })
  }, [pickPoint, pickTrack])

  return (
    <>
      <div ref={containerRef} className="map" />
      <button
        type="button"
        className={`poi-toggle${showPois ? ' on' : ''}`}
        onClick={() => setShowPois((s) => !s)}
        title="Shops & amenities from OpenStreetMap (loads from zoom 14)"
      >
        {showPois ? 'POIs: on' : 'POIs: off'}
      </button>
      <button
        type="button"
        className={`poi-toggle geo-toggle${located ? ' on' : ''}`}
        onClick={locateMe}
        disabled={locating}
        title="Show your current position on the map"
      >
        {locating ? 'Locating…' : 'MY LOCATION'}
      </button>
    </>
  )
}
