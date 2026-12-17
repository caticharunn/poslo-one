-- Obavijesti klijentima: firma šalje informaciju (godišnji odmor, zatvaranje, radno vrijeme...)
-- svakome ko je kod nje BAREM JEDNOM rezervisao. Strogo odvojeno po firmi (business_id).
-- Sve ide isključivo preko serverskog API-ja (service_role); anon i authenticated nemaju direktan pristup.

create table if not exists public.business_announcements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  starts_on date,
  ends_on date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  recipients integer not null default 0,
  push_sent integer not null default 0,
  email_sent integer not null default 0,
  constraint business_announcements_kind check (kind in ('vacation', 'closed', 'hours', 'reopen', 'contact', 'info')),
  constraint business_announcements_title_len check (char_length(title) between 1 and 120),
  constraint business_announcements_body_len check (char_length(body) between 1 and 1000),
  constraint business_announcements_dates check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
create index if not exists business_announcements_business_idx on public.business_announcements (business_id, created_at desc);

-- Pratioci firme = klijenti koji su barem jednom rezervisali. Ovdje je i njihov izbor (push / e-mail) po firmi.
create table if not exists public.business_followers (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  push_enabled boolean not null default true,
  email_enabled boolean not null default true,
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index if not exists business_followers_user_idx on public.business_followers (user_id);

alter table public.business_announcements enable row level security;
alter table public.business_followers enable row level security;
revoke all on public.business_announcements from anon, authenticated;
revoke all on public.business_followers from anon, authenticated;
grant select, insert, update, delete on public.business_announcements, public.business_followers to service_role;

-- Primaoci jedne firme: svi koji su barem jednom rezervisali (bez vlasnika te firme).
-- Novi klijenti se automatski upisuju kao pratioci; postojeći izbor (odjava) se nikad ne prepisuje.
create or replace function public.poslo_announcement_recipients(p_business uuid)
returns table (user_id uuid, email text, push_enabled boolean, email_enabled boolean, unsubscribe_token uuid)
language plpgsql
set search_path = public
as $$
#variable_conflict use_column
begin
  insert into public.business_followers (business_id, user_id)
  select distinct p_business, r.user_id
  from public.reservations r
  where r.business_id = p_business
    and r.user_id is not null
    and not exists (select 1 from public.profiles o where o.id = r.user_id and o.business_id = p_business)
  on conflict do nothing;

  return query
  select f.user_id, p.email, f.push_enabled, f.email_enabled, f.unsubscribe_token
  from public.business_followers f
  left join public.profiles p on p.id = f.user_id
  where f.business_id = p_business
  order by f.created_at, f.user_id;
end
$$;
revoke all on function public.poslo_announcement_recipients(uuid) from public, anon, authenticated;
grant execute on function public.poslo_announcement_recipients(uuid) to service_role;
