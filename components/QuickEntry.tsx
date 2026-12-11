'use client';

import { useState, type FormEvent } from 'react';

// Brzi unos (vlasnik ili uposlenik): termin dogovoren telefonom ili zauzetost, npr. gost koji je upao kasno.
// Odmah je potvrđen i zauzme kalendar; klijentu se ništa ne šalje.
export type QuickService = { id: string; name: string; price?: number | null; price_on_request?: boolean | null; duration?: string | null };
type Props = {
  endpoint: string;
  headers: () => Promise<Record<string, string>>;
  services: QuickService[];
  employees?: { id: string; name: string }[];
  stay: boolean;
  onDone: () => void;
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const field = 'mt-1 w-full rounded-lg border border-transparent bg-white/[0.05] px-3 py-2.5 text-base text-white outline-none focus:border-blue-500 sm:text-sm';

export default function QuickEntry({ endpoint, headers, services, employees = [], stay, onDone }: Props) {
  const today = new Date();
  const [open, setOpen] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [label, setLabel] = useState('');
  const [date, setDate] = useState(iso(today));
  const [time, setTime] = useState(`${String(Math.min(22, today.getHours() + 1)).padStart(2, '0')}:00`);
  const [minutes, setMinutes] = useState('');
  const [checkIn, setCheckIn] = useState(iso(today));
  const [checkOut, setCheckOut] = useState(iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (stay && !serviceId) return setError('Izaberite smještaj.');
    setBusy(true);
    try {
      const body = stay
        ? { service_id: serviceId, check_in: checkIn, check_out: checkOut, customer_name: name, customer_phone: phone }
        : { service_id: serviceId || undefined, label, date, time, duration_minutes: minutes ? Number(minutes) : undefined, customer_name: name, customer_phone: phone, employee_id: employeeId || undefined };
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await headers()) }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unos nije moguće sačuvati.');
      setOpen(false);
      setName(''); setPhone(''); setLabel(''); setMinutes('');
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unos nije moguće sačuvati.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-500/10 px-4 text-sm font-semibold text-blue-100 hover:bg-blue-500/20">
        + Brzi unos
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-blue-500/30 bg-gray-900/80 p-4">
      <div className="flex items-center justify-between">
        <p className="font-bold text-white">{stay ? 'Brzi unos: zauzmi smještaj' : 'Brzi unos: termin ili zauzeto'}</p>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-400">Zatvori</button>
      </div>
      <p className="text-[11px] text-slate-500">Za dogovor telefonom ili kad neko upadne kasno. Odmah je potvrđeno i zauzme kalendar. Klijentu se ništa ne šalje.</p>
      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-2.5 text-sm text-red-200">{error}</p>}

      <label className="block text-xs font-medium text-slate-300">
        {stay ? 'Smještaj (jedinica)' : 'Usluga'}
        <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={field}>
          <option value="">{stay ? 'Izaberite...' : 'Bez usluge (samo zauzeto)'}</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}{s.duration && !stay ? ` · ${s.duration}` : ''}</option>)}
        </select>
      </label>

      {stay ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-300">Dolazak<input type="date" required value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={field} /></label>
          <label className="block text-xs font-medium text-slate-300">Odlazak<input type="date" required value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} className={field} /></label>
        </div>
      ) : (
        <>
          {!serviceId && (
            <label className="block text-xs font-medium text-slate-300">Opis (neobavezno)<input value={label} maxLength={150} onChange={(e) => setLabel(e.target.value)} placeholder="npr. Zauzeto, Privatno, Iskop kod Mehe" className={field} /></label>
          )}
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs font-medium text-slate-300">Datum<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={field} /></label>
            <label className="block text-xs font-medium text-slate-300">Vrijeme<input type="time" required step={300} value={time} onChange={(e) => setTime(e.target.value)} className={field} /></label>
            <label className="block text-xs font-medium text-slate-300">Trajanje (min)<input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder={serviceId ? 'iz usluge' : '60'} className={field} /></label>
          </div>
          {employees.length > 0 && (
            <label className="block text-xs font-medium text-slate-300">Kod koga
              <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={field}>
                <option value="">Bilo ko / nije bitno</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </label>
          )}
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-slate-300">Ime (neobavezno)<input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder={stay ? 'Gost' : 'Klijent'} className={field} /></label>
        <label className="block text-xs font-medium text-slate-300">Telefon (neobavezno)<input type="tel" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} className={field} /></label>
      </div>
      <button type="submit" disabled={busy} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-60">{busy ? 'Spremanje...' : 'Sačuvaj'}</button>
    </form>
  );
}
