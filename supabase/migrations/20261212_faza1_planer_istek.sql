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
--    Jedina promjena u odnosu na postojeću funkciju je red označen s "FAZA 1".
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
     and old.service_name is not distinct from new.service_name then
    return new; -- red je već zauzimao isti termin; mijenja se npr. samo status ili datum slanja podsjetnika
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

-- 5) Planer (izvršava se poslije commita; extensions se ne mogu uvijek praviti u transakciji).
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- Poziv rute s jednokratnim tokenom. Adresa je fiksna (produkcija) da se ništa ne može preusmjeriti.
create or replace function public.poslo_cron_call(p_path text)
returns bigint
language plpgsql
security definer
set search_path to ''
as $$
declare v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if p_path not in ('/api/cron/reservations', '/api/cron/ical', '/api/cron/billing', '/api/cron/marketing') then
    raise exception 'nedozvoljena ruta';
  end if;
  delete from public.poslo_cron_tokens where created_at < now() - interval '10 minutes';
  insert into public.poslo_cron_tokens (token, path) values (v_token, p_path);
  return net.http_get(
    url := 'https://poslo.one' || p_path,
    headers := jsonb_build_object('x-poslo-cron-token', v_token, 'user-agent', 'POSLO ONE pg_cron'),
    timeout_milliseconds := 65000
  );
end;
$$;
revoke all on function public.poslo_cron_call(text) from public, anon, authenticated;

select cron.schedule('poslo-reservations', '* * * * *', $$select public.poslo_cron_call('/api/cron/reservations')$$);
select cron.schedule('poslo-ical', '*/2 * * * *', $$select public.poslo_cron_call('/api/cron/ical')$$);
select cron.schedule('poslo-billing', '*/15 * * * *', $$select public.poslo_cron_call('/api/cron/billing')$$);
-- Marketing namjerno ostaje samo na GitHub planeru dok ga posebno ne odobriš (ne mijenjamo ritam slanja).
-- Čišćenje dnevnika planera i pg_net odgovora (da baza ne raste).
select cron.schedule('poslo-cron-cleanup', '17 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
