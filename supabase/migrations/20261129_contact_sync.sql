-- Kontakt klijenta = PROFIL (auth.users). Rezervacije čuvaju kopiju (panel, e-mailovi, podsjetnici),
-- a ova migracija je drži usklađenom: svaka izmjena profila se automatski upiše u SVE rezervacije TOG user_id.
-- Korisnik se prepoznaje isključivo po user_id; ime, telefon i e-mail se nikad ne koriste za spajanje korisnika.
--
-- Pravila usklađivanja (ista u funkciji, jednokratnom usklađivanju i triggeru):
--  * ime:     poslo_name -> full_name -> name (ako profil nema ime, ostaje ime iz rezervacije)
--  * telefon: samo ako ga profil ima; inače ostaje broj iz rezervacije
--  * e-mail:  samo POTVRĐENI e-mail (auth.users.email uz email_confirmed_at); nova adresa važi tek nakon potvrde
--  * mijenjaju se SAMO customer_name / customer_phone / customer_email i SAMO u redovima s tim user_id
--
-- Sigurnost: ako usklađivanje ne uspije, izmjena profila i prijava i dalje prolaze; user_id se upisuje u
-- poslo_contact_sync_failures i ponovo usklađuje (poslo_retry_contact_sync, poziva ga cron); cron usput pronađe i
-- uskladi svaku rezervaciju koja se razlikuje od profila, i kad neuspjeh nije evidentiran.
-- Zaštita od dvostrukih rezervacija (poslo_reservation_guard) se NE mijenja: izmjena samo kontakta ne pomjera termin.
-- Povrat: 20261129_contact_sync_rollback.sql (+ opcionalno 20261129_contact_sync_restore.sql za stare vrijednosti).

begin;
set local lock_timeout = '5s';

-- 0) Sigurnosna kopija rezervacija prije jednokratnog usklađivanja (mora biti nova i identična)
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table backup.reservations_contact_20261129 as table public.reservations;
revoke all on backup.reservations_contact_20261129 from public, anon, authenticated;
alter table backup.reservations_contact_20261129 enable row level security;
do $chk$
begin
  if (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from backup.reservations_contact_20261129 t)
     <> (select md5(coalesce(string_agg(t::text, '|' order by id), '')) from public.reservations t) then
    raise exception 'ZAUSTAVLJENO: sigurnosna kopija nije identična rezervacijama';
  end if;
end;
$chk$;

-- 1) Evidencija neuspjelih usklađivanja (za ponovni pokušaj)
create table if not exists public.poslo_contact_sync_failures (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempts integer not null default 1,
  last_error text,
  failed_at timestamptz not null default now()
);
alter table public.poslo_contact_sync_failures enable row level security;
revoke all on public.poslo_contact_sync_failures from public, anon, authenticated;

-- 2) Ime iz profila (isti redoslijed kao utils/customerContact.ts contactName)
create or replace function public.poslo_contact_name(p_meta jsonb)
returns text language sql immutable set search_path = '' as $fn$
  select left(coalesce(nullif(btrim(p_meta->>'poslo_name'), ''), nullif(btrim(p_meta->>'full_name'), ''), nullif(btrim(p_meta->>'name'), '')), 160);
$fn$;

-- 3) Usklađivanje jednog korisnika: samo njegove rezervacije, samo kontakt kolone, samo kad se nešto razlikuje
create or replace function public.poslo_sync_customer_contact(p_user_id uuid)
returns integer language plpgsql security definer set search_path = '' as $fn$
declare
  v_name text;
  v_phone text;
  v_email text;
  v_count integer := 0;
begin
  if p_user_id is null then
    return 0;
  end if;
  select public.poslo_contact_name(u.raw_user_meta_data),
         left(nullif(btrim(u.raw_user_meta_data->>'phone'), ''), 40),
         case when u.email_confirmed_at is not null then nullif(btrim(u.email), '') end
    into v_name, v_phone, v_email
    from auth.users u
   where u.id = p_user_id;
  if not found then
    return 0;
  end if;

  update public.reservations r
     set customer_name  = coalesce(v_name, r.customer_name),
         customer_phone = coalesce(v_phone, r.customer_phone),
         customer_email = coalesce(v_email, r.customer_email)
   where r.user_id = p_user_id
     and (r.customer_name  is distinct from coalesce(v_name, r.customer_name)
       or r.customer_phone is distinct from coalesce(v_phone, r.customer_phone)
       or r.customer_email is distinct from coalesce(v_email, r.customer_email));
  get diagnostics v_count = row_count;

  delete from public.poslo_contact_sync_failures where user_id = p_user_id;
  return v_count;
end;
$fn$;

-- 4) Ponovni pokušaj za neuspjele (cron) i puno usklađivanje svih korisnika (ručno, po potrebi)
create or replace function public.poslo_retry_contact_sync()
returns integer language plpgsql security definer set search_path = '' as $fn$
declare
  v_user uuid;
  v_done integer := 0;
begin
  -- a) Korisnici s evidentiranim neuspjehom. Red se briše SAMO kad usklađivanje uspije (unutar iste
  --    podtransakcije); ako ponovo ne uspije, red ostaje s većim brojem pokušaja i ide na kraj reda čekanja.
  for v_user in select f.user_id from public.poslo_contact_sync_failures f order by f.failed_at limit 500 loop
    begin
      perform public.poslo_sync_customer_contact(v_user);
      v_done := v_done + 1;
    exception when others then
      update public.poslo_contact_sync_failures
         set attempts = attempts + 1, last_error = left(sqlerrm, 500), failed_at = now()
       where user_id = v_user;
    end;
  end loop;

  -- b) Sigurnosna mreža: korisnici čije se rezervacije razlikuju od profila, i kad neuspjeh nije ni evidentiran.
  for v_user in
    select distinct r.user_id
      from public.reservations r
      join auth.users u on u.id = r.user_id
     where r.customer_name  is distinct from coalesce(public.poslo_contact_name(u.raw_user_meta_data), r.customer_name)
        or r.customer_phone is distinct from coalesce(left(nullif(btrim(u.raw_user_meta_data->>'phone'), ''), 40), r.customer_phone)
        or r.customer_email is distinct from coalesce(case when u.email_confirmed_at is not null then nullif(btrim(u.email), '') end, r.customer_email)
     limit 500
  loop
    begin
      perform public.poslo_sync_customer_contact(v_user);
      v_done := v_done + 1;
    exception when others then
      insert into public.poslo_contact_sync_failures (user_id, last_error)
      values (v_user, left(sqlerrm, 500))
      on conflict (user_id) do update
        set attempts = public.poslo_contact_sync_failures.attempts + 1,
            last_error = excluded.last_error,
            failed_at = now();
    end;
  end loop;
  return v_done;
end;
$fn$;

create or replace function public.poslo_sync_all_customer_contacts()
returns integer language plpgsql security definer set search_path = '' as $fn$
declare
  v_user uuid;
  v_rows integer := 0;
begin
  for v_user in select distinct r.user_id from public.reservations r where r.user_id is not null loop
    v_rows := v_rows + public.poslo_sync_customer_contact(v_user);
  end loop;
  return v_rows;
end;
$fn$;

-- 5) Trigger na profilu: svaka izmjena imena/telefona (user_metadata) ili potvrđenog e-maila
create or replace function public.poslo_auth_contact_changed()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  begin
    perform public.poslo_sync_customer_contact(new.id);
  exception when others then
    -- Prijava i izmjena profila nikad ne smiju pasti zbog usklađivanja: zabilježi i pokušaj ponovo kasnije.
    begin
      insert into public.poslo_contact_sync_failures (user_id, last_error)
      values (new.id, left(sqlerrm, 500))
      on conflict (user_id) do update
        set attempts = public.poslo_contact_sync_failures.attempts + 1,
            last_error = excluded.last_error,
            failed_at = now();
    exception when others then
      null;
    end;
  end;
  return null;
end;
$fn$;

revoke all on function public.poslo_contact_name(jsonb) from public, anon, authenticated;
revoke all on function public.poslo_sync_customer_contact(uuid) from public, anon, authenticated;
revoke all on function public.poslo_retry_contact_sync() from public, anon, authenticated;
revoke all on function public.poslo_sync_all_customer_contacts() from public, anon, authenticated;
revoke all on function public.poslo_auth_contact_changed() from public, anon, authenticated;
grant execute on function public.poslo_retry_contact_sync() to service_role;

drop trigger if exists poslo_contact_sync on auth.users;
create trigger poslo_contact_sync
  after update of email, email_confirmed_at, raw_user_meta_data on auth.users
  for each row
  when (old.email is distinct from new.email
     or old.email_confirmed_at is distinct from new.email_confirmed_at
     or old.raw_user_meta_data is distinct from new.raw_user_meta_data)
  execute function public.poslo_auth_contact_changed();

-- 6) Jednokratno usklađivanje postojećih rezervacija s trenutnim profilima
select public.poslo_sync_all_customer_contacts();

-- 7) Provjera: osim kontakt kolona ništa se nije promijenilo; svaka promjena odgovara profilu ISTOG user_id;
--    redovi bez user_id su netaknuti; broj redova isti. Inače se sve poništava.
do $chk$
declare
  v_bad integer;
begin
  if (select count(*) from public.reservations) <> (select count(*) from backup.reservations_contact_20261129) then
    raise exception 'ZAUSTAVLJENO: promijenio se broj rezervacija';
  end if;

  -- Poređenje KOMPLETNIH redova (sve kolone, i one koje bi se ikad dodale), osim tri kontakt kolone.
  select count(*) into v_bad
    from public.reservations r
    full join backup.reservations_contact_20261129 b on b.id = r.id
   where r.id is null or b.id is null
      or (to_jsonb(r) - 'customer_name' - 'customer_phone' - 'customer_email')
         is distinct from
         (to_jsonb(b) - 'customer_name' - 'customer_phone' - 'customer_email');
  if v_bad > 0 then
    raise exception 'ZAUSTAVLJENO: % rezervacija ima izmjenu izvan kontakt podataka', v_bad;
  end if;

  select count(*) into v_bad
    from public.reservations r
    join backup.reservations_contact_20261129 b on b.id = r.id
    left join auth.users u on u.id = r.user_id
   where (r.customer_name, r.customer_phone, r.customer_email) is distinct from (b.customer_name, b.customer_phone, b.customer_email)
     and (u.id is null
       or r.customer_name  is distinct from coalesce(public.poslo_contact_name(u.raw_user_meta_data), b.customer_name)
       or r.customer_phone is distinct from coalesce(left(nullif(btrim(u.raw_user_meta_data->>'phone'), ''), 40), b.customer_phone)
       or r.customer_email is distinct from coalesce(case when u.email_confirmed_at is not null then nullif(btrim(u.email), '') end, b.customer_email));
  if v_bad > 0 then
    raise exception 'ZAUSTAVLJENO: % rezervacija ima kontakt koji ne odgovara profilu svog user_id', v_bad;
  end if;
end;
$chk$;

commit;
