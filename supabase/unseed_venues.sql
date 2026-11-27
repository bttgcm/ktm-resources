-- Un-seed the 8 venues created by the original seed.sql run
-- ("Labelled places.json" / 238_ktm_event).
-- Run in the Supabase SQL editor. Comments cascade-delete with their venue.
-- Idempotent: deletes nothing if the rows are already gone.
-- Targets each seed row by name + exact coordinates to avoid touching
-- any user-added venue that happens to share a name.

delete from public.venues
where (name, lat, lng) in (values
  ('alliance francais',        27.6941639,       85.30985749999999),
  ('Main Tandoori',            27.6732782,       85.31413859999999),
  ('Metal Jewerly Workshop',   27.6787681,       85.3232853),
  ('House',                    27.6840191,       85.3061486),
  ('House',                    27.683584,        85.31532899999999),
  ('Real Newari Khaja Ghar',   27.6781716,       85.3095105),
  ('khaja ghar',               27.668001,        85.328231),
  ('Royal Golme',              27.667111,        85.316389)
);
