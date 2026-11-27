-- Kathmandu Resources — Supabase schema
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to re-run:
-- statements are idempotent.

-- ---------- Tables ----------

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  description text,
  lat double precision not null,
  lng double precision not null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  body text not null,
  created_at timestamptz not null default now()
);

-- Comments on GPX cycling tracks. Tracks are files in the repo's tracks/
-- folder, not database rows, so they are referenced by file name.
create table if not exists public.track_comments (
  id uuid primary key default gen_random_uuid(),
  track_file text not null,
  user_id uuid not null references auth.users (id),
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists venues_category_idx on public.venues (category);
create index if not exists comments_venue_idx on public.comments (venue_id);
create index if not exists track_comments_track_idx on public.track_comments (track_file);

-- ---------- Row Level Security ----------
-- Policy per the product rules: anonymous visitors see nothing (cover page
-- only); authenticated users can read and write venues and comments.

alter table public.venues enable row level security;
alter table public.comments enable row level security;
alter table public.track_comments enable row level security;

drop policy if exists "authenticated users manage venues" on public.venues;
create policy "authenticated users manage venues"
  on public.venues
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "authenticated users manage comments" on public.comments;
create policy "authenticated users manage comments"
  on public.comments
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "authenticated users manage track comments" on public.track_comments;
create policy "authenticated users manage track comments"
  on public.track_comments
  for all
  to authenticated
  using (true)
  with check (true);

-- ---------- Privileges (GRANTs) ----------
-- RLS policies alone are not enough: the API's roles also need table-level
-- privileges. Grant to authenticated only, keep anonymous locked out.

grant usage on schema public to authenticated, anon;
grant all on public.venues to authenticated;
grant all on public.comments to authenticated;
grant all on public.track_comments to authenticated;
grant all on all sequences in schema public to authenticated;
alter default privileges in schema public
  grant all on tables to authenticated;

revoke all on public.venues from anon;
revoke all on public.comments from anon;
revoke all on public.track_comments from anon;
