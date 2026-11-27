import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import Map from './Map'
import VenueSheet from './VenueSheet'
import ElevationProfile from './ElevationProfile'
import { supabase } from '../lib/supabase'
import { loadTracks, type Track } from '../lib/gpx'
import type { Venue, VenueComment, TrackComment } from '../lib/types'

export default function MapApp() {
  const [venues, setVenues] = useState<Venue[]>([])
  const [comments, setComments] = useState<VenueComment[]>([])
  const [trackComments, setTrackComments] = useState<TrackComment[]>([])
  const [tracks, setTracks] = useState<Track[]>([])
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedTrackFile, setSelectedTrackFile] = useState<string | null>(null)
  // Point picked on the elevation profile + panel visibility flag.
  const [pickedPoint, setPickedPoint] = useState<number | null>(null)
  const [elevHidden, setElevHidden] = useState(false)
  const [adding, setAdding] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [pending, setPending] = useState<{ lng: number; lat: number } | null>(null)
  const [form, setForm] = useState({ name: '', category: '', description: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    // Load each dataset independently: a failure in one (e.g. an expired
    // session, or track_comments not created yet) must not blank out the
    // others.
    const [vRes, cRes] = await Promise.all([
      supabase.from('venues').select('*').order('name'),
      supabase.from('comments').select('*').order('created_at'),
    ])
    const problems = [vRes.error, cRes.error].filter(Boolean).map((e) => e!.message)
    if (problems.length > 0) setError(problems.join(' · '))
    // An expired/invalid token makes every query fail; sign out so the user
    // lands on the login page instead of an empty map.
    if (vRes.error || cRes.error) {
      const authError = [vRes.error, cRes.error].find(
        (e) =>
          e &&
          (e.code === '401' || e.code === 'PGRST301' || /jwt|token|expired/i.test(e.message)),
      )
      if (authError) {
        await supabase.auth.signOut()
        return
      }
    }
    if (!vRes.error) setVenues(vRes.data ?? [])
    if (!cRes.error) setComments(cRes.data ?? [])

    // Track comments: the table only exists after schema.sql is (re-)run in
    // Supabase; until then just skip loading instead of raising an error.
    const tcRes = await supabase
      .from('track_comments')
      .select('*')
      .order('created_at')
    if (!tcRes.error) setTrackComments(tcRes.data ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Cycling GPX tracks from the tracks/ folder (served at /tracks by Vite).
  useEffect(() => {
    loadTracks()
      .then(setTracks)
      .catch(() => {
        /* no tracks available — the cycling category just shows an empty map */
      })
  }, [])

  const categories = useMemo(
    () => Array.from(new Set(venues.map((v) => v.category))).sort(),
    [venues],
  )

  const filtered = useMemo(() => {
    let list = category === 'all' ? venues : venues.filter((v) => v.category === category)
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter((v) => {
        const hay = [
          v.name,
          v.description ?? '',
          ...comments.filter((c) => c.venue_id === v.id).map((c) => c.body),
        ]
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      })
    }
    return list
  }, [venues, comments, category, search])

  const selected = selectedId ? (venues.find((v) => v.id === selectedId) ?? null) : null
  const selectedTrack = selectedTrackFile
    ? (tracks.find((t) => t.file === selectedTrackFile) ?? null)
    : null

  // 'cycling' is a special category backed by GPX tracks, not venue rows.
  // The panel lists tracks only when the cycling category is selected.
  const showTracks = category === 'all' || category === 'cycling'
  const sheetTracks = category === 'cycling' ? tracks : []

  // Reset the elevation pick when the track selection changes.
  useEffect(() => {
    setPickedPoint(null)
    setElevHidden(false)
  }, [selectedTrackFile])

  async function addVenue(e: FormEvent) {
    e.preventDefault()
    if (!pending || !form.name.trim() || !form.category.trim()) return
    setSaving(true)
    setError('')
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setSaving(false)
      setError('Not signed in')
      return
    }
    const { error } = await supabase.from('venues').insert({
      name: form.name.trim(),
      category: form.category.trim().toLowerCase(),
      description: form.description.trim() || null,
      lat: pending.lat,
      lng: pending.lng,
      created_by: user.id,
    })
    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    setPending(null)
    setAdding(false)
    setForm({ name: '', category: '', description: '' })
    await load()
  }

  async function addComment(venueId: string, body: string) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setError('Not signed in')
      return
    }
    const { error } = await supabase
      .from('comments')
      .insert({ venue_id: venueId, user_id: user.id, body })
    if (error) {
      setError(error.message)
      return
    }
    await load()
  }

  async function addTrackComment(trackFile: string, body: string) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setError('Not signed in')
      return
    }
    const { error } = await supabase
      .from('track_comments')
      .insert({ track_file: trackFile, user_id: user.id, body })
    if (error) {
      // Most likely the track_comments table doesn't exist yet.
      setError(
        error.message.includes('does not exist') ||
          error.message.includes('schema cache')
          ? 'Track comments need the updated schema.sql run in Supabase first'
          : error.message,
      )
      return
    }
    await load()
  }

  async function signOut() {
    setError('')
    const { error } = await supabase.auth.signOut()
    if (error) setError(error.message)
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1>Kathmandu Resources</h1>
        <button className="btn ghost" onClick={signOut}>
          Sign out
        </button>
      </header>

      <div className="main">
        <div className="map-wrap">
        <Map
          venues={filtered}
          tracks={showTracks ? tracks : []}
          focusTracks={category === 'cycling'}
          selectedTrack={selectedTrackFile}
          pickPoint={pickedPoint}
          pickTrack={selectedTrack}
          selectedId={selectedId}
          adding={adding}
          pendingLocation={pending}
          onPickLocation={(ll) => {
            setPending(ll)
            setAdding(false)
            setSheetOpen(false)
          }}
          onSelect={(id) => {
            setSelectedTrackFile(null)
            setSelectedId(id)
            setSheetOpen(true)
          }}
          onSelectTrack={(file) => {
            setSelectedId(null)
            setSelectedTrackFile(file)
            setSheetOpen(true)
          }}
        />

        <div className="controls">
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value)
              // Selecting a category opens the list panel; leaving the
              // cycling category clears any track selection.
              setSheetOpen(true)
              if (e.target.value !== 'cycling') {
                setSelectedTrackFile(null)
                setSelectedId(null)
              }
            }}
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            {!categories.includes('cycling') && <option value="cycling">cycling</option>}
          </select>
          <button
            className="btn primary"
            disabled={adding}
            onClick={() => {
              setAdding(true)
              setSelectedId(null)
              setSheetOpen(false)
            }}
          >
            ＋ Add venue
          </button>
        </div>

        {adding && !pending && <div className="hint">Tap the map to place the new venue</div>}

        {pending && (
          <form className="card add-form" onSubmit={addVenue}>
            <h2>New venue</h2>
            <label>
              Name
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </label>
            <label>
              Category
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                list="category-options"
                required
              />
              <datalist id="category-options">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label>
              Description
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
              />
            </label>
            <div className="row">
              <button className="btn primary" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save venue'}
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  setPending(null)
                  setAdding(false)
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
        </div>

        {sheetOpen && (
          <aside className="side-panel">
            {selectedTrack && !elevHidden && (
              <div className="elev-window">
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
                <ElevationProfile track={selectedTrack} onPickPoint={setPickedPoint} />
              </div>
            )}
            <VenueSheet
              venues={filtered}
              tracks={sheetTracks}
              comments={comments}
              trackComments={trackComments}
              selected={selected}
              selectedTrack={selectedTrack}
              search={search}
              onSearch={setSearch}
              onSelect={setSelectedId}
              onSelectTrack={setSelectedTrackFile}
              onComment={addComment}
              onTrackComment={addTrackComment}
              onClose={() => setSheetOpen(false)}
            />
          </aside>
        )}
      </div>

      {error && (
        <div className="toast" onClick={() => setError('')}>
          {error}
        </div>
      )}
    </div>
  )
}
