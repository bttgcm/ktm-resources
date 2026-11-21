import { useEffect, useRef } from 'react'
import maplibregl, { Map as MlMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Venue } from '../lib/types'

interface Props {
  venues: Venue[]
  selectedId: string | null
  adding: boolean
  pendingLocation: { lng: number; lat: number } | null
  onPickLocation: (lngLat: { lng: number; lat: number }) => void
  onSelect: (id: string) => void
}

const KTMCENTER: [number, number] = [85.324, 27.7172]

export default function Map({
  venues,
  selectedId,
  adding,
  pendingLocation,
  onPickLocation,
  onSelect,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const markersRef = useRef<Marker[]>([])
  const pendingMarkerRef = useRef<Marker | null>(null)
  // Keep latest callbacks/flags in a ref so the click listener added once
  // on map init always calls the current ones without re-binding.
  const stateRef = useRef({ adding, onPickLocation, onSelect })
  stateRef.current = { adding, onPickLocation, onSelect }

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
        color: v.id === selectedId ? '#e11d48' : '#2563eb',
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

  return <div ref={containerRef} className="map" />
}
