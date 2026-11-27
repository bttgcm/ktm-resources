# Kathmandu Resources

A mobile-first map of selected venues and resources in Kathmandu, Nepal,
built with React, MapLibre GL (OpenFreeMap tiles) and Supabase.

See [docs/requirements.md](docs/requirements.md) for the product brief and
[docs/architecture.md](docs/architecture.md) for the architecture.

## Stack

- **Frontend**: Vite + React + TypeScript
- **Map**: MapLibre GL JS, tiles/styles from OpenFreeMap (free, no API key)
- **Backend**: Supabase — Auth (email/password) and PostgreSQL with Row Level Security
- Anonymous visitors see only the cover page; after login the map appears with
  edit rights (add venues, write comments).

## Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create the database schema** — run [supabase/schema.sql](supabase/schema.sql)
   in the Supabase SQL editor.

3. **Configure environment** — copy the example env and fill in the values from
   Supabase → Project Settings → API:

   ```bash
   cp .env.example .env
   ```

4. **Enable email auth** — in Supabase → Authentication → Providers, make sure
   Email is enabled. While testing you can turn off "Confirm email" so sign-ups
   log in immediately.

## Run

```bash
npm run dev      # dev server
npm run build    # type-check + production build to dist/
```

## Seed data from CSV

Place a CSV with columns `name,category,description,lat,lng` and import it once
into the Supabase `venues` table (SQL Editor → import data, or a small script).
The CSV is only seed data — afterwards all edits happen in Postgres.

## Cycling tracks (GPX)

Recorded GPX tracks go in the [tracks/](tracks/) folder. The Vite dev server and
the production build serve them at `/tracks/<file>.gpx` with an auto-generated
`/tracks/index.json` manifest — dropping a new `.gpx` file in the folder is all
it takes. Selecting the **cycling** category on the map draws the tracks as
lines (tap a line for name and distance); "All categories" shows them too.

## Project layout

```
├── docs/               requirements + architecture
├── supabase/schema.sql database schema + Row Level Security policies
├── tracks/             recorded GPX cycling tracks (served at /tracks)
├── src/
│   ├── App.tsx         session handling: cover page vs map app
│   ├── components/
│   │   ├── Cover.tsx      login/signup page (anonymous users)
│   │   ├── MapApp.tsx     data fetching + state, add-venue flow
│   │   ├── Map.tsx        MapLibre map, markers, GPX track lines, place-on-click
│   │   └── VenueSheet.tsx bottom sheet: searchable list + venue detail/comment
│   └── lib/            Supabase client, shared types, categories, GPX parsing
```
