-- Povrat automatskog usklađivanja kontakta: briše trigger na auth.users, funkcije i evidenciju neuspjelih pokušaja.
-- Rezervacije ostaju kakve jesu (s već usklađenim kontaktom). Za vraćanje STARIH kontakt vrijednosti iz kopije
-- pokreni i 20261129_contact_sync_restore.sql. Zaštita od dvostrukih rezervacija se ne dira.
begin;
drop trigger if exists poslo_contact_sync on auth.users;
drop function if exists public.poslo_auth_contact_changed();
drop function if exists public.poslo_sync_all_customer_contacts();
drop function if exists public.poslo_retry_contact_sync();
drop function if exists public.poslo_sync_customer_contact(uuid);
drop function if exists public.poslo_contact_name(jsonb);
drop table if exists public.poslo_contact_sync_failures;
commit;
