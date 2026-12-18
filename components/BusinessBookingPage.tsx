'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import Footer from './Footer';
import InquiryForm from './InquiryForm';
import ServicePhotoCarousel from './ServicePhotoCarousel';
import { loadBusinessProfile } from '../utils/profileCache';
import Icon from './Icon';
import PartnerLogo from './PartnerLogo';
import { categoryLabel, categoryOf } from '../utils/catalog';
import StayPicker from './StayPicker';
import { CHECK_OUT_TIME, checkInTime, isStayCategory, nightsBetween, occupiedNights } from '../utils/stay';
import { BOOKING_TEXT, statusText } from '../utils/bookingText';
import { splitDesc } from '../utils/serviceDesc';
import { bookingMinutes } from '../utils/duration';
import { employeeColor, employeeInitials, offerFor, type PublicEmployee } from '../utils/employees';
import { useLang } from './site/LangProvider';
import { statusKind } from '../utils/reservationFlow';
import { isValidName, isValidPhone, normalizePhone, profileContact } from '../utils/customerContact';

// "Moji termini" na stranici firme: samo aktivni termini ove firme koji još nisu prošli.
function isUpcomingActive(res: { status?: string; reservation_date: string; duration_minutes?: number; check_out?: string }) {
  const kind = statusKind(res.status);
  if (kind !== 'pending' && kind !== 'confirmed' && kind !== 'rescheduling') return false;
  const start = new Date(String(res.reservation_date).slice(0, 19));
  if (isNaN(start.getTime())) return true;
  const end = res.check_out
    ? new Date(`${res.check_out}T23:59:00`)
    : new Date(start.getTime() + (Number(res.duration_minutes) || 60) * 60000);
  return end.getTime() >= Date.now();
}

// Radni dani su u bazi na bosanskom (Pon, Uto, ...); na engleskom ih prikazujemo kao Mon, Tue, ...
const DAY_EN: Record<string, string> = { pon: 'Mon', uto: 'Tue', sri: 'Wed', cet: 'Thu', čet: 'Thu', pet: 'Fri', sub: 'Sat', ned: 'Sun' };
const dayLabel = (day: string, en: boolean) => (en ? DAY_EN[day.trim().toLocaleLowerCase('bs').slice(0, 3)] || day : day);
import { PARTNER_LOGOS } from '../utils/partnerLogos';
import InstallButton from './InstallButton';
import OpenInApp from './OpenInApp';
import BusinessReviews from './BusinessReviews';
import { dayPart, normalizeSchedule, slotAllowed, slotStep, slotsFor, type Schedule } from '../utils/schedule';

interface ServicePackage {
  id: string;
  serviceId?: string;
  name: string;
  price: string;
  duration: string;
  durationMinutes: number;
  badge?: string;
  desc: string;
  features: string[];
  photos?: string[];
  group?: string;
  ownerEmployee?: string;
}

interface Reservation {
  id?: number | string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  service_name: string;
  price: number;
  reservation_date: string;
  check_out?: string;
  business_id?: string;
  duration_minutes?: number;
  status: string;
}

interface BusyRange {
  start: number;
  end: number;
}

interface BusinessProfile {
  name: string;
  category: string;
  city: string;
  address: string;
  phone: string;
  work_start: string;
  work_end: string;
  work_days: string[];
  closed_dates: string[];
  schedule?: Schedule | null;
  logo_url: string;
  cover_url: string;
  certified?: boolean;
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);


// Oznake radnih dana iz baze ('Pon'...'Ned', i 'Cet' bez kvačice) prema Date.getDay().
const DAY_CODES = ['Ned', 'Pon', 'Uto', 'Sri', 'Cet', 'Pet', 'Sub'];
const normalizeDay = (d: string) => d.normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3).toLowerCase();

const formatToBalkanDate = (dateStr: string) => {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-');
  return `${day}.${month}.${year}.`;
};

const rangesOverlap = (startA: number, endA: number, ranges: BusyRange[]) => {
  return ranges.some((r) => startA < r.end && endA > r.start);
};

// Ovi podaci se koriste SAMO kao izvor opisa/oznaka za pakete (features, badge),
// nikad se ne prikazuju prije nego sto stignu stvarni podaci iz baze.
const LEGACY_PACKAGES: ServicePackage[] = [
  {
    id: 'basic',
    name: 'Basic Paket',
    price: '25 KM',
    duration: '2h',
    durationMinutes: 120,
    badge: 'Brzo & Efikasno',
    desc: 'Idealan za parcijalno čišćenje i osvježenje enterijera.',
    features: ['Dubinsko pranje 2 prednja sjedišta', 'Osvježavanje mirisa', 'Osnovno usisavanje']
  },
  {
    id: 'premium',
    name: 'Premium Paket',
    price: '130 KM',
    duration: '5h',
    durationMinutes: 300,
    badge: 'Najpopularnije',
    desc: 'Kompletno detaljno dubinsko pranje cijelog vozila.',
    features: ['Vađenje i pranje svih sjedišta', 'Tepisi i krovni tapacirung', 'Zaštita i sjaj svih plastika', 'Kompletno vanjsko pranje']
  }
];

const EMPTY_PROFILE: BusinessProfile = {
  name: '', category: '', city: '', address: '', phone: '',
  work_start: '', work_end: '', work_days: [], closed_dates: [], logo_url: '', cover_url: '',
};

export default function BusinessBookingPage({ slug, backHref = '/#djelatnosti' }: { slug: string; backHref?: string }) {
  const BUSINESS_SLUG = slug;
  const storageKey = slug === 'dubinsko-catic' ? 'poslo_one_catic_reservations' : `poslo_one_reservations_${slug}`;
  const router = useRouter();
  const [selectedPackage, setSelectedPackage] = useState<ServicePackage | null>(null);
  const [resDate, setResDate] = useState('');
  const [resTime, setResTime] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const { lang } = useLang();
  const t = BOOKING_TEXT[lang];
  const getReviewToken = useCallback(async () => (await supabase.auth.getSession()).data.session?.access_token ?? null, []);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  // Kontakt iz profila prijavljenog korisnika (jedini izvor istine). null = još se provjerava prijava.
  const [account, setAccount] = useState<{ name: string; phone: string; email: string } | null | false>(null);
  const [loading, setLoading] = useState(false);

  // Dok se podaci ne ucitaju iz baze, stranica prikazuje skeleton (nema "stare verzije")
  const [dataLoaded, setDataLoaded] = useState(false);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(EMPTY_PROFILE);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [serviceGroup, setServiceGroup] = useState('');
  const [employees, setEmployees] = useState<PublicEmployee[]>([]);
  const [employeeId, setEmployeeId] = useState('');

  // Termini za odabrani datum: radno vrijeme tog dana, bez pauza i zaključanih sati.
  // Razmak bira firma u panelu (inače početni za djelatnost); nudi se samo početak u kojem cijela usluga stane.
  const slotsOn = (date: string) => slotsFor(date, businessProfile, businessProfile.schedule, { step: slotStep(businessProfile.schedule, categoryOf(businessProfile.category)), duration: activeDurationMinutes })
    .filter((time) => slotAllowed(date, time, activeDurationMinutes, businessProfile, businessProfile.schedule));
  const workDaySet = useMemo(() => new Set(businessProfile.work_days.map(normalizeDay)), [businessProfile.work_days]);
  // Bez upisanih radnih dana: radi se od ponedjeljka do subote.
  const isWorkDay = (d: Date) => (workDaySet.size === 0 ? d.getDay() !== 0 : workDaySet.has(normalizeDay(DAY_CODES[d.getDay()])));

  const [successModalData, setSuccessModalData] = useState<Reservation | null>(null);

  const todayObj = new Date();
  todayObj.setHours(0, 0, 0, 0);

  const [calYear, setCalYear] = useState(todayObj.getFullYear());
  const [calMonth, setCalMonth] = useState(todayObj.getMonth());

  const [myReservations, setMyReservations] = useState<Reservation[]>([]);
  const [businessId, setBusinessId] = useState('');
  const activeReservations = useMemo(
    () => myReservations.filter((r) => isUpcomingActive(r) && (!r.business_id || !businessId || r.business_id === businessId)),
    [myReservations, businessId],
  );
  const [busyRanges, setBusyRanges] = useState<BusyRange[]>([]);
  const [takenRows, setTakenRows] = useState<{ reservation_date?: string; duration_minutes?: number; status?: string; service_name?: string }[]>([]);
  // Vile i apartmani: rezervacija od datuma do datuma; svaka usluga je posebna jedinica.
  const isStay = isStayCategory(categoryOf(businessProfile.category));
  // Firme koje rade po ponudi (građevina ili sve usluge "na upit"): nema kalendara, klijent šalje upit.
  const inquiryOnly =
    !isStay &&
    (['gradjevina-i-radovi', 'solarni-sistemi'].includes(categoryOf(businessProfile.category)) || (packages.length > 0 && packages.every((p) => p.price === 'Na upit')));
  const stayCheckInAt = checkInTime(businessProfile.work_start);
  const occupied = useMemo(
    () => (selectedPackage ? occupiedNights(takenRows, selectedPackage.name) : new Set<string>()),
    [takenRows, selectedPackage],
  );
  const [showMyTerminiModal, setShowMyTerminiModal] = useState(false);

  const [reservationToCancel, setReservationToCancel] = useState<Reservation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        setMyReservations(JSON.parse(saved));
      } catch (e) {
        console.error('Greška pri čitanju rezervacija:', e);
      }
    }
    fetchTakenSlots();

    // Vraca paket/datum/vrijeme koje je klijent izabrao prije prijave (poslije ucitanih paketa)
    const restorePending = (available: ServicePackage[]) => {
      const pending = sessionStorage.getItem('poslo_one_pending_booking');
      if (!pending) return;
      try {
        const booking = JSON.parse(pending);
        const packageChoice = available.find((item) => item.id === booking.packageId);
        if (packageChoice) setSelectedPackage(packageChoice);
        if (typeof booking.date === 'string') setResDate(booking.date);
        if (typeof booking.time === 'string') setResTime(booking.time);
        if (typeof booking.checkOut === 'string') setCheckOut(booking.checkOut);
        if (typeof booking.name === 'string') setClientName(booking.name);
        if (typeof booking.phone === 'string') setClientPhone(booking.phone);
      } catch {
        // ignorisi neispravan zapis
      }
      sessionStorage.removeItem('poslo_one_pending_booking');
    };

    loadBusinessProfile(BUSINESS_SLUG)
      .then((result) => {
        if (!result?.business) {
          setBusinessProfile({ ...EMPTY_PROFILE, name: '' });
          return;
        }
        const profile = result.business;
        if (profile.id) setBusinessId(String(profile.id));
        const activeStaff: PublicEmployee[] = Array.isArray(result.employees) ? result.employees.filter((e: PublicEmployee) => e && typeof e.id === 'string' && typeof e.name === 'string') : [];
        setEmployees(activeStaff);
        setBusinessProfile({
          name: profile.name || '',
          category: profile.category || '',
          city: profile.city || '',
          address: profile.address || '',
          phone: profile.phone || '',
          work_start: String(profile.work_start || '').slice(0, 5),
          work_end: String(profile.work_end || '').slice(0, 5),
          work_days: Array.isArray(profile.work_days) ? profile.work_days : [],
          closed_dates: Array.isArray(profile.closed_dates) ? profile.closed_dates : [],
          schedule: normalizeSchedule(profile.schedule),
          logo_url: typeof profile.logo_url === 'string' ? profile.logo_url : '',
          cover_url: typeof profile.cover_url === 'string' ? profile.cover_url : '',
          certified: profile.certified === true,
        });

        const services: {
          id: string;
          name: string;
          description: string | null;
          duration: string | null;
          price: number | null;
          price_on_request?: boolean | null;
          photos?: unknown;
          employee_id?: string | null;
        }[] = (Array.isArray(result.services) ? result.services : []).filter((s: { employee_id?: string | null }) => !s.employee_id || activeStaff.some((e) => e.id === s.employee_id));

        const mapped: ServicePackage[] = services.map((service, index) => {
          const legacy = slug === 'dubinsko-catic' ? LEGACY_PACKAGES.find((item) => item.name === service.name) || LEGACY_PACKAGES[index] : undefined;
          const duration = String(service.duration || legacy?.duration || '');
          const price = Number(service.price);
          const owner = service.employee_id ? activeStaff.find((e) => e.id === service.employee_id) : undefined;
          return {
            id: service.id,
            serviceId: service.id,
            name: service.name,
            price: service.price_on_request ? 'Na upit' : `${Number.isFinite(price) ? price.toLocaleString('bs-BA') : '0'} KM`,
            duration: duration || '2h',
            durationMinutes: bookingMinutes(duration, legacy?.durationMinutes || 120),
            desc: service.description || legacy?.desc || '',
            features: legacy?.features || [],
            badge: owner ? `${t.onlyWith}: ${owner.name.split(' ')[0]}` : legacy?.badge,
            ownerEmployee: owner?.id,
            photos: Array.isArray(service.photos) ? service.photos.filter((u): u is string => typeof u === 'string' && u.startsWith('https://')) : [],
            group: String((service as { group_name?: string | null }).group_name || '').trim(),
          };
        });
        setPackages(mapped);
        restorePending(mapped);
      })
      .catch((err) => {
        console.error('Profil biznisa nije učitan:', err);
        setBusinessProfile({ ...EMPTY_PROFILE, name: '' });
      })
      .finally(() => setDataLoaded(true));

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        setAccount(false);
        return;
      }
      const contact = profileContact(session.user);
      setAccount(contact);
      setClientName((current) => contact.name || current);
      setClientPhone((current) => contact.phone || current);
      const response = await fetch('/api/customer/reservations', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) return;
      const result = await response.json();
      setMyReservations(result.reservations || []);
      // Profil bez telefona: ponudi broj iz zadnje rezervacije (korisnik ga samo potvrdi; sprema se u profil).
      const lastPhone = (result.reservations || []).map((r: { customer_phone?: string }) => r.customer_phone).find((v: unknown) => isValidPhone(v));
      if (!contact.phone && lastPhone) setClientPhone((current) => current || String(lastPhone));
    });
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setAccount(profileContact(user));
    });
  }, []);

  const fetchTakenSlots = async () => {
    try {
      const res = await fetch(`/api/narudzbe?business=${BUSINESS_SLUG}`, { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.data) {
        const ranges: BusyRange[] = json.data
          .filter((item: any) => !['otkazano', 'cancelled', 'canceled', 'isteklo', 'expired'].includes(String(item.status || '').toLocaleLowerCase('bs')))
          .map((item: any) => {
            const start = new Date(item.reservation_date).getTime();
            const durationMin = item.duration_minutes || 120;
            const end = start + durationMin * 60000;
            return { start, end };
          });
        setBusyRanges(ranges);
        setTakenRows(json.data);
      }
    } catch (err) {
      console.error('Greška pri dohvatanju zauzetih termina:', err);
    }
  };

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackage || !resDate || (isStay ? !checkOut : !resTime)) {
      alert(isStay ? t.alertMissingStay : t.alertMissing);
      return;
    }

    setLoading(true);

    const formattedDateTime = isStay ? `${resDate}T${stayCheckInAt}:00` : `${resDate}T${resTime}:00`;
    const unitPrice = Number((isStay ? selectedPackage.price : shownPrice).replace(/[^0-9]/g, '')) || 0;
    const priceNum = isStay ? unitPrice * Math.max(1, nightsBetween(resDate, checkOut)) : unitPrice;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        sessionStorage.setItem('poslo_one_pending_booking', JSON.stringify({
          packageId: selectedPackage.id,
          date: resDate,
          time: resTime,
          checkOut,
        }));
        router.push(`/nalog?next=${encodeURIComponent(`/katalog/${slug}`)}`);
        return;
      }
      // Podaci se uzimaju iz profila. Ako nešto nedostaje, korisnik to dopuni ovdje i to se sprema u PROFIL (ne u rezervaciju).
      let contact = profileContact(session.user);
      const fill: Record<string, string> = {};
      if (!isValidName(contact.name)) {
        if (!isValidName(clientName)) { alert(t.badName); return; }
        fill.poslo_name = clientName.trim();
      }
      if (!isValidPhone(contact.phone)) {
        if (!isValidPhone(clientPhone)) { alert(t.badPhone); return; }
        fill.phone = normalizePhone(clientPhone);
      }
      if (Object.keys(fill).length) {
        const { data: saved, error: saveError } = await supabase.auth.updateUser({ data: fill });
        if (saveError || !saved.user) { alert(t.profileSaveError); return; }
        contact = profileContact(saved.user);
        setAccount(contact);
      }
      if (!contact.email) {
        alert(t.alertName);
        return;
      }
      const customerName = contact.name;
      const { data: { session: fresh } } = await supabase.auth.getSession();
      const response = await fetch('/api/narudzbe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(fresh || session).access_token}` },
        body: JSON.stringify({
          business_slug: BUSINESS_SLUG,
          service_name: selectedPackage.name,
          service_id: selectedPackage.serviceId,
          price: priceNum,
          reservation_date: formattedDateTime,
          duration_minutes: selectedPackage.durationMinutes,
          ...(isStay ? { stay: { check_in: resDate, check_out: checkOut } } : {}),
          ...(!isStay && employees.some((e) => e.id === employeeId) ? { employee_id: employeeId } : {}),
          lang,
          status: 'Na čekanju',
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.serverError);

      const newReservation: Reservation = {
        id: result.data && result.data[0] ? result.data[0].id : Date.now(),
        customer_name: customerName,
        customer_phone: contact.phone,
        customer_email: contact.email,
        service_name: selectedPackage.name,
        price: priceNum,
        reservation_date: formattedDateTime,
        check_out: isStay ? checkOut : undefined,
        // Status vraća server: "Potvrđeno" kad firma ima automatsku potvrdu, inače čeka potvrdu.
        status: (result.data && result.data[0] && result.data[0].status) || 'Na čekanju',
      };

      const updated = [newReservation, ...myReservations];
      setMyReservations(updated);
      localStorage.setItem(storageKey, JSON.stringify(updated));

      await fetchTakenSlots();
      setSuccessModalData(newReservation);

      setSelectedPackage(null);
      setResDate('');
      setResTime('');
      setCheckOut('');
      setClientName('');
      setClientPhone('');
    } catch (err: any) {
      alert(t.bookingError + err.message);
    } finally {
      setLoading(false);
    }
  };

  const confirmCancelReservation = async () => {
    if (!reservationToCancel) return;

    setIsDeleting(true);
    const id = reservationToCancel.id;

    try {
      if (typeof id === 'number' || typeof id === 'string') {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error(t.loginAgainCancel);
        const cancelResponse = await fetch('/api/cancel-appointment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
          body: JSON.stringify({ id }),
        });
        if (!cancelResponse.ok && cancelResponse.status !== 404) {
          const cancelResult = await cancelResponse.json().catch(() => null);
          throw new Error(cancelResult?.error || t.notCancelled);
        }
      }

      const updated = myReservations.filter((r) => r.id !== id);
      setMyReservations(updated);
      localStorage.setItem(storageKey, JSON.stringify(updated));

      await fetchTakenSlots();
      setReservationToCancel(null);
    } catch (err: any) {
      alert(t.cancelError + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Izabrani uposlenik može imati svoju cijenu i trajanje za ovu uslugu (vlasnik ih postavlja u panelu).
  const chosenEmployee = employees.find((e) => e.id === employeeId);
  const employeeOffer = selectedPackage && chosenEmployee ? offerFor(chosenEmployee, selectedPackage.serviceId || selectedPackage.id, selectedPackage.ownerEmployee) : null;
  const shownPrice = selectedPackage ? (employeeOffer?.price != null && selectedPackage.price !== 'Na upit' ? `${employeeOffer.price.toLocaleString('bs-BA')} KM` : selectedPackage.price) : '';
  const shownDuration = selectedPackage ? employeeOffer?.duration || selectedPackage.duration : '';
  const activeDurationMinutes = selectedPackage ? (employeeOffer?.duration ? bookingMinutes(employeeOffer.duration, selectedPackage.durationMinutes) : selectedPackage.durationMinutes) : 30;
  useEffect(() => {
    // Uposlenikovu uslugu radi samo on: odmah se izabere; inače se poništi osoba koja ne radi izabranu uslugu.
    if (selectedPackage?.ownerEmployee) { if (employeeId !== selectedPackage.ownerEmployee) setEmployeeId(selectedPackage.ownerEmployee); }
    else if (selectedPackage && chosenEmployee && !offerFor(chosenEmployee, selectedPackage.serviceId || selectedPackage.id).ok) setEmployeeId('');
  }, [selectedPackage, chosenEmployee, employeeId]);
  const pickableEmployees = selectedPackage ? employees.filter((e) => offerFor(e, selectedPackage.serviceId || selectedPackage.id, selectedPackage.ownerEmployee).ok) : employees;

  // Dok podaci iz baze ne stignu, prikazi skeleton umjesto stare/ugradjene verzije
  if (!dataLoaded) {
    return (
      <main className="relative min-h-screen bg-[#030712] text-white overflow-x-hidden font-sans">
        <div className="pt-32 pb-24 px-4 max-w-6xl mx-auto space-y-10">
          <div className="h-56 animate-pulse rounded-3xl border border-white/10 bg-[#0b0f19]" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-80 animate-pulse rounded-3xl border border-white/10 bg-[#0b0f19]" />
            <div className="h-80 animate-pulse rounded-3xl border border-white/10 bg-[#0b0f19]" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative min-h-screen bg-[#030712] text-white overflow-x-hidden font-sans">

      <div className="fade-in pt-32 pb-24 px-4 max-w-6xl mx-auto space-y-10">
        <OpenInApp slug={BUSINESS_SLUG} />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href={backHref}
            className="web-only inline-flex items-center gap-2 text-xs font-semibold text-gray-400 hover:text-blue-400 bg-[#0b0f19] px-4 py-2.5 rounded-xl border border-white/10 transition-all hover:border-blue-500/40"
          >
            {t.back}
          </Link>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {activeReservations.length > 0 && (
              <button
                onClick={() => setShowMyTerminiModal(true)}
                className="whitespace-nowrap text-xs font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 px-3.5 py-2.5 rounded-xl border border-blue-500/30 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Icon name="calendar" className="h-4 w-4 flex-none" /> {t.myBookings} ({activeReservations.length})
              </button>
            )}

            <span className="whitespace-nowrap text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-3 py-2 rounded-full border border-emerald-500/20 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> {t.slotsAvailable}
            </span>
          </div>
        </div>

        <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#0e172a] to-[#0b0f19] border border-white/10 p-6 md:p-10 shadow-2xl ${businessProfile.cover_url ? 'md:pt-72' : ''}`}>
          {businessProfile.cover_url && (
            // Telefon: naslovna slika cijela, iznad naziva (bez preklapanja s tekstom na slici).
            <div aria-hidden="true" className="-mx-6 -mt-6 mb-5 md:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={businessProfile.cover_url} alt="" decoding="async" fetchPriority="high" onError={() => setBusinessProfile((p) => ({ ...p, cover_url: '' }))} className="block h-auto max-h-[300px] w-full object-cover" />
            </div>
          )}
          {businessProfile.cover_url ? (
            // Računar: naslovna slika gore čista, prema nazivu firme se postepeno zamuti i stopi s pozadinom.
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 hidden h-[78%] fade-in md:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={businessProfile.cover_url} alt="" decoding="async" onError={() => setBusinessProfile((p) => ({ ...p, cover_url: '' }))} className="absolute inset-0 h-full w-full object-cover" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={businessProfile.cover_url} alt="" decoding="async" className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl [mask-image:linear-gradient(to_bottom,transparent_35%,black_80%)]" />
              <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-[#0b0f19]/30 to-[#0b0f19]" />
            </div>
          ) : (
            <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
          )}

          <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div className="space-y-3">
              {businessProfile.certified ? (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold uppercase tracking-wider">
                  {t.certified}
                </div>
              ) : null}
              <div className="flex items-center gap-4">
                {(businessProfile.logo_url || PARTNER_LOGOS[slug]) && (
                  <PartnerLogo slug={slug} name={businessProfile.name} src={businessProfile.logo_url} className="h-16 w-16 md:h-20 md:w-20" />
                )}
                <div className="min-w-0">
                  <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight [overflow-wrap:anywhere]">
                    {businessProfile.name}
                  </h1>
                  {businessProfile.category && (
                    <p className="mt-1 text-sm font-medium text-blue-300/90">{categoryLabel(businessProfile.category, lang)}</p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-gray-300 pt-1">
                {(businessProfile.address || businessProfile.city) && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([businessProfile.name, businessProfile.address, businessProfile.city].filter(Boolean).join(', '))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t.openMap}
                    className="flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5 transition hover:border-blue-500/40 active:scale-[0.98]"
                  >
                    <Icon name="mapPin" className="h-3.5 w-3.5 flex-none text-blue-400" />{[businessProfile.address, businessProfile.city].filter(Boolean).join(', ')}
                    <span className="text-[10px] font-semibold text-blue-300">{t.map}</span>
                  </a>
                )}
                {businessProfile.phone && (
                  <a href={`tel:${businessProfile.phone.replace(/[^\d+]/g, '')}`}  title={t.call} className="flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5 transition hover:border-blue-500/40 active:scale-[0.98]">
                    <Icon name="phone" className="h-3.5 w-3.5 flex-none text-blue-400" />{businessProfile.phone}
                    <span className="text-[10px] font-semibold text-blue-300">{t.call}</span>
                  </a>
                )}
                {businessProfile.work_start && businessProfile.work_end && (
                  <span className="flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5 text-blue-400">
                    <Icon name="clock" className="h-3.5 w-3.5 flex-none" />{businessProfile.work_days.length > 0 ? `${businessProfile.work_days.map((d) => dayLabel(d, lang === 'en')).join(' – ')}: ` : ''}{businessProfile.work_start} – {businessProfile.work_end}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-full bg-blue-600 text-white font-black text-sm flex items-center justify-center shadow-lg shadow-blue-600/30">1</span>
            <h2 className="text-xl font-bold text-white">{isStay ? t.step1Stay : t.step1}</h2>
          </div>

          {packages.length === 0 && (
            <div className="p-4 bg-[#0b0f19] border border-white/10 rounded-2xl text-center text-sm text-gray-400">
              {t.noServices}
            </div>
          )}

          {(() => {
            // Grupe usluga (npr. Šišanje, Brada): s bar dvije grupe prikazuju se dugmad grupa, kao u aplikaciji.
            const names: string[] = [];
            for (const p of packages) { const g = p.group || t.otherGroup; if (!names.includes(g)) names.push(g); }
            if (names.length < 2) return null;
            const other = names.indexOf(t.otherGroup);
            if (other >= 0 && other < names.length - 1) { names.splice(other, 1); names.push(t.otherGroup); }
            const active = names.includes(serviceGroup) ? serviceGroup : names[0];
            return (
              <div role="tablist" className="flex flex-wrap gap-2">
                {names.map((g) => (
                  <button key={g} type="button" role="tab" aria-selected={g === active} onClick={() => setServiceGroup(g)}
                    className={`rounded-xl border px-3.5 py-2 text-sm font-bold ${g === active ? 'border-blue-500 bg-blue-500/15 text-blue-200' : 'border-white/10 bg-[#0b0f19] text-gray-300 hover:border-white/20'}`}>
                    {g} <span className="text-xs font-semibold text-gray-500">{packages.filter((p) => (p.group || t.otherGroup) === g).length}</span>
                  </button>
                ))}
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {packages.filter((pkg) => {
              const names = Array.from(new Set(packages.map((p) => p.group || t.otherGroup)));
              if (names.length < 2) return true;
              const ordered = [...names.filter((n) => n !== t.otherGroup), ...names.filter((n) => n === t.otherGroup)];
              const active = ordered.includes(serviceGroup) ? serviceGroup : ordered[0];
              return (pkg.group || t.otherGroup) === active;
            }).map((pkg) => {
              const isSelected = selectedPackage?.id === pkg.id;
              return (
                <div
                  key={pkg.id}
                  onClick={() => {
                    setSelectedPackage(pkg);
                    setResTime('');
                    if (isStay && selectedPackage?.id !== pkg.id) { setResDate(''); setCheckOut(''); }
                    // Odmah dole na sljedeći korak (upit ili datum), kao u aplikaciji.
                    requestAnimationFrame(() => document.getElementById('korak-2')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
                  }}
                  className={`relative p-6 rounded-3xl border cursor-pointer transition-all duration-200 flex flex-col justify-between ${
                    isSelected
                      ? 'bg-gradient-to-b from-blue-900/20 to-[#0b0f19] border-blue-500 shadow-xl shadow-blue-500/10 scale-[1.01]'
                      : 'bg-[#0b0f19] border-white/10 hover:border-white/25 hover:bg-[#0e1424]'
                  }`}
                >
                  <div>
                    <ServicePhotoCarousel photos={pkg.photos || []} title={pkg.name} />
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        {pkg.badge && (
                          <span className="mb-2 inline-block text-[10px] font-bold text-blue-400 uppercase tracking-widest bg-blue-500/10 px-2.5 py-1 rounded-md border border-blue-500/20">
                            {pkg.badge}
                          </span>
                        )}
                        <h3 className="text-2xl font-extrabold text-white">{pkg.name}</h3>
                        {!isStay && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-400 mt-1">
                            <Icon name="clock" className="h-3.5 w-3.5 flex-none" /> {t.duration}: <span className="text-blue-400">{pkg.duration}</span>
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-2xl font-black text-blue-400 block">{pkg.price === 'Na upit' ? t.priceOnRequest : pkg.price}</span>
                        {isStay && pkg.price !== 'Na upit' && <span className="text-[11px] font-semibold text-gray-400">{t.perNight}</span>}
                      </div>
                    </div>

                    {(() => {
                      const { intro, items } = splitDesc(pkg.desc, pkg.features);
                      return (
                        <>
                          {intro && <p className="text-xs text-gray-400 mb-6 leading-relaxed">{intro}</p>}
                          {items.length > 0 && <div className="space-y-2 border-t border-white/5 pt-4">
                            <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-gray-500">{t.included}</p>
                            {items.map((feat, idx) => (
                              <div key={idx} className="flex items-start gap-2 text-xs text-gray-300">
                                <span className="text-blue-400 font-bold">✓</span> <span className="flex-1">{feat}</span>
                              </div>
                            ))}
                          </div>}
                        </>
                      );
                    })()}
                  </div>

                  <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-400">
                      {isSelected ? t.selected : t.clickToSelect}
                    </span>
                    <div className={`w-6 h-6 rounded-full border flex items-center justify-center transition-all ${
                      isSelected ? 'border-blue-500 bg-blue-500 text-white' : 'border-white/20'
                    }`}>
                      {isSelected && <span className="text-xs font-bold">✓</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {inquiryOnly ? (
          <div id="korak-2" className="scroll-mt-24 space-y-4 pt-4">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-blue-600 text-white font-black text-sm flex items-center justify-center shadow-lg shadow-blue-600/30">2</span>
              <h2 className="text-xl font-bold text-white">{t.step2Inquiry}</h2>
            </div>
            <div className="bg-[#0b0f19] border border-white/10 p-6 rounded-3xl space-y-4">
              <p className="text-sm text-gray-400">
                {t.inquiryHint}
                {selectedPackage && <span className="mt-1 block font-semibold text-blue-300">{selectedPackage.name}</span>}
              </p>
              <InquiryForm
                key={selectedPackage?.id || 'none'}
                businessSlug={BUSINESS_SLUG}
                t={t}
                service={selectedPackage?.name}
                services={packages.map((p) => p.name)}
                messagePlaceholder={t.inquiryMessage}
              />
            </div>
          </div>
        ) : (
        <form onSubmit={handleBooking} className="space-y-10">

          <div id="korak-2" className="scroll-mt-24 space-y-4 pt-4">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-blue-600 text-white font-black text-sm flex items-center justify-center shadow-lg shadow-blue-600/30">2</span>
              <h2 className="text-xl font-bold text-white">{isStay ? t.step2Stay : t.step2}</h2>
            </div>

            {!selectedPackage && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-center text-xs text-amber-400 font-semibold">
                {isStay ? t.pickUnitFirst : t.pickPackageFirst}
              </div>
            )}

            {isStay ? (
              <StayPicker
                t={t}
                occupied={occupied}
                closed={businessProfile.closed_dates}
                checkIn={resDate}
                checkOut={checkOut}
                onChange={(ci, co) => { setResDate(ci); setCheckOut(co); setResTime(ci ? stayCheckInAt : ''); }}
                disabled={!selectedPackage}
                checkInAt={stayCheckInAt}
                checkOutAt={CHECK_OUT_TIME}
                pricePerNight={selectedPackage && selectedPackage.price !== 'Na upit' ? Number(selectedPackage.price.replace(/[^0-9]/g, '')) || 0 : null}
                priceOnRequest={selectedPackage?.price === 'Na upit'}
              />
            ) : (
            <div className="space-y-4">
            {pickableEmployees.length > 0 && (
              <div className="bg-[#0b0f19] border border-white/10 p-5 rounded-3xl space-y-3">
                <p className="text-sm font-bold text-white">{t.whoTitle}</p>
                <div role="radiogroup" aria-label={t.whoTitle} className="flex gap-2 overflow-x-auto pb-1">
                  {[...(selectedPackage?.ownerEmployee ? [] : [{ id: '', name: t.anyone, title: null as string | null, services: null }]), ...pickableEmployees].map((e) => {
                    const o = e.id && selectedPackage ? offerFor(e, selectedPackage.serviceId || selectedPackage.id, selectedPackage.ownerEmployee) : null;
                    const priceLabel = e.id && selectedPackage && selectedPackage.price !== 'Na upit' ? (o?.price != null ? `${o.price.toLocaleString('bs-BA')} KM` : selectedPackage.price) : '';
                    const on = employeeId === e.id;
                    return (
                      <button key={e.id || 'any'} type="button" role="radio" aria-checked={on} onClick={() => setEmployeeId(e.id)} className="w-[76px] shrink-0 text-center">
                        <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 ${on ? 'border-blue-500' : 'border-transparent'}`}>
                          {e.id ? (
                            <span className="flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: employeeColor(e.id) }}>{employeeInitials(e.name)}</span>
                          ) : (
                            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-gray-300" aria-hidden="true">
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></svg>
                            </span>
                          )}
                        </span>
                        <span className={`mt-1.5 block truncate text-xs font-bold ${on ? 'text-white' : 'text-gray-300'}`}>{e.id ? e.name.split(' ')[0] : e.name}</span>
                        {e.title && <span className="block truncate text-[10px] text-gray-500">{e.title}</span>}
                        {priceLabel && <span className="block truncate text-[10px] font-bold text-blue-400">{priceLabel}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="bg-[#0b0f19] border border-white/10 p-6 rounded-3xl space-y-6">

              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs text-gray-400 font-medium block">{t.selectedDate}</span>
                  <span className="text-sm font-bold text-blue-400">
                    {resDate ? formatToBalkanDate(resDate) : t.noDate}
                  </span>
                </div>
                <div className="flex items-center gap-2 bg-[#030712] p-1.5 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setCalMonth((prev) => (prev === 0 ? 11 : prev - 1))}
                    className="px-2.5 py-1 text-xs bg-[#0b0f19] hover:bg-blue-600 rounded-lg text-white font-bold transition-all"
                  >
                    ◀
                  </button>
                  <span className="text-xs font-bold px-2 text-white">
                    {t.months[calMonth]} {calYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalMonth((prev) => (prev === 11 ? 0 : prev + 1))}
                    className="px-2.5 py-1 text-xs bg-[#0b0f19] hover:bg-blue-600 rounded-lg text-white font-bold transition-all"
                  >
                    ▶
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-7 gap-1 text-center">
                  {t.days.map((d) => (
                    <span key={d} className="text-[11px] font-bold text-gray-500 uppercase">{d}</span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: new Date(calYear, calMonth, 1).getDay() === 0 ? 6 : new Date(calYear, calMonth, 1).getDay() - 1 }).map((_, i) => (
                    <div key={`empty-${i}`} />
                  ))}

                  {Array.from({ length: new Date(calYear, calMonth + 1, 0).getDate() }).map((_, index) => {
                    const dayNum = index + 1;
                    const currentDateObj = new Date(calYear, calMonth, dayNum);
                    currentDateObj.setHours(0, 0, 0, 0);

                    const isPast = currentDateObj < todayObj;
                    const isSunday = !isWorkDay(currentDateObj);

                    const mStr = (calMonth + 1) < 10 ? `0${calMonth + 1}` : `${calMonth + 1}`;
                    const dStr = dayNum < 10 ? `0${dayNum}` : `${dayNum}`;
                    const fullDateStr = `${calYear}-${mStr}-${dStr}`;

                    const daySlots = slotsOn(fullDateStr);
                    const freeSlotsCount = daySlots.filter((t) => {
                      const slotStart = new Date(`${fullDateStr}T${t}:00`).getTime();
                      const slotEnd = slotStart + activeDurationMinutes * 60000;
                      return slotStart > Date.now() && !rangesOverlap(slotStart, slotEnd, busyRanges);
                    }).length;

                    const isFullyBooked = freeSlotsCount === 0;
                    const isClosed = businessProfile.closed_dates.includes(fullDateStr);
                    const isDisabled = isPast || isSunday || isFullyBooked || isClosed;
                    const isSelected = resDate === fullDateStr;

                    return (
                      <button
                        key={fullDateStr}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => {
                          if (!isDisabled) {
                            setResDate(fullDateStr);
                            setResTime("");
                          }
                        }}
                        className={`py-2.5 rounded-xl text-xs font-bold transition-all border relative ${
                          isDisabled
                            ? "opacity-30 cursor-not-allowed bg-gray-900 border-transparent text-gray-600"
                            : isSelected
                            ? "bg-blue-600 text-white border-blue-400 shadow-lg shadow-blue-600/30 scale-105"
                            : "bg-[#030712] border-white/10 text-gray-300 hover:border-blue-500/50 hover:bg-[#080d1a]"
                        }`}
                      >
                        {dayNum}
                        {isFullyBooked && !isPast && !isSunday && (
                          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 bg-red-500 rounded-full"></span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {resDate ? (
                <div className="pt-4 border-t border-white/10">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
                    {t.freeSlotsFor} <span className="text-blue-400">{formatToBalkanDate(resDate)}</span>
                    {selectedPackage && <span className="text-gray-500"> ({t.durationLower}: {shownDuration})</span>}:
                  </label>
                  {(() => {
                    // Samo slobodni termini (zauzeti se ne prikazuju), grupisani po dijelu dana.
                    const free = slotsOn(resDate).filter((time) => {
                      const slotStart = new Date(`${resDate}T${time}:00`).getTime();
                      return slotStart > Date.now() && !rangesOverlap(slotStart, slotStart + activeDurationMinutes * 60000, busyRanges);
                    });
                    if (!free.length) return <p className="rounded-xl border border-white/5 bg-[#030712] p-3 text-center text-xs text-gray-400">{t.noFreeSlots}</p>;
                    const parts = [['morning', t.partMorning], ['afternoon', t.partAfternoon], ['evening', t.partEvening]] as const;
                    return (
                      <div className="space-y-4">
                        {parts.map(([key, label]) => {
                          const times = free.filter((time) => dayPart(time) === key);
                          if (!times.length) return null;
                          return (
                            <div key={key}>
                              <p className="mb-2 text-[11px] font-semibold text-gray-500">{label}</p>
                              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                                {times.map((time) => (
                                  <button key={time} type="button" onClick={() => setResTime(time)}
                                    className={`py-2 rounded-xl text-xs font-bold transition-all border ${resTime === time ? 'bg-blue-600 text-white border-blue-400 shadow-md shadow-blue-600/30 scale-105' : 'bg-[#030712] text-gray-300 border-white/10 hover:border-blue-500/40'}`}>
                                    {time}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="p-3 bg-[#030712] rounded-xl border border-white/5 text-center text-xs text-gray-500 italic">
                  {t.pickDayHint}
                </div>
              )}

            </div>
            </div>
            )}
          </div>

          {/* Pregled i potvrda: kontakt se uzima iz profila, korisnik ništa ne upisuje ponovo */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-blue-600 text-white font-black text-sm flex items-center justify-center shadow-lg shadow-blue-600/30">3</span>
              <h2 className="text-xl font-bold text-white">{t.reviewTitle}</h2>
            </div>

            <div className="bg-gradient-to-br from-blue-900/25 via-[#0b0f19] to-[#0b0f19] border border-blue-500/25 rounded-3xl p-6 md:p-8 space-y-6 shadow-2xl">
              <div>
                <span className="text-xs font-bold text-blue-400 uppercase tracking-widest block mb-1">{t.summary}</span>
                <p className="text-base font-extrabold text-white">
                  {selectedPackage
                    ? isStay
                      ? `${selectedPackage.name}${resDate && checkOut ? ` — ${t.nights(nightsBetween(resDate, checkOut))}` : ''}`
                      : `${selectedPackage.name} — ${shownPrice === 'Na upit' ? t.priceOnRequest : shownPrice} (${shownDuration})`
                    : isStay ? t.noUnit : t.noPackage}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  {isStay
                    ? resDate && checkOut
                      ? `${t.checkIn}: ${formatToBalkanDate(resDate)} (${t.checkInFrom} ${stayCheckInAt}) · ${t.checkOut}: ${formatToBalkanDate(checkOut)} (${t.checkOutUntil} ${CHECK_OUT_TIME})`
                      : t.pickDates
                    : resDate && resTime ? `${t.appointment}: ${formatToBalkanDate(resDate)} ${t.at} ${resTime}h` : t.pickDateTime}
                </p>
                {!isStay && employees.some((e) => e.id === employeeId) && (
                  <p className="mt-1 text-xs font-semibold text-blue-300">{t.withEmployee}: {employees.find((e) => e.id === employeeId)?.name}</p>
                )}
              </div>

              <div className="border-t border-white/10 pt-5">
                {account === false ? (
                  <p className="text-sm text-gray-300">{t.loginHint}</p>
                ) : account ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-gray-400">{t.yourDetails}</span>
                      <Link href="/profil" className="text-xs font-semibold text-blue-300 hover:text-blue-200">{t.editProfile}</Link>
                    </div>
                    <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                      {[
                        { k: t.namePlain, v: account.name, ok: isValidName(account.name) },
                        { k: t.phonePlain, v: account.phone, ok: isValidPhone(account.phone) },
                        { k: t.emailPlain, v: account.email, ok: Boolean(account.email) },
                      ].map((row) => (
                        <div key={row.k} className="min-w-0 rounded-2xl bg-[#030712]/70 border border-white/5 px-4 py-3">
                          <dt className="text-[11px] text-gray-500">{row.k}</dt>
                          <dd className={`truncate font-semibold ${row.ok ? 'text-white' : 'text-amber-300'}`}>{row.ok ? row.v : '—'}</dd>
                        </div>
                      ))}
                    </dl>
                    {(!isValidName(account.name) || !isValidPhone(account.phone)) ? (
                      <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-4 space-y-3">
                        <p className="text-sm font-bold text-amber-200">{t.completeProfile}</p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {!isValidName(account.name) && (
                            <input
                              type="text"
                              autoComplete="name"
                              placeholder={t.fullNamePh}
                              value={clientName}
                              onChange={(e) => setClientName(e.target.value)}
                              className="w-full bg-[#030712] border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-blue-500"
                            />
                          )}
                          {!isValidPhone(account.phone) && (
                            <input
                              type="tel"
                              autoComplete="tel"
                              placeholder="061 123 456"
                              value={clientPhone}
                              onChange={(e) => setClientPhone(e.target.value)}
                              className="w-full bg-[#030712] border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-blue-500"
                            />
                          )}
                        </div>
                        <p className="text-xs text-amber-100/70">{t.completeHint}</p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-gray-500">{t.fromProfile}</p>
                    )}
                  </div>
                ) : (
                  <div className="h-16 animate-pulse rounded-2xl bg-white/[0.04]" />
                )}
              </div>

              <button
                type="submit"
                disabled={loading || !selectedPackage || !resDate || (isStay ? !checkOut : !resTime)}
                className="w-full px-8 py-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white font-extrabold text-sm rounded-2xl transition-all shadow-xl shadow-blue-600/30 flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
              >
                {loading ? t.saving : account === false ? t.loginToConfirm : isStay ? t.confirmStay : t.confirmBooking}
              </button>
            </div>
          </div>

        </form>
        )}

      </div>

      {successModalData && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0b0f19] border border-emerald-500/40 rounded-3xl max-w-md w-full p-6 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto text-2xl ">
              <Icon name="check" className="h-7 w-7" />
            </div>
            <div className="space-y-2">
              {/^potvr/i.test(String(successModalData.status || '')) ? (
                <>
                  <h3 className="text-xl font-black text-white">{isStay ? t.confirmedTitleStay : t.confirmedTitle}</h3>
                  <p className="text-xs text-gray-300">
                    {t.confirmedText(businessProfile.name)[0]}<span className="text-blue-400 font-bold">{businessProfile.name}</span>{t.confirmedText(businessProfile.name)[2]}
                  </p>
                </>
              ) : (
                <>
                  <h3 className="text-xl font-black text-white">{isStay ? t.requestTitleStay : t.requestTitle}</h3>
                  <p className="text-xs text-gray-300">
                    <span className="text-blue-400 font-bold">{businessProfile.name}</span>{t.requestText(businessProfile.name)[2]}
                  </p>
                </>
              )}
            </div>

            <div className="bg-[#030712] p-4 rounded-2xl border border-white/10 text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-400">{t.service}</span>
                <span className="font-bold text-white">{successModalData.service_name} ({successModalData.price} KM)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">{successModalData.check_out ? `${t.checkIn} / ${t.checkOut}:` : `${t.appointment}:`}</span>
                <span className="font-bold text-blue-400 text-right">
                  {successModalData.check_out
                    ? `${formatToBalkanDate(successModalData.reservation_date.split('T')[0])} – ${formatToBalkanDate(successModalData.check_out)}`
                    : `${formatToBalkanDate(successModalData.reservation_date.split('T')[0])} ${t.at} ${successModalData.reservation_date.split('T')[1]?.slice(0, 5)}h`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t.status}</span>
                <span className="font-bold text-amber-400">{statusText(successModalData.status, lang)}</span>
              </div>
            </div>

            <InstallButton
              hint={lang === 'en' ? 'Add POSLO ONE to your home screen and book next time with one tap.' : 'Dodajte POSLO ONE na početni ekran i sljedeći put zakažite jednim dodirom.'}
            />

            <button
              type="button"
              onClick={() => setSuccessModalData(null)}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-600/30 transition-all uppercase tracking-wider"
            >
              {t.gotIt}
            </button>
          </div>
        </div>
      )}

      {showMyTerminiModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0b0f19] border border-white/10 rounded-3xl max-w-md w-full p-6 relative shadow-2xl space-y-4">
            <button
              onClick={() => setShowMyTerminiModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white font-bold text-lg"
            >
              ✕
            </button>

            <h3 className="text-xl font-black text-white">{t.myBookingsTitle}</h3>
            <p className="text-xs text-gray-400">{t.myBookingsText}</p>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {activeReservations.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-500">{t.noBookings}</div>
              ) : (
                activeReservations.map((res) => {
                  const dateObj = new Date(res.reservation_date);
                  const rawDateStr = !isNaN(dateObj.getTime()) ? dateObj.toISOString().split('T')[0] : res.reservation_date;
                  const dateStr = formatToBalkanDate(rawDateStr);
                  const timeStr = !isNaN(dateObj.getTime()) ? dateObj.toTimeString().slice(0, 5) : '';

                  return (
                    <div key={res.id} className="bg-[#030712] p-4 rounded-2xl border border-white/10 space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-xs font-bold text-white block">{res.service_name}</span>
                          <span className="text-[10px] text-blue-400 font-bold">{res.price} KM</span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-md">
                          {statusText(res.status, lang)}
                        </span>
                      </div>

                      <div className="text-xs text-gray-300">
                        {dateStr} {timeStr ? `${t.at} ${timeStr}h` : ''}{res.check_out ? ` – ${formatToBalkanDate(res.check_out)}` : ''}
                      </div>

                      <div className="pt-2 border-t border-white/5 flex justify-end">
                        <button
                          onClick={() => setReservationToCancel(res)}
                          className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-[11px] font-bold rounded-lg transition-all"
                        >
                          {t.cancelBooking}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {reservationToCancel && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0b0f19] border border-white/10 rounded-3xl max-w-sm w-full p-6 text-center space-y-5 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-400 border border-red-500/20 flex items-center justify-center mx-auto text-xl">
              <Icon name="alert" className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">{t.cancelTitle}</h3>
              <p className="text-xs text-gray-400">
                {t.cancelText} <span className="text-white font-semibold">{reservationToCancel.service_name}</span>?
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setReservationToCancel(null)}
                className="flex-1 py-3 bg-[#030712] hover:bg-white/5 text-gray-300 text-xs font-bold rounded-xl border border-white/10 transition-all"
              >
                {t.keep}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmCancelReservation}
                className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-red-600/30 transition-all disabled:opacity-50"
              >
                {isDeleting ? t.deleting : t.yesCancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {!inquiryOnly && (
      <section className="mx-auto max-w-2xl px-4 pb-16">
        <div className="rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
          <h2 className="mb-1 text-xl font-bold text-white">{t.questionTitle}</h2>
          <p className="mb-4 text-sm text-gray-400">{t.questionText}</p>
          <InquiryForm businessSlug={BUSINESS_SLUG} t={t} />
        </div>
      </section>
      )}

      <BusinessReviews slug={BUSINESS_SLUG} lang={lang} getToken={getReviewToken} />

      <Footer onOpenPrivacy={() => {}} />
    </main>
  );
}