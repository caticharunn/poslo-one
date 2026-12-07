import React from 'react';
import { Linking } from 'react-native';
import { P, T, V } from '../ui';
import { SITE } from '../theme';

// Ekran panela koji se još prenosi u aplikaciju: do tada otvara isti ekran na webu.
export default function Soon({ web }: { web: string }) {
  return (
    <V cls="flex-1 items-center justify-center gap-4 p-6">
      <T cls="text-center text-sm text-slate-400">Ovaj dio panela se upravo prenosi u aplikaciju.</T>
      <P onPress={() => Linking.openURL(`${SITE}${web}`)} cls="rounded-xl border border-white/10 px-5 py-3"><T cls="text-sm font-semibold text-slate-200">Otvori na poslo.one</T></P>
    </V>
  );
}
