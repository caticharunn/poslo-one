-- PRIPREMA TEST PROJEKTA (woixwqpnpqteguntgmcq) ZA FAZU 1. NE IZVRŠAVATI NA PRODUKCIJI.
-- Samo struktura s produkcije (kolone, funkcije, trigger), bez ijednog stvarnog podatka.
-- Korak 0 (jednom, ručno, SAMO na TEST projektu woixwqpnpqteguntgmcq):
--   create table if not exists public.poslo_environment (name text primary key check (name = 'test'));
--   insert into public.poslo_environment values ('test') on conflict do nothing;
-- Produkcija tu tabelu nema, pa se skripta ispod na produkciji odbije pokrenuti.
do $$
begin
  if to_regclass('public.poslo_environment') is null
     or not exists (select 1 from public.poslo_environment where name = 'test') then
    raise exception 'Ovo nije TEST baza (nema oznake poslo_environment = test). Prekid.';
  end if;
end $$;

begin;
-- Kolone koje produkcija ima (dodaje se samo ono što nedostaje).
alter table public.reservations add column if not exists created_at timestamptz not null default timezone('utc', now());
alter table public.reservations add column if not exists duration_minutes integer default 120;
alter table public.reservations add column if not exists reminder_sent_at timestamptz;
alter table public.reservations add column if not exists review_requested_at timestamptz;
alter table public.reservations add column if not exists rebook_sent_at timestamptz;
alter table public.reservations add column if not exists employee_id uuid;
alter table public.businesses add column if not exists category text;

CREATE OR REPLACE FUNCTION public.poslo_status_frees_slot(p_status text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select lower(btrim(translate(coalesce(p_status, ''), 'ĐđČčĆćŠšŽž', 'DdCcCcSsZz'))) in ('otkazano', 'cancelled', 'canceled', 'isteklo', 'expired');
$function$;

CREATE OR REPLACE FUNCTION public.poslo_parse_start(p_date text)
 RETURNS timestamp without time zone
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if p_date is null or p_date !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' then return null; end if;
  return p_date::timestamp;
exception when others then
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.poslo_duration_minutes(p_minutes integer)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when p_minutes between 30 and 60 * 1440 then p_minutes else 120 end;
$function$;

-- Trigger tačno kao na produkciji prije faze 1.
CREATE OR REPLACE FUNCTION public.poslo_reservation_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

drop trigger if exists poslo_reservation_guard on public.reservations;
CREATE TRIGGER poslo_reservation_guard BEFORE INSERT OR UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION poslo_reservation_guard();
commit;

select md5(pg_get_functiondef('public.poslo_reservation_guard'::regproc)) as guard_md5; -- mora biti 26fbe387227309e0507c88c0195a98d7
