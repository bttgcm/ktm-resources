# Architecture

## Overview
A single-page web application, mobile-first, built around an interactive map of venues in Kathmandu. Venue data and user-generated content (new venues, comments) are stored in Supabase. Users authenticate with Supabase Auth.

```
Browser (mobile-first SPA)
├── MapLibre GL JS + OpenFreeMap tiles   → map rendering
└── Supabase JS client                   → auth + data
        ↓
Supabase
├── Auth                                 → login / signup
└── PostgreSQL                           → venues, comments
        ↕
PostgREST API (auto-generated, Row Level Security enforced)
```

## Stack

| Layer | Choice | Why |
|---|---|---|
| Tiles | OpenFreeMap | Free, no API key, good style quality |
| Map rendering | MapLibre GL JS | Free/open-source, pairs with OpenFreeMap, good mobile support |
| Frontend | To be decided (Vite-based SPA) | See "Open decisions" |
| Backend | Supabase | Auth, PostgreSQL database and auto-generated REST API out of the box |
| CSV import | One-off script / SQL `COPY` | Seed data, not a runtime source |

## Data model

```
venues                              comments
├── id            uuid pk           ├── id           uuid pk
├── name          text              ├── venue_id     uuid fk → venues
├── category      text              ├── user_id      uuid fk → auth.users
├── description   text              ├── body         text
├── lat / lng     double precision  ├── created_at   timestamptz
├── created_by    uuid fk → auth.users
├── created_at    timestamptz
```

- Categories power the dropdown; name them consistently (e.g. `health`, `education`, ...) so the CSV import can be mapped to the same set.
- Venues added by any logged-in user appear publicly (no approval flow) — keep simple for now; revisit if moderation becomes needed. Assigned to the "open decisions" below if we change our mind.

## Row Level Security (key Supabase setting)

- `venues`: SELECT for all; INSERT for authenticated users.
- `comments`: SELECT for all (or authenticated — decide); INSERT for authenticated users.
- No UPDATE/DELETE for regular users in v1.

## Key flows

1. **Load**: app queries `venues` (+ comments) → clusters/renders markers per selected category.
2. **Select category**: filter dropdown → re-filter the already-loaded data client-side (dataset is small); no extra API call.
3. **Add venue**: user taps "add", marker placement on map, submits form → INSERT into `venues` → re-render.
4. **Comment**: tap a venue → detail panel bottom sheet → POST comment → optimistic update of the list.
5. **Search**: client-side filter over the loaded venue list (name/description/comments).

## CSV import
- One-time (and repeatable) import into the `venues` table via the Supabase CLI or a small Node script.
- The CSV stays only as the *seed*; all later data lives in Postgres. No runtime CSV dependency.

## Mobile-first notes
- Map occupies most of the viewport; venue list is a scrollable bottom sheet under the map.
- Tap targets ≥ 44px; the "add venue" action is a primary floating button.
- The separate full listing page (all venues + quick search) is reachable from a top bar.

## Open decisions
- Frontend framework/libraries (e.g. plain Vite, React, Svelte) — any works with MapLibre + Supabase.
- Whether comments are readable without login.
- Whether venue submissions need an approval/moderation flow.
