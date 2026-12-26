import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HIDE_PRICING } from '../../src/store';
import { Alert, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Icon from '../../src/Icon';
import { Input, P, T, V } from '../../src/ui';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { rememberJson } from '../../src/cache';
import { formatServicePrice } from '../../src/shared/servicePrice';
import { canEditCatalogData, setupEndsAt } from '../../src/shared/plan';
import ServicePhotos, { type ServicePhoto } from '../../src/panel/ServicePhotos';
import CoverManager from '../../src/panel/CoverManager';
import AmenityPicker from '../../src/panel/AmenityPicker';
import { normalizeDetails, type ServiceDetails } from '../../src/shared/amenities';
import { categoryOf } from '../../src/shared/catalog';
import { isStayCategory } from '../../src/shared/stay';
import StayRatesEditor from '../../src/panel/StayRatesEditor';
import { blockMinutes, parseDurationMinutes } from '../../src/shared/duration';
import { normalizeRates, type StayRates } from '../../src/shared/stayRates';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Usluge i cijene: prepisano iz app/dashboard/services/page.tsx.

const MONTHS_GEN = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'augusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
const fmtDay = (t: number) => { const d = new Date(t); return `${d.getDate()}. ${MONTHS_GEN[d.getMonth()]}`; };
type Service = { id: string; name: string; description: string | null; duration: string | null; price: number | null; price_on_request?: boolean | null; group_name?: string | null; employee_name?: string | null; details?: unknown };
type Draft = { id: string; name: string; description: string; duration: string; price: string; priceOnRequest: boolean; group: string; details: ServiceDetails; rates: StayRates; block: number | null };
const EMPTY: Draft = { id: '', name: '', description: '', duration: '', price: '', priceOnRequest: false, group: '', details: {}, rates: {}, block: null };
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const INPUT = 'mt-2 w-full rounded-[8px] bg-white/[0.05] px-3 py-2.5 text-base text-white';

function Radio({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <P onPress={onPress} cls="flex flex-row items-center gap-2 py-1">
      <V cls={`h-4 w-4 items-center justify-center rounded-full border ${on ? 'border-blue-500' : 'border-white/30'}`}>{on ? <V cls="h-2 w-2 rounded-full bg-blue-500" /> : null}</V>
      <T cls="text-sm text-white">{label}</T>
    </P>
  );
}

export default function ServicesPage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const { business } = useBusiness();
  const locked = !canEditCatalogData(business.plan, business.created_at);
  const setupUntil = business.plan === 'starter' && !locked ? setupEndsAt(business.created_at) : 0;
  const cachedSvc = cachedJson<{ services?: Service[] }>('/api/dashboard/services');
  const cachedPhotos = cachedJson<{ photos?: Record<string, ServicePhoto[]>; max?: number }>('/api/dashboard/service-photos');
  const [services, setServices] = useState<Service[]>(Array.isArray(cachedSvc?.services) ? cachedSvc!.services! : []);
  const groups = Array.from(new Set(services.map((x) => (x.group_name || '').trim()).filter(Boolean)));
  const [loading, setLoading] = useState(!cachedSvc);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [scrollOn, setScrollOn] = useState(true);
  const stay = isStayCategory(categoryOf(business.category));
  // "Uredi" niže u listi: forma je gore, pa se ekran sam pomjeri do nje (i do poruke poslije čuvanja).
  const scroller = useRef<any>(null);
  const formY = useRef(0);
  const toForm = () => setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, formY.current - topSpace - 12), animated: true }), 80);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [photos, setPhotos] = useState<Record<string, ServicePhoto[]>>(cachedPhotos?.photos || {});
  const [photoMax, setPhotoMax] = useState(cachedPhotos?.max || 50);

  const load = useCallback(async () => {
    try {
      const response = await dashFetch('/api/dashboard/services');
      const result = await response.json();
      if (response.status === 401) throw new Error('Prijavite se ponovo.');
      if (!response.ok) throw new Error(result.error || 'Usluge nije moguće učitati.');
      setServices(Array.isArray(result.services) ? result.services : []);
      const photoRes = await dashFetch('/api/dashboard/service-photos').catch(() => null);
      const photoJson = photoRes?.ok ? await photoRes.json().catch(() => null) : null;
      if (photoJson?.photos) setPhotos(photoJson.photos);
      if (photoJson?.max) setPhotoMax(photoJson.max);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Usluge nije moguće učitati.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Redoslijed: strelica pomjeri uslugu odmah, a čuva se pola sekunde poslije zadnjeg klika (jedan zahtjev).
  const orderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const move = (index: number, dir: -1 | 1) => {
    const to = index + dir;
    if (to < 0 || to >= services.length) return;
    const next = [...services];
    [next[index], next[to]] = [next[to], next[index]];
    setServices(next);
    setError(''); setMessage('');
    if (orderTimer.current) clearTimeout(orderTimer.current);
    orderTimer.current = setTimeout(async () => {
      orderTimer.current = null;
      try {
        const res = await dashFetch('/api/dashboard/services', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order: next.map((x) => x.id) }) });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Redoslijed nije sačuvan.');
        rememberJson('/api/dashboard/services', { services: next });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Redoslijed nije sačuvan.');
        void load();
      }
    }, 500);
  };
  useEffect(() => () => { if (orderTimer.current) clearTimeout(orderTimer.current); }, []);

  const save = async () => {
    if (!draft || saving) return;
    setError(''); setMessage('');
    const price = Number(draft.price.replace(',', '.'));
    if (!draft.name.trim()) return setError(stay ? 'Unesite naziv smještaja.' : 'Unesite naziv usluge.');
    if (!draft.priceOnRequest && (!draft.price.trim() || !Number.isFinite(price) || price < 0)) return setError('Unesite ispravnu cijenu.');
    setSaving(true);
    try {
      const response = await dashFetch('/api/dashboard/services', {
        method: draft.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(draft.id ? { id: draft.id } : {}), name: draft.name.trim(), description: draft.description.trim(), duration: draft.duration.trim() || null, group_name: draft.group.trim() || null, details: { ...draft.details, rates: draft.rates, block: draft.block }, ...(draft.priceOnRequest ? { price_on_request: true } : { price, price_on_request: false }) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Uslugu nije moguće sačuvati.');
      setMessage(stay ? 'Smještaj je sačuvan.' : 'Usluga je sačuvana.');
      setDraft(null);
      toForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uslugu nije moguće sačuvati.');
    } finally {
      setSaving(false);
    }
  };

  const remove = (service: Service) => Alert.alert(`Obrisati ${stay ? 'smještaj' : 'uslugu'} "${service.name}"?`, '', [{ text: 'Ne', style: 'cancel' }, { text: 'Obriši', style: 'destructive', onPress: async () => {
    setError(''); setMessage('');
    try {
      const response = await dashFetch('/api/dashboard/services', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: service.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Uslugu nije moguće obrisati.');
      setMessage(stay ? 'Smještaj je obrisan.' : 'Usluga je obrisana.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uslugu nije moguće obrisati.');
    }
  } }]);

  return (
    <ScrollView ref={scroller} scrollEnabled={scrollOn} contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      <V cls="gap-3">
        <V>
          <T display cls="text-3xl font-bold tracking-tight text-white">{stay ? 'Smještajne jedinice' : 'Usluge i cijene'}</T>
          <T cls="mt-1 text-sm text-slate-400">{stay ? 'Gosti vide smještaj ovim redom. Strelicama ga poredajte, a svakoj jedinici možete dodati slike.' : 'Klijenti vide usluge ovim redom. Strelicama ih poredajte, a svakoj usluzi možete dodati slike.'}</T>
        </V>
        {!draft && !locked ? (
          <P onPress={() => { setError(''); setMessage(''); setDraft(EMPTY); toForm(); }} cls="min-h-10 flex-row items-center gap-2 self-start rounded-[10px] bg-blue-500 px-4">
            <Icon name="plus" size={16} color="#fff" /><T cls="text-sm font-semibold text-white">{stay ? 'Dodaj smještaj' : 'Dodaj uslugu'}</T>
          </P>
        ) : null}
      </V>

      <CoverManager name={business.name} slug={business.slug} />

      {locked ? (
        <V cls="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3">
          <T cls="text-xs leading-relaxed text-amber-200">Vaš paket je Starter: usluge i cijene su zaključane. Slike možete mijenjati.{HIDE_PRICING ? ' Uređivanje usluga i cijena je dostupno na Pro paketu.' : <> <T cls="font-semibold underline" onPress={() => router.replace('/panel/paket')}>Pređite na Pro</T> da usluge i cijene mijenjate sami.</>}</T>
        </V>
      ) : null}
      {setupUntil > 0 ? (
        <V cls="rounded-lg border border-blue-500/25 bg-blue-500/10 p-3">
          <T cls="text-xs leading-relaxed text-blue-100">Starter paket: usluge i cijene možete uređivati do {fmtDay(setupUntil)}. Poslije se zaključaju, a mijenjati ih možete na Pro paketu.</T>
        </V>
      ) : null}
      <View style={{ marginBottom: -20 }} onLayout={(e) => { formY.current = e.nativeEvent.layout.y; }} />
      {error && !draft ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-3"><T cls="text-sm text-red-200">{error}</T></V> : null}
      {message ? <V cls="rounded-lg border border-emerald-800 bg-emerald-950/40 p-3"><T cls="text-sm text-emerald-200">{message}</T></V> : null}

      {draft ? (
        <V cls={`${PANEL} gap-4`}>
          <V><T cls="text-xs font-medium text-slate-300">{stay ? 'Naziv smještaja' : 'Naziv usluge'}</T><Input cls={INPUT} maxLength={150} value={draft.name} onChangeText={(v) => setDraft({ ...draft, name: v })} /></V>
          <V>
            <T cls="text-xs font-medium text-slate-300">Grupa (neobavezno)</T>
            <Input cls={INPUT} maxLength={40} placeholder={stay ? 'npr. Apartmani, Vile' : 'npr. Šišanje, Brada, Bojanje'} value={draft.group} onChangeText={(v) => setDraft({ ...draft, group: v })} />
            {groups.length ? (
              <V cls="mt-2 flex flex-row flex-wrap gap-2">
                {groups.map((g) => (
                  <P key={g} onPress={() => setDraft({ ...draft, group: draft.group === g ? '' : g })} cls={`rounded-lg border px-2.5 py-1.5 ${draft.group === g ? 'border-blue-500 bg-blue-500/15' : 'border-white/10'}`}>
                    <T cls="text-xs font-semibold text-slate-200">{g}</T>
                  </P>
                ))}
              </V>
            ) : null}
            <T cls="mt-1 text-[11px] text-slate-500">Kad ima bar dvije grupe, klijenti ih vide razvrstane, bez dugog listanja.</T>
          </V>
          <V><T cls="text-xs font-medium text-slate-300">Opis</T><Input cls={`${INPUT} min-h-[110px]`} multiline textAlignVertical="top" maxLength={1000} placeholder="Kratak opis, npr. 5 minuta hoda do Starog mosta." value={draft.description} onChangeText={(v) => setDraft({ ...draft, description: v })} /><T cls="mt-1 text-[11px] text-slate-500">Prva rečenica se ističe. Sadržaje (WiFi, parking...) birajte ispod, ne u opisu.</T></V>
          <AmenityPicker category={categoryOf(business.category)} stay={isStayCategory(categoryOf(business.category))} value={draft.details} onChange={(d) => setDraft({ ...draft, details: d })} />
          <V>
            <T cls="text-xs font-medium text-slate-300">Cijena</T>
            <V cls="mt-2 flex flex-row gap-4">
              <Radio on={!draft.priceOnRequest} label="Fiksna cijena (KM)" onPress={() => setDraft({ ...draft, priceOnRequest: false })} />
              <Radio on={draft.priceOnRequest} label="Na upit" onPress={() => setDraft({ ...draft, priceOnRequest: true })} />
            </V>
            {!draft.priceOnRequest ? <Input cls={INPUT} keyboardType="decimal-pad" accessibilityLabel="Cijena (KM)" value={draft.price} onChangeText={(v) => setDraft({ ...draft, price: v })} /> : null}
            {!draft.priceOnRequest && isStayCategory(categoryOf(business.category)) ? (
              <V cls="mt-3"><StayRatesEditor key={draft.id || 'new'} base={draft.price.trim()} value={draft.rates} onChange={(rates) => setDraft((d) => (d ? { ...d, rates } : d))} /></V>
            ) : null}
          </V>
          <V><T cls="text-xs font-medium text-slate-300">Trajanje (npr. 2h, 90 min ili Ovisno o stanju)</T><Input cls={INPUT} maxLength={40} value={draft.duration} onChangeText={(v) => setDraft({ ...draft, duration: v })} /></V>
          {!isStayCategory(categoryOf(business.category)) ? (
            <V>
              <T cls="text-xs font-medium text-slate-300">Koliko zauzme u kalendaru</T>
              <T cls="mt-0.5 text-[11px] text-slate-500">Vidite samo vi. Kupci vide samo trajanje iznad.{!draft.block ? ` Sada: ${(() => { const n = parseDurationMinutes(draft.duration); const m = n && n <= 720 ? Math.max(30, n) : 120; return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m / 60}h`; })()} (iz trajanja).` : ''}</T>
              <V cls="mt-2 flex-row flex-wrap gap-2">
                {[60, 90, 120, 180, 210, 240, 300, 480].map((m) => (
                  <P key={m} onPress={() => setDraft({ ...draft, block: draft.block === m ? null : m })} cls={`rounded-lg border px-3 py-2 ${draft.block === m ? 'border-blue-500 bg-blue-500/15' : 'border-white/10'}`}>
                    <T cls={`text-xs font-semibold ${draft.block === m ? 'text-blue-300' : 'text-slate-300'}`}>{m % 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m / 60}h`}</T>
                  </P>
                ))}
              </V>
            </V>
          ) : null}
          {error ? <T cls="text-sm text-red-300">{error}</T> : null}
          <V cls="flex flex-row gap-2">
            <P disabled={saving} onPress={save} cls={`rounded-[10px] bg-blue-500 px-4 py-2.5 ${saving ? 'opacity-50' : ''}`}><T cls="text-sm font-semibold text-white">{saving ? 'Čuvanje…' : 'Sačuvaj'}</T></P>
            <P onPress={() => setDraft(null)} cls="rounded-[10px] border border-white/10 px-4 py-2.5"><T cls="text-sm font-medium text-slate-200">Odustani</T></P>
          </V>
        </V>
      ) : null}

      <V cls={PANEL}>
        {loading ? <V cls="h-24 rounded-xl bg-white/5" /> : services.length === 0 ? (
          <T cls="text-sm text-slate-400">{stay ? 'Još nema smještaja. Dodajte prvi da bi ga gosti vidjeli.' : 'Još nema usluga. Dodajte prvu uslugu da bi se prikazala klijentima.'}</T>
        ) : services.map((service, i) => {
          const price = formatServicePrice(service);
          return (
            <V key={service.id} cls={`gap-3 ${i > 0 ? 'border-t border-white/5 pt-4' : ''} ${i < services.length - 1 ? 'pb-4' : ''}`}>
              <V cls="min-w-0">
                <T cls="font-semibold text-white">{service.name}</T>
                {service.group_name ? <T cls="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{service.group_name}</T> : null}
                {service.employee_name ? <T cls="mt-0.5 text-[11px] font-semibold text-violet-300">Usluga uposlenika: {service.employee_name} (vidi se samo uz tu osobu)</T> : null}
                {service.description ? <T cls="mt-1 text-xs text-slate-400">{service.description}</T> : null}
                <T cls="mt-1 text-xs text-blue-300">{price}{price && service.duration ? ' · ' : ''}{service.duration || ''}</T>
                <ServicePhotos onDragging={(on) => setScrollOn(!on)} serviceId={service.id} photos={photos[service.id] || []} max={photoMax} onChange={(list) => setPhotos((prev) => ({ ...prev, [service.id]: list }))} />
              </V>
              <V cls="flex flex-row items-center gap-2">
                {services.length > 1 ? (
                  <>
                    <P disabled={i === 0} onPress={() => move(i, -1)} accessibilityLabel={`Pomjeri gore: ${service.name}`} cls={`h-10 w-10 items-center justify-center rounded-lg border border-white/10 ${i === 0 ? 'opacity-30' : ''}`}>
                      <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chevron" size={18} color="#cbd5e1" /></View>
                    </P>
                    <P disabled={i === services.length - 1} onPress={() => move(i, 1)} accessibilityLabel={`Pomjeri dolje: ${service.name}`} cls={`h-10 w-10 items-center justify-center rounded-lg border border-white/10 ${i === services.length - 1 ? 'opacity-30' : ''}`}>
                      <Icon name="chevron" size={18} color="#cbd5e1" />
                    </P>
                  </>
                ) : null}
              {!locked ? (
                <V cls="flex flex-row gap-2">
                  <P onPress={() => { setError(''); setMessage(''); setDraft({ id: service.id, name: service.name, description: service.description || '', duration: service.duration || '', price: service.price != null ? String(service.price) : '', priceOnRequest: !!service.price_on_request, group: service.group_name || '', details: normalizeDetails(service.details), rates: normalizeRates((service.details as { rates?: unknown } | null)?.rates), block: blockMinutes(service.details) }); toForm(); }} cls="min-h-10 justify-center rounded-lg border border-white/10 px-3">
                    <T cls="text-xs font-semibold text-slate-200">Uredi</T>
                  </P>
                  <P onPress={() => remove(service)} cls="min-h-10 justify-center rounded-lg border border-red-500/30 px-3"><T cls="text-xs font-semibold text-red-300">Obriši</T></P>
                </V>
              ) : null}
              </V>
            </V>
          );
        })}
      </V>
    </ScrollView>
  );
}
