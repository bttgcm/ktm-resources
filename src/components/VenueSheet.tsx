import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Venue, VenueComment } from '../lib/types'
import { categoryColor } from '../lib/categories'

interface Props {
  venues: Venue[]
  comments: VenueComment[]
  selected: Venue | null
  search: string
  onSearch: (s: string) => void
  onSelect: (id: string | null) => void
  onComment: (venueId: string, body: string) => void
  onClose: () => void
}

function commentsFor(comments: VenueComment[], venueId: string) {
  return comments.filter((c) => c.venue_id === venueId)
}

export default function VenueSheet({
  venues,
  comments,
  selected,
  search,
  onSearch,
  onSelect,
  onComment,
  onClose,
}: Props) {
  const [draft, setDraft] = useState('')

  async function submitComment(e: FormEvent) {
    e.preventDefault()
    if (!selected || !draft.trim()) return
    onComment(selected.id, draft.trim())
    setDraft('')
  }

  return (
    <section className="sheet">
      <div className="sheet-head">
        <span className="grab" />
        <button className="btn ghost close" onClick={onClose} aria-label="Hide venues">
          ✕
        </button>
      </div>
      {selected ? (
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
