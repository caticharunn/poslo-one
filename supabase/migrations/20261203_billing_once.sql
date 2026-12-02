-- Jednokratne uplate (mjesečno/godišnje) i podsjetnici pred istek paketa.
-- Samo DODAJE nove tabele i funkciju; postojeće tabele i podaci se ne mijenjaju.

create table if not exists public.billing_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  provider text not null default 'paypal',
  mode text not null check (mode in ('sandbox', 'live')),
  order_id text not null unique,
  plan text not null check (plan in ('starter', 'pro')),
  period text not null check (period in ('month', 'year')),
  amount numeric(10, 2) not null check (amount > 0),
  currency text not null,
  amount_km numeric(10, 2) not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  capture_id text,
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists billing_payments_business_idx on public.billing_payments (business_id, created_at desc);
create index if not exists billing_payments_pending_idx on public.billing_payments (status, created_at) where status = 'pending';
alter table public.billing_payments enable row level security;
-- Bez politika: čita i piše samo server (service role).

create table if not exists public.billing_reminders (
  business_id uuid not null references public.businesses(id) on delete cascade,
  until_at timestamptz not null,
  kind text not null check (kind in ('d7', 'd3', 'd1', 'd0')),
  sent_at timestamptz not null default now(),
  primary key (business_id, until_at, kind)
);
alter table public.billing_reminders enable row level security;

-- Potvrđena uplata produžava paket. Atomski i samo jednom po uplati (povratak sa PayPala i planer mogu doći istovremeno).
-- Novi period kreće od kasnijeg od: sada, kraj besplatnih 30 dana, trenutni plan_until.
create or replace function public.poslo_apply_payment(p_order_id text, p_capture_id text)
returns table (applied boolean, plan text, period_end timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  pay public.billing_payments%rowtype;
  biz public.businesses%rowtype;
  base timestamptz;
  new_end timestamptz;
begin
  select * into pay from public.billing_payments where order_id = p_order_id for update;
  if not found then
    raise exception 'POSLO_PAYMENT_UNKNOWN';
  end if;
  if pay.status = 'paid' then
    return query select false, pay.plan, pay.period_end;
    return;
  end if;

  select * into biz from public.businesses where id = pay.business_id for update;
  base := greatest(
    now(),
    coalesce(biz.created_at, now()) + interval '30 days',
    coalesce(biz.plan_until, now())
  );
  new_end := base + case when pay.period = 'year' then interval '12 months' else interval '1 month' end;

  update public.billing_payments
     set status = 'paid', capture_id = p_capture_id, paid_at = now(), period_start = base, period_end = new_end
   where id = pay.id;

  update public.businesses
     set plan = pay.plan, plan_until = new_end, billing_provider = 'paypal_once', billing_status = 'paid'
   where id = pay.business_id;

  return query select true, pay.plan, new_end;
end;
$$;

revoke all on function public.poslo_apply_payment(text, text) from public, anon, authenticated;
grant execute on function public.poslo_apply_payment(text, text) to service_role;
