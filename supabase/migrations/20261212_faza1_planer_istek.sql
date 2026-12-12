-- FAZA 1: istekli zahtjev odmah oslobađa termin + pouzdan planer u bazi (pg_cron + pg_net).
-- Samo DODAJE (nove funkcije, tabele, cron poslove) i mijenja JEDNU liniju u poslo_reservation_guard.
-- Ne briše i ne mijenja nijedan postojeći red podataka. Rollback: 20261212_faza1_planer_istek_rollback.sql
-- Backup prije izvršenja: šema backup_20261212 (29 tabela, 197 redova, provjereno md5 po tabeli).

begin;

-- 1) Da li je zahtjev (status "na čekanju") istekao: 24 h od kreiranja ili je termin već počeo.
--    Ista pravila kao selectExpired u utils/reservationRules.ts (planer to kasnije samo upiše kao 'Isteklo').
create or replace function public.poslo_pending_expired(p_status text, p_created timestamptz, p_date text)
returns boolean
language sql
stable
set search_path to ''
as $$
  select lower(btrim(translate(coalesce(p_status, ''), 'ĐđČčĆćŠšŽž', 'DdCcCcSsZz'))) not in
           ('potvrdeno', 'potvrdjeno', 'confirmed', 'otkazano', 'cancelled', 'canceled', 'zavrseno', 'completed',
            'finished', 'isteklo', 'expired', 'dogovor termina', 'rescheduling')
     and (
       (p_created is not null and p_created + interval '24 hours' <= now())
       or coalesce(public.poslo_parse_start(p_date) <= (now() at time zone 'Europe/Sarajevo'), false)
     );
$$;

-- 2) Zaštita od preklapanja: isto kao do sada, plus istekli zahtjevi više ne blokiraju termin.
--    Jedine promjene u odnosu na postojeću funkciju su dva reda označena s "FAZA 1".
create or replace function public.poslo_reservation_guard()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_start timestamp;
  v_end timestamp;
  v_stay boolean;
  v_unit text;
  v_conflict uuid;
begin
  if new.business_id is null or public.poslo_status_frees_slot(new.status) then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and old.business_id is not null
     and not public.poslo_status_frees_slot(old.status)
     and old.business_id is not distinct from new.business_id
     and old.reservation_date is not distinct from new.reservation_date
     and old.duration_minutes is not distinct from new.duration_minutes
     and old.service_name is not distinct from new.service_name
     and not public.poslo_pending_expired(old.status, old.created_at, old.reservation_date) then -- FAZA 1
    return new; -- red je već zauzimao isti termin; mijenja se npr. samo status ili datum slanja podsjetnika
                -- (FAZA 1: istekli zahtjev više ne drži termin, pa njegova potvrda ponovo prolazi provjeru zauzetosti)
  end if;
  v_start := public.poslo_parse_start(new.reservation_date);
  if v_start is null then
    return new; -- neispravan datum odbija već aplikacija; baza ne blokira ništa što ne razumije
  end if;
  v_end := v_start + make_interval(mins => public.poslo_duration_minutes(new.duration_minutes));

  -- Jedan upis/izmjena po firmi u isto vrijeme; drugi čeka dok prvi ne završi pa vidi njegov red.
  perform pg_advisory_xact_lock(hashtextextended('poslo-reservation:' || new.business_id::text, 0));

  select lower(coalesce(b.category, '')) ~ '(vile-apartmani|vile i apartmani|apartman|vila|smještaj|smjestaj|noćenj|nocenj|hostel|hotel)'
    into v_stay from public.businesses b where b.id = new.business_id;
  v_unit := case when coalesce(v_stay, false) then btrim(coalesce(new.service_name, '')) else null end;

  select r.id into v_conflict
    from public.reservations r
   where r.business_id = new.business_id
     and r.id <> new.id
     and not public.poslo_status_frees_slot(r.status)
     and not public.poslo_pending_expired(r.status, r.created_at, r.reservation_date) -- FAZA 1
     and (v_unit is null or btrim(coalesce(r.service_name, '')) = v_unit)
     and public.poslo_parse_start(r.reservation_date) is not null
     and public.poslo_parse_start(r.reservation_date) < v_end
     and public.poslo_parse_start(r.reservation_date) + make_interval(mins => public.poslo_duration_minutes(r.duration_minutes)) > v_start
   limit 1;

  if v_conflict is not null then
    raise exception using errcode = '23P01', message = 'POSLO_SLOT_TAKEN', detail = v_conflict::text;
  end if;
  return new;
end;
$function$;

-- 3) Jednokratni tokeni: planer u bazi ne treba dijeljenu tajnu. Ruta provjeri token u bazi i odmah ga potroši.
create table if not exists public.poslo_cron_tokens (
  token text primary key,
  path text not null,
  created_at timestamptz not null default now()
);
alter table public.poslo_cron_tokens enable row level security;
revoke all on public.poslo_cron_tokens from anon, authenticated;

-- 4) Zaključavanje po poslu (isti posao nikad ne radi dvaput u isto vrijeme) + evidencija zadnjeg prolaza.
create table if not exists public.poslo_cron_state (
  job text primary key,
  locked_until timestamptz,
  last_started_at timestamptz,
  last_finished_at timestamptz,
  last_ok_at timestamptz,
  last_error text,
  runs bigint not null default 0,
  skipped_locked bigint not null default 0
);
alter table public.poslo_cron_state enable row level security;
revoke all on public.poslo_cron_state from anon, authenticated;

create or replace function public.poslo_cron_consume_token(p_token text, p_path text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare v_ok boolean;
begin
  delete from public.poslo_cron_tokens
   where token = p_token and path = p_path and created_at > now() - interval '3 minutes'
  returning true into v_ok;
  return coalesce(v_ok, false);
end;
$$;

create or replace function public.poslo_cron_try_lock(p_job text, p_lease_seconds integer)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare v_ok boolean;
begin
  insert into public.poslo_cron_state (job) values (p_job) on conflict (job) do nothing;
  update public.poslo_cron_state
     set locked_until = now() + make_interval(secs => p_lease_seconds), last_started_at = now(), runs = runs + 1
   where job = p_job and (locked_until is null or locked_until < now())
  returning true into v_ok;
  if v_ok is null then
    update public.poslo_cron_state set skipped_locked = skipped_locked + 1 where job = p_job;
  end if;
  return coalesce(v_ok, false);
end;
$$;

create or replace function public.poslo_cron_unlock(p_job text, p_ok boolean, p_error text)
returns void
language sql
security definer
set search_path to ''
as $$
  update public.poslo_cron_state
     set locked_until = null, last_finished_at = now(),
         last_ok_at = case when p_ok then now() else last_ok_at end,
         last_error = case when p_ok then null else left(p_error, 500) end
   where job = p_job;
$$;

revoke all on function public.poslo_cron_consume_token(text, text) from public, anon, authenticated;
revoke all on function public.poslo_cron_try_lock(text, integer) from public, anon, authenticated;
revoke all on function public.poslo_cron_unlock(text, boolean, text) from public, anon, authenticated;
grant execute on function public.poslo_cron_consume_token(text, text) to service_role;
grant execute on function public.poslo_cron_try_lock(text, integer) to service_role;
grant execute on function public.poslo_cron_unlock(text, boolean, text) to service_role;

commit;

-- 5) Planer: ekstenzije, podešavanje po projektu i dnevnik poziva. Poslovi se NE zakazuju ovdje,
--    nego posebnom skriptom za svaki projekat (aktivacija_produkcija.sql ili aktivacija_test.sql).
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- Adresa aplikacije koju planer zove. Prazno = "suhi rad": poziv se samo upiše u dnevnik, bez HTTP-a.
create table if not exists public.poslo_cron_config (
  id boolean primary key default true check (id),
  base_url text check (base_url is null or base_url in ('https://poslo.one')),
  environment text not null check (environment in ('produkcija', 'test'))
);
alter table public.poslo_cron_config enable row level security;
revoke all on public.poslo_cron_config from anon, authenticated;

-- Dnevnik svakog poziva planera (provjera intervala i da ništa ne ide dvaput).
create table if not exists public.poslo_cron_calls (
  id bigserial primary key,
  path text not null,
  called_at timestamptz not null default now(),
  mode text not null,          -- 'http' ili 'suho'
  request_id bigint            -- pg_net id zahtjeva (odgovor je u net._http_response)
);
alter table public.poslo_cron_calls enable row level security;
revoke all on public.poslo_cron_calls from anon, authenticated;

create or replace function public.poslo_cron_call(p_path text)
returns bigint
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_base text;
  v_req bigint;
begin
  if p_path not in ('/api/cron/reservations', '/api/cron/ical', '/api/cron/billing', '/api/cron/marketing') then
    raise exception 'nedozvoljena ruta';
  end if;
  select base_url into v_base from public.poslo_cron_config where id;
  delete from public.poslo_cron_tokens where created_at < now() - interval '10 minutes';
  if v_base is null then
    insert into public.poslo_cron_calls (path, mode) values (p_path, 'suho');
    return null;
  end if;
  insert into public.poslo_cron_tokens (token, path) values (v_token, p_path);
  v_req := net.http_get(
    url := v_base || p_path,
    headers := jsonb_build_object('x-poslo-cron-token', v_token, 'user-agent', 'POSLO ONE pg_cron'),
    timeout_milliseconds := 65000
  );
  insert into public.poslo_cron_calls (path, mode, request_id) values (p_path, 'http', v_req);
  return v_req;
end;
$$;
revoke all on function public.poslo_cron_call(text) from public, anon, authenticated;
