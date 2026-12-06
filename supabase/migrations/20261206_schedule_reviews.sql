-- 1) Raspored firme: radno vrijeme po danima, pauze i zaključani sati (jsonb, null = kao do sada).
--    Samo nova kolona koja može biti prazna: postojeći podaci i trigger poslo_reservation_guard se ne diraju.
alter table public.businesses add column if not exists schedule jsonb;

-- 2) Recenzije na stranici firme. Pišu ih samo klijenti koji su imali termin (provjera u API-ju),
--    jedna recenzija po klijentu po firmi. Pristup samo preko servera (service_role), bez javnih pravila.
create table if not exists public.business_reviews (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid references public.reservations(id) on delete set null,
  author_name text not null check (char_length(author_name) between 1 and 80),
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  owner_reply text check (owner_reply is null or char_length(owner_reply) <= 1000),
  replied_at timestamptz,
  status text not null default 'visible' check (status in ('visible', 'reported', 'hidden')),
  report_reason text check (report_reason is null or char_length(report_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id)
);
create index if not exists business_reviews_business_idx on public.business_reviews (business_id, created_at desc);
alter table public.business_reviews enable row level security;
revoke all on public.business_reviews from anon, authenticated;
