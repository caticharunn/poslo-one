-- Sadržaji usluge (WiFi, parking, klima... i vlastiti sadržaji firme) te za smještaj kvadratura, broj osoba i kreveti.
-- Server provjerava i čisti vrijednost (utils/amenities.ts normalizeDetails) prije spremanja.
alter table public.services add column if not exists details jsonb not null default '{}'::jsonb;
alter table public.services drop constraint if exists services_details_object;
alter table public.services add constraint services_details_object check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 16000);
