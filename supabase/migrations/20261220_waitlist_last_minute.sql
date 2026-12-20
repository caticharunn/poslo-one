-- Lista čekanja ("Javi mi kad se oslobodi") i last minute ponude.
-- Pristup samo preko servera (service role); RLS uključen bez politika, kao kod ostalih tabela.

create table if not exists public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  service_name text,            -- null = bilo koja usluga
  date_from date not null,
  date_to date not null,
  last_notified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint waitlist_range check (date_to >= date_from and date_to - date_from <= 62)
);
create unique index if not exists waitlist_entries_unique
  on public.waitlist_entries (business_id, user_id, coalesce(service_name, ''), date_from, date_to);
create index if not exists waitlist_entries_business on public.waitlist_entries (business_id, date_to);
create index if not exists waitlist_entries_user on public.waitlist_entries (user_id);
alter table public.waitlist_entries enable row level security;

create table if not exists public.last_minute_offers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  service_name text not null,
  offer_date date not null,
  times text[] not null,
  discount_pct int,
  notified_at timestamptz,
  removed_at timestamptz,      -- vlasnik uklonio ponudu (red ostaje da se obavijest ne pošalje ponovo)
  created_at timestamptz not null default now(),
  constraint last_minute_discount check (discount_pct is null or (discount_pct between 1 and 90)),
  constraint last_minute_times check (cardinality(times) between 1 and 48)
);
create unique index if not exists last_minute_offers_unique on public.last_minute_offers (business_id, service_id, offer_date);
create index if not exists last_minute_offers_date on public.last_minute_offers (offer_date);
alter table public.last_minute_offers enable row level security;
