-- Povrat zaštite rezervacija: briše samo trigger i pomoćne funkcije. Rezervacije i kopija u šemi backup ostaju netaknute.
begin;
drop trigger if exists poslo_reservation_guard on public.reservations;
drop function if exists public.poslo_reservation_guard();
drop function if exists public.poslo_parse_start(text);
drop function if exists public.poslo_duration_minutes(integer);
drop function if exists public.poslo_status_frees_slot(text);
commit;
