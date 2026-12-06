-- Povrat: briše recenzije i kolonu rasporeda (prije toga napraviti kopiju ako ima podataka).
drop table if exists public.business_reviews;
alter table public.businesses drop column if exists schedule;
