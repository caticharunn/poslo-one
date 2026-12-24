-- Omiljene firme klijenta (24.12.2026). Piše i čita samo server (service role); RLS bez politika.
create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);
create index if not exists favorites_business on public.favorites (business_id);
alter table public.favorites enable row level security;
revoke all on public.favorites from anon, authenticated;
