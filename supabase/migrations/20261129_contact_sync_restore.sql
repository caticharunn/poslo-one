-- OPCIONALNO, nakon rollbacka: vraća ime, telefon i e-mail u rezervacijama na vrijednosti iz kopije prije usklađivanja.
-- Mijenja SAMO customer_name / customer_phone / customer_email i SAMO redove koji postoje u kopiji.
-- Rezervacije nastale poslije usklađivanja se ne diraju.
begin;
update public.reservations r
   set customer_name = b.customer_name,
       customer_phone = b.customer_phone,
       customer_email = b.customer_email
  from backup.reservations_contact_20261129 b
 where b.id = r.id
   and (r.customer_name, r.customer_phone, r.customer_email) is distinct from (b.customer_name, b.customer_phone, b.customer_email);
commit;
