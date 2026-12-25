-- Povrat za 20261225_person_calendar.sql: zaštita ponovo gleda cijelu firmu (verzija iz 20261212_faza1).
-- Podaci ostaju. Kolone se ne brišu nego preimenuju: server po njima zna da je kalendar po osobi uključen,
-- pa se sam vraća na staro ponašanje. Kopije u šemi backup također ostaju.
begin;
set local lock_timeout = '5s';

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
revoke all on function public.poslo_reservation_guard() from public, anon, authenticated;

alter table public.employees rename column calendar to calendar_off;
alter table public.businesses rename column owner_calendar to owner_calendar_off;
commit;
