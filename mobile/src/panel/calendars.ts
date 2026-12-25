import { useCallback, useEffect, useMemo, useState } from 'react';
import { cachedJson, dashFetch } from './business';
import { OWNER, type Crew, type FirmHours, type Person, type PersonCalendar } from '../shared/people';

// Kalendari svih osoba u firmi (vlasnik + uposlenici). perPerson je false kad firma nema uposlenika:
// tada panel radi kao i do sada, s jednim kalendarom.
export type Member = Person & { title: string | null; active: boolean; takes: boolean };
type Json = {
  per_person?: boolean; firm?: FirmHours; owner?: { calendar: PersonCalendar | null; takes: boolean };
  employees?: { id: string; name: string; title: string | null; active: boolean; calendar: PersonCalendar | null; services: Person['services'] }[];
};
const PATH = '/api/dashboard/calendars';

export function useCalendars() {
  const [data, setData] = useState<Json | null>(() => cachedJson<Json>(PATH) || null);
  const load = useCallback(async () => {
    try {
      const r = await dashFetch(PATH);
      if (r.ok) setData(await r.json());
    } catch { /* bez interneta ostaje zadnje poznato */ }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const members = useMemo<Member[]>(() => (data?.per_person ? [
    { id: OWNER, name: 'Ja', title: 'Vlasnik', active: true, takes: !!data.owner?.takes, calendar: data.owner?.calendar || null, services: null },
    ...(data.employees || []).map((e) => ({ ...e, takes: e.active })),
  ] : []), [data]);
  const crew = useMemo<Crew | null>(() => (data?.per_person ? { firm: data.firm || {}, people: members.filter((m) => m.takes) } : null), [data, members]);
  // Vraća tekst greške ili '' kad je sačuvano.
  const save = useCallback(async (person: string, change: unknown): Promise<string> => {
    try {
      const r = await dashFetch(PATH, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(change as object), person }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return j.error || 'Izmjenu nije moguće sačuvati.';
      await load();
      return '';
    } catch {
      return 'Nije sačuvano. Provjerite internet i pokušajte ponovo.';
    }
  }, [load]);
  return { perPerson: !!data?.per_person, firm: data?.firm || null, members, crew, save, reload: load };
}
