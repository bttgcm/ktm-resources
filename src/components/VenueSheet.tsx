import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Venue, VenueComment, TrackComment } from '../lib/types'
import type { Track } from '../lib/gpx'
import { categoryColor, CYCLING_COLOR } from '../lib/categories'

interface Props {
  venues: Venue[]
  tracks: Track[]
  comments: VenueComment[]
  trackComments: TrackComment[]
  selected: Venue | null
  selectedTrack: Track | null
  search: string
  onSearch: (s: string) => void
  onSelect: (id: string | null) => void
  onSelectTrack: (file: string | null) => void
  onComment: (venueId: string, body: string) => void
  onTrackComment: (trackFile: string, body: string) => void
  onClose: () => void
}

function commentsFor(comments: VenueComment[], venueId: string) {
  return comments.filter((c) => c.venue_id === venueId)
}

function trackCommentsFor(comments: TrackComment[], trackFile: string) {
  return comments.filter((c) => c.track_file === trackFile)
}

export default function VenueSheet({
  venues,
  tracks,
  comments,
  trackComments,
  selected,
  selectedTrack,
  search,
  onSearch,
  onSelect,
  onSelectTrack,
  onComment,
  onTrackComment,
  onClose,
}: Props) {
  const [draft, setDraft] = useState('')

  // Tracks mode: the sheet lists GPX cycling tracks instead of venues.
  const trackMode = tracks.length > 0
  const q = search.trim().toLowerCase()
  const filteredTracks = q
    ? tracks.filter((t) => t.name.toLowerCase().includes(q))
    : tracks

  async function submitComment(e: FormEvent) {
    e.preventDefault()
    if (!selected || !draft.trim()) return
    onComment(selected.id, draft.trim())
    setDraft('')
  }

  async function submitTrackComment(e: FormEvent) {
    e.preventDefault()
    if (!selectedTrack || !draft.trim()) return
    onTrackComment(selectedTrack.file, draft.trim())
    setDraft('')
  }

  const tc = selectedTrack ? trackCommentsFor(trackComments, selectedTrack.file) : []

  return (
    <section className="sheet">
      <div className="sheet-head">
        <span className="grab" />
        <button className="btn ghost close" onClick={onClose} aria-label="Hide list">
          ✕
        </button>
      </div>
      {selectedTrack ? (
        <div className="detail">
          <button className="btn ghost back" onClick={() => onSelectTrack(null)}>
            ← All tracks
          </button>
          <h2>{selectedTrack.name}</h2>
          <span className="chip" style={{ background: CYCLING_COLOR }}>
            cycling
          </span>
          <p className="desc">
            {selectedTrack.distanceKm} km · {selectedTrack.coordinates.length} recorded
            points
          </p>
          <p className="desc">
            Source file: <code>{selectedTrack.file}</code>
          </p>

          <h3>Comments ({tc.length})</h3>
          <ul className="comments">
            {tc.map((c) => (
              <li key={c.id}>
                <p>{c.body}</p>
                <small>{new Date(c.created_at).toLocaleString()}</small>
              </li>
            ))}
            {tc.length === 0 && (
              <li className="empty">No comments yet — be the first.</li>
            )}
          </ul>

          <form className="comment-form" onSubmit={submitTrackComment}>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a comment…"
            />
            <button className="btn primary" type="submit" disabled={!draft.trim()}>
              Send
            </button>
          </form>
        </div>
      ) : selected ? (
        <div className="detail">
          <button className="btn ghost back" onClick={() => onSelect(null)}>
            ← All venues
          </button>
          <h2>{selected.name}</h2>
          <span className="chip" style={{ background: categoryColor(selected.category) }}>
            {selected.category}
          </span>
          {selected.description && <p className="desc">{selected.description}</p>}

          <h3>Comments ({commentsFor(comments, selected.id).length})</h3>
          <ul className="comments">
            {commentsFor(comments, selected.id).map((c) => (
              <li key={c.id}>
                <p>{c.body}</p>
                <small>{new Date(c.created_at).toLocaleString()}</small>
              </li>
            ))}
            {commentsFor(comments, selected.id).length === 0 && (
              <li className="empty">No comments yet — be the first.</li>
            )}
          </ul>

          <form className="comment-form" onSubmit={submitComment}>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a comment…"
            />
            <button className="btn primary" type="submit" disabled={!draft.trim()}>
              Send
            </button>
          </form>
        </div>
      ) : trackMode ? (
        <div className="list-view">
          <input
            className="search"
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search tracks…"
          />
          <ul className="venues">
            {filteredTracks.map((t) => (
              <li key={t.file} onClick={() => onSelectTrack(t.file)}>
                <strong>{t.name}</strong>
                <span className="meta">
                  <span>{t.distanceKm} km</span>
                  <span className="chip" style={{ background: CYCLING_COLOR }}>
                    cycling
                  </span>
                  <a
                    className="track-dl"
                    href={`${import.meta.env.BASE_URL}tracks/${encodeURIComponent(t.file)}`}
                    download={t.file}
                    onClick={(e) => e.stopPropagation()}
                    title={`Download ${t.file}`}
                    aria-label={`Download ${t.file}`}
                  >
                    ⬇ GPX
                  </a>
                </span>
              </li>
            ))}
            {filteredTracks.length === 0 && <li className="empty">No tracks match.</li>}
          </ul>
        </div>
      ) : (
        <div className="list-view">
          <input
            className="search"
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search venues…"
          />
          <ul className="venues">
            {venues.map((v) => (
              <li key={v.id} onClick={() => onSelect(v.id)}>
                <strong>{v.name}</strong>
                <span className="meta">
                  <span
                    className="chip"
                    style={{ background: categoryColor(v.category) }}
                  >
                    {v.category}
                  </span>
                  <span>{commentsFor(comments, v.id).length} 💬</span>
                </span>
              </li>
            ))}
            {venues.length === 0 && <li className="empty">No venues match.</li>}
          </ul>
        </div>
      )}
    </section>
  )
}
