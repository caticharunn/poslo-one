-- AKTIVACIJA PLANERA: SAMO TEST (projekat woixwqpnpqteguntgmcq).
-- base_url je prazan: planer NIKAD ne šalje HTTP zahtjev, samo upisuje poziv u public.poslo_cron_calls.
-- Tabela poslo_cron_config ionako dozvoljava jedino adresu https://poslo.one, pa TEST ne može dobiti drugu adresu
-- greškom, a produkcijsku adresu ovdje namjerno ne postavljamo.
insert into public.poslo_cron_config (id, base_url, environment) values (true, null, 'test')
  on conflict (id) do update set base_url = null, environment = 'test';

select cron.schedule('poslo-reservations', '* * * * *', $$select public.poslo_cron_call('/api/cron/reservations')$$);
select cron.schedule('poslo-ical', '*/2 * * * *', $$select public.poslo_cron_call('/api/cron/ical')$$);
select cron.schedule('poslo-billing', '*/15 * * * *', $$select public.poslo_cron_call('/api/cron/billing')$$);
