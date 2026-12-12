-- ROLLBACK FAZE 1. Vraća poslo_reservation_guard tačno kakav je bio (kopija iz backup_20261212._functions),
-- gasi planer i uklanja nove objekte. Podatke rezervacija ne dira.

select cron.unschedule(jobname) from cron.job where jobname in ('poslo-reservations', 'poslo-ical', 'poslo-billing', 'poslo-cron-cleanup');

begin;
do $$
declare v_def text;
begin
  select def into v_def from backup_20261212._functions where proname = 'poslo_reservation_guard';
  if v_def is null then raise exception 'Nema backup definicije triggera; prekid.'; end if;
  execute v_def;
end $$;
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
-- pg_cron i pg_net ostaju instalirani (bez poslova ne rade ništa); po želji:
-- drop extension pg_cron; drop extension pg_net;
