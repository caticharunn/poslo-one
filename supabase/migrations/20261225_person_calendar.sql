-- Svaka osoba ima svoj kalendar: vlasnik i svaki uposlenik imaju svoje radno vrijeme, pauze, odmor i svoje termine.
-- 1) Dvije nove kolone koje mogu biti prazne (prazno = važi radno vrijeme firme, sve kao do sada).
-- 2) Zaštita od duplih termina gleda OSOBU: ista osoba nikad nema dva termina u isto vrijeme.
--    Termin bez uposlenika (employee_id prazno) pripada vlasniku. Firma bez uposlenika radi potpuno isto kao prije.
--    Smještaj ostaje po jedinici (service_name), bez promjene.
-- Postojeći redovi se NE mijenjaju i NE brišu. Povrat: 20261225_person_calendar_rollback.sql.

begin;
set local lock_timeout = '5s';

-- 0) Sigurnosna kopija (nije dostupna preko API-ja). Ako kopija s tim imenom već postoji, migracija staje.
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table backup.reservations_20261225 as table public.reservations;
create table backup.employees_20261225 as table public.employees;
create table backup.businesses_20261225 as table public.businesses;
revoke all on backup.reservations_20261225, backup.employees_20261225, backup.businesses_20261225 from public, anon, authenticated;
alter table backup.reservations_20261225 enable row level security;
alter table backup.employees_20261225 enable row level security;
alter table backup.businesses_20261225 enable row level security;
do $chk$
begin
  if (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from backup.reservations_20261225 t)
       <> (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from public.reservations t)
     or (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from backup.employees_20261225 t)
       <> (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from public.employees t)
     or (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from backup.businesses_20261225 t)
       <> (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from public.businesses t) then
    raise exception 'ZAUSTAVLJENO: sigurnosna kopija nije identična podacima';
  end if;
end;
$chk$;

-- 1) Kalendar osobe: { week: {work_start, work_end, work_days, hours, breaks}, closed: [datumi], blocks: [{date,start,end}] }
alter table public.employees add column calendar jsonb;
alter table public.businesses add column owner_calendar jsonb;

-- 2) Zaštita po osobi. Od prethodne verzije (20261212_faza1) razlikuju se samo redovi označeni s "OSOBA".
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
     and old.service_name is not distinct from new.service_name
     and (old.employee_id is not distinct from new.employee_id -- OSOBA: promjena osobe ponovo prolazi provjeru,
          -- osim kad je uposlenik obrisan (strani ključ sam isprazni polje): brisanje ne smije pasti zbog starih termina
          or (new.employee_id is null and not exists (select 1 from public.employees e where e.id = old.employee_id)))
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
  v_stay := coalesce(v_stay, false);
  v_unit := case when v_stay then btrim(coalesce(new.service_name, '')) else null end;

  select r.id into v_conflict
    from public.reservations r
   where r.business_id = new.business_id
     and r.id <> new.id
     and not public.poslo_status_frees_slot(r.status)
     and not public.poslo_pending_expired(r.status, r.created_at, r.reservation_date) -- FAZA 1
     and (v_unit is null or btrim(coalesce(r.service_name, '')) = v_unit)
     and (v_stay or r.employee_id is not distinct from new.employee_id) -- OSOBA: samo termini iste osobe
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

commit;
