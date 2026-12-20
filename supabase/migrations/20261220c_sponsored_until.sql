-- Sponzor djelatnosti: firma je prva u svojoj djelatnosti, s oznakom "Sponzorisano", do ovog trenutka.
-- Uključuje samo administrator (master panel, preko servera); anon i authenticated nemaju pristup tabeli.
alter table public.businesses add column if not exists sponsored_until timestamptz;
comment on column public.businesses.sponsored_until is 'Sponzorstvo u djelatnosti traje do ovog trenutka (null = nije sponzor). Uključuje administrator.';
