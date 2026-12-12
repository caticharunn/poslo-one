-- AKTIVACIJA PLANERA: SAMO PRODUKCIJA (projekat qpptpbjksrqfqjunggrq). Izvršava se tek nakon testova i odobrenja.
insert into public.poslo_cron_config (id, base_url, environment) values (true, 'https://poslo.one', 'produkcija')
  on conflict (id) do update set base_url = excluded.base_url, environment = excluded.environment;

select cron.schedule('poslo-reservations', '* * * * *', $$select public.poslo_cron_call('/api/cron/reservations')$$);
select cron.schedule('poslo-ical', '*/2 * * * *', $$select public.poslo_cron_call('/api/cron/ical')$$);
select cron.schedule('poslo-billing', '*/15 * * * *', $$select public.poslo_cron_call('/api/cron/billing')$$);
-- Marketing namjerno ostaje samo na GitHub planeru dok ga posebno ne odobriš.
select cron.schedule('poslo-cron-cleanup', '17 3 * * *', $$
  delete from cron.job_run_details where end_time < now() - interval '7 days';
  delete from public.poslo_cron_calls where called_at < now() - interval '7 days';
$$);
