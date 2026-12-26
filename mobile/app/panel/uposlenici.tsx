import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { count } from '../../src/plural';
import Icon from '../../src/Icon';
import { Input, P, T, V } from '../../src/ui';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { employeeColor, employeeInitials } from '../../src/shared/employees';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Uposlenici: prepisano iz app/dashboard/uposlenici/page.tsx.
type Offer = { service_id: string; price: number | null; duration: string | null };
type Employee = { id: string; name: string; title: string | null; active: boolean; sort: number; services?: Offer[]; email?: string | null; has_login?: boolean; can_edit_services?: boolean };
type Service = { id: string; name: string; price: number | null; duration: string | null; price_on_request?: boolean | null; employee_id?: string | null };
type OfferRow = { on: boolean; price: string; duration: string };
const allRows = (list: { id: string }[], r: Record<string, { on: boolean; price: string; duration: string }>) => list.every((x) => r[x.id]?.on && !r[x.id].price.trim() && !r[x.id].duration.trim());

type Draft = { id: string; name: string; title: string };
const EMPTY: Draft = { id: '', name: '', title: '' };
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const INPUT = 'mt-2 w-full rounded-[8px] bg-white/[0.05] px-3 py-2.5 text-base text-white';

export default function EmployeesPage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const { business } = useBusiness();
  const cachedEmp = cachedJson<{ employees?: Employee[]; max?: number }>('/api/dashboard/employees');
  const [list, setList] = useState<Employee[]>(Array.isArray(cachedEmp?.employees) ? cachedEmp!.employees! : []);
  const [max, setMax] = useState(cachedEmp?.max || 20);
  const [loading, setLoading] = useState(!cachedEmp);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Forma i poruke su na vrhu, a "Uredi" i niže u listi: ekran se sam pomjeri do njih.
  const scroller = useRef<any>(null);
  const formY = useRef(0);
  const toForm = () => setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, formY.current - topSpace - 12), animated: true }), 80);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [services, setServices] = useState<Service[]>(() => {
    const c = cachedJson<{ services?: Service[] }>('/api/dashboard/services');
    return Array.isArray(c?.services) ? c!.services!.filter((s) => !s.employee_id) : [];
  });
  const [offerId, setOfferId] = useState('');
  const [rows, setRows] = useState<Record<string, OfferRow>>({});
  const [inviteFor, setInviteFor] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await dashFetch('/api/dashboard/employees');
      const result = await response.json();
      if (response.status === 401) throw new Error('Prijavite se ponovo.');
      if (!response.ok) throw new Error(result.error || 'Uposlenike nije moguće učitati.');
      setList(Array.isArray(result.employees) ? result.employees : []);
      if (result.max) setMax(result.max);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uposlenike nije moguće učitati.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    (async () => {
      try {
        const response = await dashFetch('/api/dashboard/services');
        const result = await response.json();
        if (response.ok && Array.isArray(result.services)) setServices(result.services.filter((s: Service) => !s.employee_id));
      } catch { /* usluge trebaju samo za uređivanje ponude */ }
    })();
  }, []);

  const openOffers = (e: Employee) => {
    const list = e.services || [];
    const next: Record<string, OfferRow> = {};
    for (const svc of services) {
      const o = list.find((x) => x.service_id === svc.id);
      next[svc.id] = { on: list.length === 0 || !!o, price: o?.price != null ? String(o.price) : '', duration: o?.duration || '' };
    }
    setRows(next); setError(''); setMessage(''); setOfferId(e.id);
  };
  const access = async (method: 'POST' | 'DELETE', body: Record<string, unknown>) => {
    setError(''); setMessage(''); setSaving(true);
    try {
      const response = await dashFetch('/api/dashboard/employees/invite', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Izmjenu nije moguće sačuvati.');
      setMessage(method === 'DELETE' ? 'Pristup je ukinut.' : result.invited ? 'Pozivnica je poslana na e-mail. Uposlenik postavi lozinku i odmah vidi svoj raspored.' : 'Nalog je povezan. Uposlenik se prijavi kao i inače i vidi svoj raspored.');
      setInviteFor('');
      toForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Izmjenu nije moguće sačuvati.');
    } finally {
      setSaving(false);
    }
  };

  const saveOffers = async () => {
    const items = services.filter((svc) => rows[svc.id]?.on).map((svc) => ({ service_id: svc.id, price: rows[svc.id].price.trim() || null, duration: rows[svc.id].duration.trim() || null }));
    const ok = await call('PUT', allRows(services, rows) ? { employee_id: offerId, all: true } : { employee_id: offerId, items }, 'Usluge i cijene su sačuvane.');
    if (ok) { setOfferId(''); toForm(); }
  };

  const call = async (method: string, body: Record<string, unknown>, done: string) => {
    setError(''); setMessage(''); setSaving(true);
    try {
      const response = await dashFetch('/api/dashboard/employees', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Izmjenu nije moguće sačuvati.');
      setMessage(done);
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Izmjenu nije moguće sačuvati.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!draft || saving) return;
    if (!draft.name.trim()) return setError('Unesite ime uposlenika.');
    const ok = await call(draft.id ? 'PATCH' : 'POST', { ...(draft.id ? { id: draft.id } : {}), name: draft.name, title: draft.title }, 'Uposlenik je sačuvan.');
    if (ok) { setDraft(null); toForm(); }
  };
  const remove = (e: Employee) => Alert.alert(`Obrisati uposlenika ${e.name}?`, 'Njegovi stari termini ostaju, samo bez imena uposlenika.', [
    { text: 'Ne', style: 'cancel' },
    { text: 'Obriši', style: 'destructive', onPress: () => { void call('DELETE', { id: e.id }, 'Uposlenik je obrisan.'); } },
  ]);
  const move = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    setList(next);
    for (let i = 0; i < next.length; i++) {
      if (next[i].sort !== i && !(await call('PATCH', { id: next[i].id, sort: i }, 'Redoslijed je sačuvan.'))) break;
    }
  };

  return (
    <ScrollView ref={scroller} contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      <V cls="gap-3">
        <V>
          <T display cls="text-3xl font-bold tracking-tight text-white">Uposlenici</T>
          <T cls="mt-1 text-sm text-slate-400">Dodajte osobe koje rade u firmi. Kod rezervacije klijent bira "Kod koga?" ili "Bilo ko", a vi u terminu vidite kod koga je.</T>
        </V>
        {!draft && list.length < max ? (
          <P onPress={() => { setError(''); setMessage(''); setDraft(EMPTY); setOfferId(''); setInviteFor(''); toForm(); }} cls="min-h-10 flex-row items-center gap-2 self-start rounded-[10px] bg-blue-500 px-4">
            <Icon name="plus" size={16} color="#fff" /><T cls="text-sm font-semibold text-white">Dodaj uposlenika</T>
          </P>
        ) : null}
      </V>

      <V cls="rounded-lg border border-blue-500/25 bg-blue-500/10 p-3">
        <T cls="text-xs leading-relaxed text-blue-100">Uposlenik s pristupom se prijavljuje u aplikaciju (Profil, pa Moj raspored) i vidi samo svoje termine, promet i usluge. Svaka osoba ima svoj kalendar: kad ste vi zauzeti, klijent i dalje može zakazati kod uposlenika. Radno vrijeme i odmor svake osobe su u Terminima, a uposlenik svoje sam podešava u „Moj raspored”.</T>
      </V>
      <View style={{ marginBottom: -20 }} onLayout={(e) => { formY.current = e.nativeEvent.layout.y; }} />
      {error && !draft && !offerId && !inviteFor ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-3"><T cls="text-sm text-red-200">{error}</T></V> : null}
      {message ? <V cls="rounded-lg border border-emerald-800 bg-emerald-950/40 p-3"><T cls="text-sm text-emerald-200">{message}</T></V> : null}

      {draft ? (
        <V cls={`${PANEL} gap-4`}>
          <V><T cls="text-xs font-medium text-slate-300">Ime i prezime</T><Input cls={INPUT} maxLength={60} placeholder="npr. Amar Hodžić" value={draft.name} onChangeText={(v) => setDraft({ ...draft, name: v })} /></V>
          <V><T cls="text-xs font-medium text-slate-300">Zvanje (neobavezno)</T><Input cls={INPUT} maxLength={60} placeholder="npr. Frizer, Fizioterapeut" value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} /></V>
          {error ? <T cls="text-sm text-red-300">{error}</T> : null}
          <V cls="flex flex-row gap-2">
            <P onPress={save} disabled={saving} cls={`min-h-10 justify-center rounded-[10px] bg-blue-500 px-4 ${saving ? 'opacity-60' : ''}`}><T cls="text-sm font-semibold text-white">{saving ? 'Spremanje...' : 'Sačuvaj'}</T></P>
            <P onPress={() => setDraft(null)} cls="min-h-10 justify-center rounded-[10px] border border-white/10 px-4"><T cls="text-sm font-semibold text-slate-200">Odustani</T></P>
          </V>
        </V>
      ) : null}

      <V cls={PANEL}>
        {loading ? <V cls="h-24 rounded-xl bg-white/5" /> : list.length === 0 ? (
          <T cls="text-sm text-slate-400">Još nema uposlenika. Ako radite sami, ne morate ništa dodavati: rezervacije rade kao i do sada.</T>
        ) : list.map((e, i) => (
          <V key={e.id} cls={`gap-3 ${i > 0 ? 'border-t border-white/5 pt-4' : ''} ${i < list.length - 1 ? 'pb-4' : ''}`}>
            <V cls="flex flex-row items-center gap-3">
              <V cls="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: employeeColor(e.id), opacity: e.active ? 1 : 0.4 }}>
                <T cls="text-sm font-bold text-[#fffffe]">{employeeInitials(e.name)}</T>
              </V>
              <V cls="min-w-0 flex-1">
                <T cls="font-semibold text-white">{e.name}{!e.active ? <T cls="text-xs font-medium text-amber-300">  skriven</T> : null}</T>
                {e.title ? <T cls="text-xs text-slate-400">{e.title}</T> : null}
              </V>
            </V>
            <V cls="flex flex-row flex-wrap gap-2">
              <P onPress={() => move(i, -1)} disabled={i === 0 || saving} cls={`min-h-9 justify-center rounded-lg border border-white/10 px-3 ${i === 0 ? 'opacity-30' : ''}`} accessibilityLabel="Pomjeri gore"><T cls="text-xs text-slate-300">Gore</T></P>
              <P onPress={() => move(i, 1)} disabled={i === list.length - 1 || saving} cls={`min-h-9 justify-center rounded-lg border border-white/10 px-3 ${i === list.length - 1 ? 'opacity-30' : ''}`} accessibilityLabel="Pomjeri dolje"><T cls="text-xs text-slate-300">Dolje</T></P>
              <P onPress={() => { setError(''); setMessage(''); setDraft({ id: e.id, name: e.name, title: e.title || '' }); toForm(); }} cls="min-h-9 justify-center rounded-lg border border-white/10 px-3"><T cls="text-xs font-semibold text-slate-200">Uredi</T></P>
              <P onPress={() => call('PATCH', { id: e.id, active: !e.active }, e.active ? 'Uposlenik je skriven.' : 'Uposlenik je ponovo vidljiv.')} disabled={saving} cls="min-h-9 justify-center rounded-lg border border-white/10 px-3"><T cls="text-xs font-semibold text-slate-200">{e.active ? 'Sakrij' : 'Prikaži'}</T></P>
              <P onPress={() => remove(e)} disabled={saving} cls="min-h-9 justify-center rounded-lg border border-red-500/30 px-3"><T cls="text-xs font-semibold text-red-300">Obriši</T></P>
              <P onPress={() => (offerId === e.id ? setOfferId('') : openOffers(e))} cls="min-h-9 justify-center rounded-lg border border-blue-500/40 px-3"><T cls="text-xs font-semibold text-blue-200">Usluge i cijene</T></P>
            </V>
            {e.has_login ? (
              <V cls="flex-row flex-wrap items-center gap-2">
                <V cls="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1"><T cls="text-[11px] font-semibold text-emerald-200">Ima pristup: {e.email}</T></V>
                <P onPress={() => Alert.alert(`Ukinuti pristup za ${e.name}?`, 'Više neće vidjeti svoj raspored.', [{ text: 'Ne', style: 'cancel' }, { text: 'Ukini', style: 'destructive', onPress: () => { void access('DELETE', { id: e.id }); } }])}><T cls="text-[11px] font-semibold text-red-300">Ukini pristup</T></P>
              </V>
            ) : inviteFor === e.id ? (
              <V cls="gap-2">
                <Input cls="rounded-md bg-white/[0.05] px-3 py-2 text-sm text-white" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="e-mail uposlenika" value={inviteEmail} onChangeText={setInviteEmail} accessibilityLabel={`E-mail za ${e.name}`} />
                {error ? <T cls="text-xs text-red-300">{error}</T> : null}
                <V cls="flex-row gap-2">
                  <P onPress={() => access('POST', { id: e.id, email: inviteEmail })} disabled={saving} cls={`min-h-9 justify-center rounded-lg bg-blue-500 px-3 ${saving ? 'opacity-60' : ''}`}><T cls="text-xs font-semibold text-white">Pošalji pozivnicu</T></P>
                  <P onPress={() => setInviteFor('')} cls="min-h-9 justify-center rounded-lg border border-white/10 px-3"><T cls="text-xs font-semibold text-slate-200">Odustani</T></P>
                </V>
              </V>
            ) : (
              <P onPress={() => { setInviteFor(e.id); setInviteEmail(e.email || ''); }} cls="self-start rounded-full border border-blue-500/40 px-2.5 py-1"><T cls="text-[11px] font-semibold text-blue-200">Daj pristup (pozivnica na e-mail)</T></P>
            )}
            <P onPress={() => call('PATCH', { id: e.id, can_edit_services: !e.can_edit_services }, !e.can_edit_services ? `${e.name} sada može uređivati svoje usluge i cijene. Dobit ćete obavijest o svakoj izmjeni.` : `${e.name} više ne može uređivati usluge.`)} disabled={saving} cls="flex-row items-center gap-2" accessibilityRole="checkbox" accessibilityState={{ checked: !!e.can_edit_services }}>
              <V cls={`h-5 w-5 items-center justify-center rounded border ${e.can_edit_services ? 'border-blue-500 bg-blue-500' : 'border-white/30'}`}>{e.can_edit_services ? <T cls="text-[11px] font-bold text-white">✓</T> : null}</V>
              <T cls="flex-1 text-[12px] text-slate-300">Smije uređivati svoje usluge i cijene (i dodavati nove)</T>
            </P>
            <T cls="text-[11px] text-slate-500">{(e.services || []).length ? `Radi ${(e.services || []).length} od ${count(services.length || (e.services || []).length, 'usluge', 'usluge', 'usluga')}` : 'Radi sve usluge po osnovnoj cijeni'}</T>
            {offerId === e.id ? (
              <V cls="gap-3 rounded-lg border border-white/[0.06] bg-white/[0.03] p-3">
                  <V cls="gap-2">
                    <T cls="text-[11px] text-slate-500">Označite šta ova osoba radi i upišite njenu cijenu i trajanje. Prazno polje znači osnovna cijena i trajanje.</T>
                    {services.map((svc) => {
                      const row = rows[svc.id] || { on: false, price: '', duration: '' };
                      const set = (patch: Partial<OfferRow>) => setRows((r) => ({ ...r, [svc.id]: { ...row, ...patch } }));
                      return (
                        <V key={svc.id} cls="gap-1.5 border-t border-white/5 pt-2">
                          <P onPress={() => set({ on: !row.on })} cls="flex-row items-center gap-2" accessibilityRole="checkbox" accessibilityState={{ checked: row.on }}>
                            <V cls={`h-5 w-5 items-center justify-center rounded border ${row.on ? 'border-blue-500 bg-blue-500' : 'border-white/30'}`}>{row.on ? <T cls="text-[11px] font-bold text-white">✓</T> : null}</V>
                            <T cls="flex-1 text-sm text-slate-200" numberOfLines={1}>{svc.name}</T>
                          </P>
                          {row.on ? (
                            <V cls="flex flex-row gap-2 pl-7">
                              {!svc.price_on_request ? <Input cls="flex-1 rounded-md bg-white/[0.05] px-2 py-1.5 text-sm text-white" keyboardType="decimal-pad" placeholder={`${svc.price ?? ''} KM`} value={row.price} onChangeText={(v) => set({ price: v })} accessibilityLabel={`Cijena za ${svc.name}`} /> : null}
                              <Input cls="flex-1 rounded-md bg-white/[0.05] px-2 py-1.5 text-sm text-white" placeholder={svc.duration || '30 min'} value={row.duration} onChangeText={(v) => set({ duration: v })} accessibilityLabel={`Trajanje za ${svc.name}`} />
                            </V>
                          ) : null}
                        </V>
                      );
                    })}
                  </V>
                {error ? <T cls="text-sm text-red-300">{error}</T> : null}
                <V cls="flex flex-row gap-2">
                  <P onPress={saveOffers} disabled={saving} cls={`min-h-9 justify-center rounded-lg bg-blue-500 px-4 ${saving ? 'opacity-60' : ''}`}><T cls="text-xs font-semibold text-white">{saving ? 'Spremanje...' : 'Sačuvaj'}</T></P>
                  <P onPress={() => setOfferId('')} cls="min-h-9 justify-center rounded-lg border border-white/10 px-4"><T cls="text-xs font-semibold text-slate-200">Odustani</T></P>
                </V>
              </V>
            ) : null}
          </V>
        ))}
      </V>
      {business.slug ? <T cls="text-xs text-slate-500">Klijenti biraju uposlenika kad zakazuju u aplikaciji.</T> : null}
    </ScrollView>
  );
}
