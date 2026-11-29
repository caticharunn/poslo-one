-- Zaštita od dvostrukih rezervacija NA NIVOU BAZE (web, Android i iOS idu kroz istu tabelu).
-- Samo DODAJE: 0) kopiju podataka u šemu backup, 1) pomoćne funkcije, 2) trigger na public.reservations.
-- Postojeći redovi se NE mijenjaju i NE brišu. Trigger provjerava nove upise i svaku izmjenu koja bi zauzela termin.
-- Povrat: 20261129_reservation_guard_rollback.sql (briše samo trigger i funkcije; podaci ostaju).
--
-- Pravila su ista kao u aplikaciji (utils/reservationFlow.ts findConflict, app/api/narudzbe):
--  * otkazane i istekle rezervacije ne zauzimaju termin,
--  * termin [početak, početak + trajanje) ne smije se preklapati s drugim neotkazanim terminom iste firme,
--  * kod apartmana (vile-apartmani) svaka usluga je zasebna jedinica: preklapanje samo za istu uslugu,
--  * trajanje: 30 min do 60 noći, inače 120 min (kao durationOf).
-- Istovremeni upisi za ISTU firmu čekaju jedan drugog (pg_advisory_xact_lock po firmi), različite firme ne blokiraju jedna drugu.

begin;
set local lock_timeout = '5s';

-- 0) Sigurnosna kopija prije izmjene (Free plan nema automatskih backupa). Nije dostupna preko API-ja (anon/authenticated nemaju pristup).
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table backup.reservations_20261129 as table public.reservations;
create table backup.businesses_20261129 as table public.businesses;
create table backup.services_20261129 as table public.services;
create table backup.profiles_20261129 as table public.profiles;
revoke all on all tables in schema backup from public, anon, authenticated;
alter table backup.reservations_20261129 enable row level security;
alter table backup.businesses_20261129 enable row level security;
alter table backup.services_20261129 enable row level security;
alter table backup.profiles_20261129 enable row level security;
-- Kopija mora biti NOVA i identična trenutnim podacima; inače se cijela migracija poništava.
-- (create table bez "if not exists": ako kopija s tim imenom već postoji, migracija staje i ništa se ne primijeni.)
do $chk$
begin
  if (select count(*) from backup.reservations_20261129) <> (select count(*) from public.reservations)
     or (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from backup.reservations_20261129 t)
        <> (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from public.reservations t)
     or (select count(*) from backup.businesses_20261129) <> (select count(*) from public.businesses)
     or (select count(*) from backup.services_20261129) <> (select count(*) from public.services)
     or (select count(*) from backup.profiles_20261129) <> (select count(*) from public.profiles) then
    raise exception 'ZAUSTAVLJENO: sigurnosna kopija nije identična produkcijskim podacima';
  end if;
end;
$chk$;

-- 1) Pomoćne funkcije (iste odluke kao statusKind / durationOf u aplikaciji)
create or replace function public.poslo_status_frees_slot(p_status text)
returns boolean language sql immutable set search_path = '' as $fn$
  select lower(btrim(translate(coalesce(p_status, ''), 'ĐđČčĆćŠšŽž', 'DdCcCcSsZz'))) in ('otkazano', 'cancelled', 'canceled', 'isteklo', 'expired');
$fn$;

create or replace function public.poslo_duration_minutes(p_minutes integer)
returns integer language sql immutable set search_path = '' as $fn$
  select case when p_minutes between 30 and 60 * 1440 then p_minutes else 120 end;
$fn$;

create or replace function public.poslo_parse_start(p_date text)
returns timestamp language plpgsql stable set search_path = '' as $fn$
begin
  if p_date is null or p_date !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' then return null; end if;
  return p_date::timestamp;
exception when others then
  return null;
end;
$fn$;

-- 2) Trigger: provjera preklapanja pod zaključavanjem po firmi.
-- Pokreće se na SVAKI insert i SVAKI update (bez liste kolona), pa nijedna promjena ne može zaobići provjeru.
-- Provjera se preskače samo kad red poslije promjene NE zauzima termin (otkazan/istekao/bez firme), ili kad je update
-- red koji je i prije zauzimao termin, a firma, datum, trajanje i usluga su isti (npr. potvrda, završetak, podsjetnik).
-- Sve ostalo se provjerava: novi upis, vraćanje otkazanog/isteklog u aktivan status, promjena firme, datuma, trajanja ili usluge.
create or replace function public.poslo_reservation_guard()
returns trigger language plpgsql security definer set search_path = '' as $fn$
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
$fn$;

revoke all on function public.poslo_reservation_guard() from public, anon, authenticated;

drop trigger if exists poslo_reservation_guard on public.reservations;
create trigger poslo_reservation_guard
  before insert or update on public.reservations
  for each row execute function public.poslo_reservation_guard();

commit;
