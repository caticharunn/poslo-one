import React, { useEffect, useState } from 'react';
import { Image, ScrollView, View, useWindowDimensions } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import Icon from '../../src/Icon';
import { Input, P, T, V, LG, ThemeCtx } from '../../src/ui';
import { useBusiness } from '../../src/panel/business';
import { usePref } from '../../src/panel/prefs';
import QR from '../../src/panel/QR';
import { logoOf } from '../../src/api';
import { categoryOf } from '../../src/shared/catalog';
import { panelModeOf } from '../../src/shared/panelMode';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const qrcode = require('qrcode-generator');

// QR poster: prepisano iz app/dashboard/qr-poster/page.tsx. PDF (A4) se pravi na telefonu i dijeli/štampa.
type Variant = 'light' | 'dark';
// Tekst postera zavisi od vrste firme: termini, smještaj ili upiti.
const POSTER = {
  termini: { headline: 'Zakaži termin online', foot: 'Bez poziva  ·  Slobodni termini uživo', sub: 'Klijent skenira kamerom i odmah zakaže.' },
  smjestaj: { headline: 'Rezerviši smještaj online', foot: 'Bez poziva  ·  Slobodni datumi uživo', sub: 'Gost skenira kamerom i odmah rezerviše.' },
  poslovi: { headline: 'Pošalji upit online', foot: 'Usluge i kontakt na jednom mjestu', sub: 'Klijent skenira kamerom i odmah pošalje upit.' },
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

function posterHtml({ foot, dark, logo, name, city, headline, link, shortLink }: { foot: string; dark: boolean; logo: string; name: string; city: string; headline: string; link: string; shortLink: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  const svg: string = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
  const bg = dark ? 'radial-gradient(80% 50% at 85% 0%, rgba(124,92,246,.35), transparent 70%), radial-gradient(80% 50% at 0% 100%, rgba(37,99,235,.35), transparent 70%), #05070f' : '#ffffff';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page { size: A4; margin: 0; }
html,body{margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.p{width:210mm;height:297mm;box-sizing:border-box;padding:30mm 19mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;font-family:-apple-system,Helvetica,Arial,sans-serif;background:${bg};color:${dark ? '#f4f5f8' : '#0b0f1a'}}
.cat{font-size:13pt;font-weight:700;letter-spacing:.3em;text-transform:uppercase;color:${dark ? '#a9bcff' : '#2563eb'}}
.name{font-size:40pt;font-weight:700;line-height:1.02;letter-spacing:-.02em}
.city{margin-top:4mm;font-size:14pt;color:${dark ? '#98a1b5' : '#5b6475'}}
.h{font-size:26pt;font-weight:600}
.qr{margin-top:10mm;width:64%;padding:5%;background:#fff;border-radius:8%;${dark ? '' : 'border:2px solid #e5e7ef;'}box-sizing:border-box}
.qr svg{width:100%;height:auto;display:block}
.scan{margin-top:8mm;font-size:14pt;font-weight:600;color:${dark ? '#cbd2e0' : '#374151'}}
.link{margin-top:2mm;font-size:11pt;color:${dark ? '#7d869b' : '#6b7280'};word-break:break-all}
.foot{font-size:11pt;font-weight:600;letter-spacing:.04em;color:${dark ? '#7d869b' : '#9ca3af'}}
img.logo{height:26mm;width:auto;max-width:70%;object-fit:contain;margin-bottom:6mm;border-radius:4.7mm;box-shadow:0 0 0 0.3mm ${dark ? 'rgba(255,255,255,0.18)' : 'rgba(11,15,26,0.12)'}}
</style></head><body><div class="p">
<div style="width:100%">${logo ? `<img class="logo" src="${esc(logo)}">` : ''}<div class="name">${esc(name)}</div>${city ? `<div class="city">${esc(city)}</div>` : ''}</div>
<div style="width:100%;display:flex;flex-direction:column;align-items:center"><div class="h">${esc(headline)}</div><div class="qr">${svg.replace(/fill="black"/g, 'fill="#0b0f1a"')}</div><div class="scan">Skeniraj kamerom mobitela</div><div class="link">${esc(shortLink)}</div></div>
<div class="foot">${esc(foot).replace(/  /g, ' &nbsp;')} &nbsp;·&nbsp; POSLO ONE</div>
</div></body></html>`;
}

// Logo zadržava svoj oblik (kvadrat ili 16:9), sa zaobljenim ivicama i tankim rubom.
function PosterLogo({ uri, height, maxWidth, dark, style }: { uri: string; height: number; maxWidth: number; dark: boolean; style?: any }) {
  const [ratio, setRatio] = useState(1);
  useEffect(() => { Image.getSize(uri, (w, h) => { if (w > 0 && h > 0) setRatio(w / h); }, () => {}); }, [uri]);
  const width = Math.min(maxWidth, height * ratio);
  const h = width / ratio;
  return (
    <View style={[{ width, height: h, borderRadius: Math.min(width, h) * 0.18, overflow: 'hidden', borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.18)' : 'rgba(11,15,26,0.12)' }, style]}>
      <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
    </View>
  );
}

export default function QrPosterPage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const { business } = useBusiness();
  const { width } = useWindowDimensions();
  const [variant, setVariant] = useState<Variant>('light');
  const text = POSTER[panelModeOf(categoryOf(business.category), business.jobs_enabled)];
  const [headline, setHeadline] = useState(text.headline);
  const [saved] = usePref(`poslo-booking-link:${business.id}`);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [bad, setBad] = useState(false);
  const link = saved || (business.slug ? `https://poslo.one/katalog/${business.slug}` : '');
  const dark = variant === 'dark';
  const shortLink = link.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const logo = logoOf(business.logo_url, business.slug);
  const posterW = Math.min(width - 24 - 32, 460);
  const posterH = posterW * (297 / 210);
  const k = posterW / 460;
  const qrBox = posterW * 0.64 * 0.82;
  const qrPad = posterW * 0.64 * 0.05;

  const savePdf = async () => {
    if (!link) return;
    setBusy(true); setNote(''); setBad(false);
    try {
      const { uri } = await Print.printToFileAsync({ html: posterHtml({ foot: text.foot, dark, logo, name: business.name || 'Vaša firma', city: business.city || '', headline, link, shortLink }), width: 595, height: 842 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'QR poster' });
      else setNote('PDF je napravljen, ali dijeljenje nije dostupno na ovom uređaju.');
    } catch {
      setBad(true);
      setNote('PDF nije napravljen. Pokušajte ponovo.');
    } finally {
      setBusy(false);
    }
  };

  const fg = dark ? '#f4f5f8' : '#0b0f1a';
  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">QR poster</T>
        <T cls="mt-1 text-sm text-slate-400">Odštampajte i zalijepite na vrata, pult ili ogledalo. {text.sub}</T>
      </V>

      <V cls="items-center rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
        <ThemeCtx.Provider value={null}>
        <V cls="overflow-hidden rounded-lg" style={{ width: posterW, height: posterH, backgroundColor: dark ? '#05070f' : '#ffffff' }}>
          {dark ? (
            <>
              <LG colors={['rgba(124,92,246,0.35)', 'transparent']} start={{ x: 0.85, y: 0 }} end={{ x: 0.4, y: 0.5 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
              <LG colors={['rgba(37,99,235,0.35)', 'transparent']} start={{ x: 0, y: 1 }} end={{ x: 0.5, y: 0.5 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
            </>
          ) : null}
          <V cls="flex-1 items-center justify-between" style={{ paddingHorizontal: posterW * 0.09, paddingVertical: posterH * 0.1 }}>
            <V cls="w-full items-center">
              {logo ? <PosterLogo uri={logo} height={84 * k} maxWidth={posterW * 0.7} dark={dark} style={{ marginBottom: posterH * 0.035 }} /> : null}
              <T display cls="text-center font-bold" style={{ fontSize: 44 * k, lineHeight: 46 * k, color: fg }}>{business.name || 'Vaša firma'}</T>
              {business.city ? <T cls="mt-1 text-center" style={{ fontSize: 14 * k, color: dark ? '#98a1b5' : '#5b6475' }}>{business.city}</T> : null}
            </V>
            <V cls="w-full items-center">
              <T display cls="text-center font-semibold" style={{ fontSize: 28 * k, color: fg }}>{headline}</T>
              <V style={{ marginTop: posterH * 0.035, width: qrBox, padding: qrPad, backgroundColor: '#fff', borderRadius: posterW * 0.05, borderWidth: dark ? 0 : 2, borderColor: '#e5e7ef' }}>
                {link ? <QR value={link} size={qrBox - qrPad * 2 - (dark ? 0 : 4)} margin={0} fg="#0b0f1a" level="M" /> : null}
              </V>
              <T cls="mt-3 text-center font-semibold" style={{ fontSize: 14 * k, color: dark ? '#cbd2e0' : '#374151' }}>Skeniraj kamerom mobitela</T>
              <T cls="mt-1 text-center" style={{ fontSize: 11 * k, color: dark ? '#7d869b' : '#6b7280' }}>{shortLink}</T>
            </V>
            <T cls="text-center font-semibold" style={{ fontSize: 11 * k, color: dark ? '#7d869b' : '#9ca3af' }}>{text.foot}  ·  POSLO ONE</T>
          </V>
        </V>
        </ThemeCtx.Provider>
      </V>

      <V cls="gap-4 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
        <V>
          <T cls="mb-2 text-xs font-medium text-slate-300">Stil</T>
          <V cls="flex flex-row rounded-full border border-white/10 p-0.5">
            {(['light', 'dark'] as const).map((v) => (
              <P key={v} onPress={() => setVariant(v)} cls={`flex-1 items-center rounded-full px-3 py-1.5 ${variant === v ? 'bg-blue-500' : ''}`}>
                <T cls={`text-xs font-medium ${variant === v ? 'text-white' : 'text-slate-400'}`}>{v === 'light' ? 'Svijetli (štedi boju)' : 'Tamni'}</T>
              </P>
            ))}
          </V>
        </V>
        <V>
          <T cls="text-xs font-medium text-slate-300">Glavni natpis</T>
          <Input maxLength={40} value={headline} onChangeText={setHeadline} cls="mt-2 w-full rounded-[8px] bg-white/[0.05] px-3 py-2.5 text-base text-white" />
        </V>
        <V cls="rounded-lg bg-white/[0.03] p-3">
          <T cls="text-xs text-slate-400">QR vodi na: <T cls="text-slate-200">{shortLink || 'link se učitava...'}</T></T>
          <T cls="mt-1 text-xs text-slate-400">Link mijenjate na kontrolnoj ploči u kartici „{business.jobs_enabled ? 'Link za upite' : 'Link za rezervacije'}”.</T>
        </V>
        <P disabled={!link || busy} onPress={savePdf} cls={`flex w-full flex-row items-center justify-center gap-2 rounded-[10px] bg-blue-500 px-4 py-3 ${!link || busy ? 'opacity-50' : ''}`}>
          <Icon name="download" size={16} color="#fff" /><T cls="text-sm font-semibold text-white">{busy ? 'Pripremam PDF...' : 'Sačuvaj ili štampaj PDF'}</T>
        </P>
        {note ? <T cls={`text-xs ${bad ? 'text-red-300' : 'text-emerald-300'}`}>{note}</T> : null}
        <T cls="text-[11px] leading-relaxed text-slate-500">Na telefonu se otvori meni za dijeljenje: izaberite Štampaj, Sačuvaj u Fajlove ili pošaljite PDF u štampariju. Poster je A4.</T>
      </V>
    </ScrollView>
  );
}
