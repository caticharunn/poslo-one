import React, { useEffect, useState } from 'react';
import QuickEntry, { type QuickService } from '../QuickEntry';
import { cachedJson, dashFetch, useBusiness } from './business';
import { categoryOf } from '../shared/catalog';
import { panelModeOf } from '../shared/panelMode';

// Brzi unos za vlasnika (Moj dan i Rezervacije). Firme s poslovima (građevina, solari) koriste "+ Dodaj posao".
export default function OwnerQuickEntry({ onDone }: { onDone: () => void }) {
  const { business } = useBusiness();
  const mode = panelModeOf(categoryOf(business.category), business.jobs_enabled);
  const [services, setServices] = useState<QuickService[]>(() => {
    const c = cachedJson('/api/dashboard/services');
    return Array.isArray(c?.services) ? c.services : [];
  });
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>(() => {
    const c = cachedJson('/api/dashboard/employees');
    return Array.isArray(c?.employees) ? c.employees.filter((x: { active?: boolean }) => x.active !== false).map((x: { id: string; name: string }) => ({ id: x.id, name: x.name })) : [];
  });
  useEffect(() => {
    if (mode === 'poslovi') return;
    (async () => {
      try {
        const [s, e] = await Promise.all([
          dashFetch('/api/dashboard/services').then((r) => r.json()).catch(() => ({})),
          dashFetch('/api/dashboard/employees').then((r) => r.json()).catch(() => ({})),
        ]);
        if (Array.isArray(s.services)) setServices(s.services);
        if (Array.isArray(e.employees)) setEmployees(e.employees.filter((x: { active?: boolean }) => x.active !== false).map((x: { id: string; name: string }) => ({ id: x.id, name: x.name })));
      } catch { /* bez liste usluga unos i dalje radi kao "Zauzeto" */ }
    })();
  }, [mode]);
  if (mode === 'poslovi') return null;
  return (
    <QuickEntry
      post={(body) => dashFetch('/api/dashboard/reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })}
      services={services} employees={employees} stay={mode === 'smjestaj'} onDone={onDone}
    />
  );
}
