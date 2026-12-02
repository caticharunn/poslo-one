-- Povrat: uklanja samo ono što je dodala 20261203_billing_once.sql.
-- PAŽNJA: briše evidenciju jednokratnih uplata; prije toga je izvezite ako postoje stvarne uplate.
drop function if exists public.poslo_apply_payment(text, text);
drop table if exists public.billing_reminders;
drop table if exists public.billing_payments;
