alter table public.businesses add column if not exists cancel_notice_hours integer not null default 2 check (cancel_notice_hours between 0 and 168);
