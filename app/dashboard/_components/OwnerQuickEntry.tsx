'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import QuickEntry, { type QuickService } from '../../../components/QuickEntry';
import { useBusiness } from '../_lib/business-context';
import { categoryOf } from '../../../utils/catalog';
import { panelModeOf } from '../../../utils/panelMode';

// Brzi unos za vlasnika (Moj dan i Rezervacije). Kod firmi s poslovima (građevina, solari) koristi se "+ Dodaj posao".
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

async function headers(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  return session ? { Authorization: `Bearer ${session.access_token}` } : {};
}

export default function OwnerQuickEntry() {
  const { business } = useBusiness();
  const mode = panelModeOf(categoryOf(business.category), business.jobs_enabled);
  const [services, setServices] = useState<QuickService[]>([]);
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (mode === 'poslovi') return;
    (async () => {
      try {
        const h = await headers();
        const [s, e] = await Promise.all([
          fetch('/api/dashboard/services', { headers: h, cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
          fetch('/api/dashboard/employees', { headers: h, cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
        ]);
        if (Array.isArray(s.services)) setServices(s.services);
        if (Array.isArray(e.employees)) setEmployees(e.employees.filter((x: { active?: boolean }) => x.active !== false).map((x: { id: string; name: string }) => ({ id: x.id, name: x.name })));
      } catch { /* bez liste usluga unos i dalje radi kao "Zauzeto" */ }
    })();
  }, [mode]);
  if (mode === 'poslovi') return null;
  return <QuickEntry endpoint="/api/dashboard/reservations" headers={headers} services={services} employees={employees} stay={mode === 'smjestaj'} onDone={() => window.location.reload()} />;
}
