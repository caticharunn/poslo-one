import React, { useState } from 'react';
import { Input, P, T, V } from './ui';
import { DateField, Select, TimeSelect } from './panel/pickers';

// Brzi unos (vlasnik ili uposlenik): prepisano iz components/QuickEntry.tsx (web).
// Termin dogovoren telefonom ili zauzetost; odmah je potvrđen i zauzme kalendar, klijentu se ništa ne šalje.
export type QuickService = { id: string; name: string; duration?: string | null };
type Props = {
  post: (body: Record<string, unknown>) => Promise<Response>;
  services: QuickService[];
  employees?: { id: string; name: string }[];
  stay: boolean;
  onDone: () => void;
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayAfter = (k: string) => { const [y, m, d] = k.split('-').map(Number); return iso(new Date(y, m - 1, d + 1)); };
const INP = 'mt-1 rounded-lg bg-white/[0.05] px-3 py-2.5 text-base text-white';
const LBL = 'text-xs font-medium text-slate-300';

export default function QuickEntry({ post, services, employees = [], stay, onDone }: Props) {
  const now = new Date();
  const [open, setOpen] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [label, setLabel] = useState('');
  const [date, setDate] = useState(iso(now));
  const [time, setTime] = useState(`${String(Math.min(22, now.getHours() + 1)).padStart(2, '0')}:00`);
  const [minutes, setMinutes] = useState('');
  const [checkIn, setCheckIn] = useState(iso(now));
  const [checkOut, setCheckOut] = useState(iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (stay && !serviceId) return setError('Izaberite smještaj.');
    setBusy(true);
    try {
      const body = stay
        ? { service_id: serviceId, check_in: checkIn, check_out: checkOut, customer_name: name, customer_phone: phone }
        : { service_id: serviceId || undefined, label, date, time, duration_minutes: minutes ? Number(minutes) : undefined, customer_name: name, customer_phone: phone, employee_id: employeeId || undefined };
      const response = await post(body);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unos nije moguće sačuvati.');
      setOpen(false); setName(''); setPhone(''); setLabel(''); setMinutes('');
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unos nije moguće sačuvati.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <P onPress={() => setOpen(true)} cls="min-h-10 flex-row items-center justify-center self-start rounded-xl border border-blue-500/40 bg-blue-500/10 px-4">
        <T cls="text-sm font-semibold text-blue-100">+ Brzi unos</T>
      </P>
    );
  }
  const serviceOptions = [{ value: '', label: stay ? 'Izaberite...' : 'Bez usluge (samo zauzeto)' }, ...services.map((s) => ({ value: s.id, label: s.duration && !stay ? `${s.name} · ${s.duration}` : s.name }))];
  return (
    <V cls="gap-3 rounded-2xl border border-blue-500/30 bg-gray-900 p-4">
      <V cls="flex-row items-center justify-between">
        <T cls="font-bold text-white">{stay ? 'Brzi unos: zauzmi smještaj' : 'Brzi unos: termin ili zauzeto'}</T>
        <P onPress={() => setOpen(false)}><T cls="text-xs text-slate-400">Zatvori</T></P>
      </V>
      <T cls="text-[11px] text-slate-500">Za dogovor telefonom ili kad neko dođe bez najave. Odmah je potvrđeno i zauzme kalendar. Klijentu se ništa ne šalje.</T>
      {error ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-2.5"><T cls="text-sm text-red-200">{error}</T></V> : null}

      <V><T cls={LBL}>{stay ? 'Smještaj (jedinica)' : 'Usluga'}</T><Select value={serviceId} options={serviceOptions} onChange={setServiceId} label={stay ? 'Smještaj' : 'Usluga'} cls="mt-1 rounded-lg bg-white/[0.05] px-3 py-2.5" /></V>

      {stay ? (
        <V cls="flex-row gap-3">
          <V cls="flex-1"><T cls={LBL}>Dolazak</T><DateField value={checkIn} onChange={(v) => { setCheckIn(v); if (checkOut <= v) setCheckOut(dayAfter(v)); }} cls="mt-1 rounded-lg bg-white/[0.05] px-3" /></V>
          <V cls="flex-1"><T cls={LBL}>Odlazak</T><DateField value={checkOut} min={dayAfter(checkIn)} onChange={setCheckOut} cls="mt-1 rounded-lg bg-white/[0.05] px-3" /></V>
        </V>
      ) : (
        <>
          {!serviceId ? <V><T cls={LBL}>Opis (neobavezno)</T><Input cls={INP} maxLength={150} value={label} onChangeText={setLabel} placeholder="npr. Zauzeto, Privatno" /></V> : null}
          <V cls="flex-row gap-3">
            <V cls="flex-1"><T cls={LBL}>Datum</T><DateField value={date} onChange={setDate} cls="mt-1 rounded-lg bg-white/[0.05] px-3" /></V>
            <V cls="flex-1"><T cls={`${LBL} mb-1`}>Vrijeme</T><TimeSelect label="Vrijeme" value={time} onChange={setTime} /></V>
          </V>
          <V><T cls={LBL}>Trajanje u minutama (neobavezno)</T><Input cls={INP} keyboardType="number-pad" value={minutes} onChangeText={(v) => setMinutes(v.replace(/\D/g, '').slice(0, 3))} placeholder={serviceId ? 'iz usluge' : '60'} /></V>
          {employees.length ? (
            <V><T cls={LBL}>Kod koga</T><Select value={employeeId} options={[{ value: '', label: 'Bilo ko / nije bitno' }, ...employees.map((e) => ({ value: e.id, label: e.name }))]} onChange={setEmployeeId} label="Kod koga" cls="mt-1 rounded-lg bg-white/[0.05] px-3 py-2.5" /></V>
          ) : null}
        </>
      )}

      <V cls="flex-row gap-3">
        <V cls="flex-1"><T cls={LBL}>Ime (neobavezno)</T><Input cls={INP} maxLength={100} value={name} onChangeText={setName} placeholder={stay ? 'Gost' : 'Klijent'} /></V>
        <V cls="flex-1"><T cls={LBL}>Telefon (neobavezno)</T><Input cls={INP} keyboardType="phone-pad" maxLength={30} value={phone} onChangeText={setPhone} /></V>
      </V>
      <P onPress={submit} disabled={busy} cls={`items-center rounded-xl bg-blue-600 py-3 ${busy ? 'opacity-60' : ''}`}><T cls="text-sm font-bold text-white">{busy ? 'Spremanje...' : 'Sačuvaj'}</T></P>
    </V>
  );
}
