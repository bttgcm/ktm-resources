-- Seed venues from "Labelled places.json" (238_ktm_event)
-- generated 2026-11-21T16:41:57.357Z
-- Only points inside the Kathmandu Valley bbox are included (outliers skipped).
-- Idempotent: skips a venue if one with the same name already exists.

insert into public.venues (name, category, description, lat, lng, created_by, created_at)
select 'alliance francais', 'other', null, 27.6941639, 85.30985749999999, (select id from auth.users order by created_at limit 1), now()
where not exists (select 1 from public.venues where lower(name) = lower('alliance francais'));

insert into public.venues (name, category, description, lat, lng, created_by, created_at)
select 'Main Tandoori', 'other', null, 27.6732782, 85.31413859999999, (select id from auth.users order by created_at limit 1), now()
where not exists (select 1 from public.venues where lower(name) = lower('Main Tandoori'));

insert into public.venues (name, category, description, lat, lng, created_by, created_at)
select 'Metal Jewerly Workshop', 'other', null, 27.6787681, 85.3232853, (select id from auth.users order by created_at limit 1), now()
where not exists (select 1 from public.venues where lower(name) = lower('Metal Jewerly Workshop'));

insert into public.venues (name, category, description, lat, lng, created_by, created_at)
select 'House', 'other', null, 27.6840191, 85.3061486, (select id from auth.users order by created_at limit 1), now()
where not exists (select 1 from public.venues where lower(name) = lower('House'));

insert into public.venues (name, category, description, lat, lng, created_by, created_at)
select 'House', 'other', 'Nepdat Pvt. Ltd., 162 Kupondole Rd, Patan 44700, Nepal', 27.683584, 85.31532899999999, (select id from auth.users order by created_at limit 1), now()
where not exists (select 1 from public.venues where lower(name) = lower('House'));

insert into public.venues (name, category, description, lat, lng, created_by, created_at)
select 'Real Newari Khaja Ghar', 'other', null, 27.6781716, 85.3095105, (select id from auth.users order by created_at limit 1), now()
where not exists (select 1 from public.venues where lower(name) = lower('Real Newari Khaja Ghar'));

insert into public.venues (name, category, description, lat, lng, created_by, created_at)
select 'khaja ghar', 'other', null, 27.668001, 85.328231, (select id from auth.users order by created_at limit 1), now()
where not exists (select 1 from public.venues where lower(name) = lower('khaja ghar'));

insert into public.venues (name, category, description, lat, lng, created_by, created_at)
select 'Royal Golme', 'other', null, 27.667111, 85.316389, (select id from auth.users order by created_at limit 1), now()
where not exists (select 1 from public.venues where lower(name) = lower('Royal Golme'));

