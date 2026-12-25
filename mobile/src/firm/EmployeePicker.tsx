import React from 'react';
import { Image, ScrollView } from 'react-native';
import { P, T, V } from '../ui';
import Icon from '../Icon';
import { employeeColor, employeeInitials, offerFor, type PublicEmployee } from '../shared/employees';

// "Kod koga?": krugovi s inicijalima, prvi je "Bilo ko". Prikazuje se samo kad firma ima uposlenike.
// Prikazuju se samo osobe koje rade izabranu uslugu, s njihovom cijenom ako se razlikuje od osnovne.
export default function EmployeePicker({ employees: all, value, onChange, t, serviceId, basePrice, owner, boss, crew, away = {} }: { employees: PublicEmployee[]; value: string; onChange: (id: string) => void; t: any; serviceId: string; basePrice: string; owner?: string; boss?: { name: string; photo: string | null } | null; crew?: boolean; away?: Record<string, string> }) {
  const employees = serviceId ? all.filter((e) => offerFor(e, serviceId, owner).ok) : all;
  if (!employees.length && !boss) return null;
  const face = (id: string, name: string, photo?: string | null) => photo
    ? <Image source={{ uri: photo }} style={{ width: 48, height: 48, borderRadius: 24 }} accessibilityIgnoresInvertColors />
    : <V cls="h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: employeeColor(id || 'vlasnik') }}><T cls="text-sm font-bold text-[#fffffe]">{(name.trim()[0] || '?').toLocaleUpperCase('bs')}</T></V>;
  const priceOf = (e: PublicEmployee) => {
    const o = serviceId ? offerFor(e, serviceId, owner) : null;
    return o?.price != null && basePrice !== 'Na upit' ? `${o.price.toLocaleString('bs-BA')} KM` : basePrice && basePrice !== 'Na upit' ? basePrice : '';
  };
  const item = (id: string, label: string, sub: string | null, circle: React.ReactNode, price?: string) => {
    const on = value === id;
    return (
      <P key={id || 'any'} onPress={() => onChange(id)} cls="w-[76px] items-center" accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label}>
        <V cls={`h-14 w-14 items-center justify-center rounded-full border-2 ${on ? 'border-blue-500' : 'border-transparent'}`}>{circle}</V>
        <T cls={`mt-1.5 text-center text-xs font-bold ${on ? 'text-white' : 'text-gray-300'}`} numberOfLines={1}>{label}</T>
        {sub ? <T cls="text-center text-[10px] text-gray-500" numberOfLines={1}>{sub}</T> : null}
        {price ? <T cls="text-center text-[10px] font-bold text-blue-400" numberOfLines={1}>{price}</T> : null}
      </P>
    );
  };
  return (
    <V cls="space-y-3 rounded-3xl border border-white/10 bg-[#0b0f19] p-5">
      <T cls="text-sm font-bold text-white">{t.whoTitle}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {crew && !owner ? item('', t.anyone, ' ', <V cls="h-12 w-12 items-center justify-center rounded-full bg-white/10"><Icon name="users" size={20} color="#d1d5db" /></V>) : null}
        {boss && !owner ? item(crew ? 'owner' : '', boss.name.split(' ')[0] || t.owner, away.owner || (boss.name ? t.owner : null), face('', boss.name || 'V', boss.photo)) : null}
        {owner || boss || crew ? null : item('', t.anyone, null, (
          <V cls="h-12 w-12 items-center justify-center rounded-full bg-white/10"><Icon name="users" size={20} color="#d1d5db" /></V>
        ))}
        {employees.map((e) => item(e.id, e.name.split(' ')[0], away[e.id] || e.title, boss ? face(e.id, e.name, e.photo) : (
          <V cls="h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: employeeColor(e.id) }}>
            <T cls="text-sm font-bold text-[#fffffe]">{employeeInitials(e.name)}</T>
          </V>
        ), priceOf(e)))}
      </ScrollView>
    </V>
  );
}
