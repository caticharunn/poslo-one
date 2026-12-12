-- ROLLBACK FAZE 1. Samostalan: ne zavisi od backup šeme ni od produkcije, radi isto na TEST-u i na produkciji.
-- Vraća poslo_reservation_guard doslovno kakav je bio prije faze 1 (kopirano iz produkcije 12. 12. 2026),
-- gasi planer i uklanja nove objekte. Podatke rezervacija ne dira.

-- 1) Ugasi poslove planera (ako postoje).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobname) from cron.job
     where jobname in ('poslo-reservations', 'poslo-ical', 'poslo-billing', 'poslo-cron-cleanup');
  end if;
end $$;

begin;

-- 2) Originalni trigger, bez ijedne izmjene.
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

-- 3) Ukloni nove objekte faze 1 (trigger ih više ne koristi).
drop function if exists public.poslo_cron_call(text);
drop function if exists public.poslo_cron_consume_token(text, text);
drop function if exists public.poslo_cron_try_lock(text, integer);
drop function if exists public.poslo_cron_unlock(text, boolean, text);
drop function if exists public.poslo_pending_expired(text, timestamptz, text);
drop table if exists public.poslo_cron_tokens;
drop table if exists public.poslo_cron_calls;
drop table if exists public.poslo_cron_config;
drop table if exists public.poslo_cron_state;

commit;

-- 4) Provjera: md5 definicije mora biti isti kao prije faze 1.
--    Očekivano: 26fbe387227309e0507c88c0195a98d7 (produkcija prije faze 1, provjereno 12. 12. 2026).
select md5(pg_get_functiondef('public.poslo_reservation_guard'::regproc)) as guard_md5;
-- pg_cron i pg_net ostaju instalirani (bez poslova ne rade ništa); po želji: drop extension pg_cron; drop extension pg_net;
