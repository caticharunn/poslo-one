// Obavijesti klijentima firme (godišnji odmor, zatvaranje, radno vrijeme...).
// Čista logika bez baze: provjera unosa, gotovi naslovi i izgled e-maila. Testirano u tests/announcements.test.ts.

export const ANNOUNCEMENT_KINDS = ['vacation', 'closed', 'hours', 'reopen', 'contact', 'info'] as const;
export type AnnouncementKind = (typeof ANNOUNCEMENT_KINDS)[number];

export const KIND_LABELS: Record<AnnouncementKind, { label: string; icon: string; title: string; hint: string; dates: boolean }> = {
  vacation: { label: 'Godišnji odmor', icon: '🏖️', title: 'Godišnji odmor', hint: 'Npr. Ne radimo zbog godišnjeg odmora. Rezervacije su ponovo moguće od povratka.', dates: true },
  closed: { label: 'Privremeno zatvoreno', icon: '🔒', title: 'Privremeno ne radimo', hint: 'Npr. Zbog renoviranja privremeno ne radimo.', dates: true },
  hours: { label: 'Novo radno vrijeme', icon: '🕐', title: 'Promjena radnog vremena', hint: 'Npr. Od ponedjeljka radimo od 9 do 18 h, subotom od 9 do 14 h.', dates: false },
  reopen: { label: 'Ponovo otvoreno', icon: '✅', title: 'Ponovo radimo', hint: 'Npr. Ponovo smo otvoreni i primamo rezervacije.', dates: false },
  contact: { label: 'Nova adresa / kontakt', icon: '📍', title: 'Promjena adrese ili kontakta', hint: 'Npr. Preselili smo se na novu adresu: ...', dates: false },
  info: { label: 'Važna informacija', icon: 'ℹ️', title: 'Važna informacija', hint: 'Kratko i jasno napišite šta klijenti trebaju znati.', dates: false },
};

export type AnnouncementInput = {
  kind: AnnouncementKind;
  title: string;
  body: string;
  starts_on: string | null;
  ends_on: string | null;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(v: string) {
  if (!DATE_RE.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '';

/** Provjera i čišćenje onoga što vlasnik pošalje. Vraća grešku na bosanskom ili ispravan unos. */
export function parseAnnouncement(raw: unknown): { ok: true; value: AnnouncementInput } | { ok: false; error: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kind = String(r.kind || '') as AnnouncementKind;
  if (!ANNOUNCEMENT_KINDS.includes(kind)) return { ok: false, error: 'Izaberite vrstu obavijesti.' };
  const title = clean(r.title, 120) || KIND_LABELS[kind].title;
  const body = clean(r.body, 1000);
  if (body.length < 3) return { ok: false, error: 'Napišite tekst obavijesti.' };
  const s = clean(r.starts_on, 10);
  const e = clean(r.ends_on, 10);
  const starts_on = s ? s : null;
  const ends_on = e ? e : null;
  if (starts_on && !validDate(starts_on)) return { ok: false, error: 'Datum početka nije ispravan.' };
  if (ends_on && !validDate(ends_on)) return { ok: false, error: 'Datum završetka nije ispravan.' };
  if (starts_on && ends_on && ends_on < starts_on) return { ok: false, error: 'Datum završetka je prije datuma početka.' };
  return { ok: true, value: { kind, title, body, starts_on, ends_on } };
}

/** '2026-12-24' -> '24.12.2026.' */
export function formatDay(v: string | null | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
  return m ? `${m[3]}.${m[2]}.${m[1]}.` : '';
}

export function periodText(a: { starts_on: string | null; ends_on: string | null }) {
  if (a.starts_on && a.ends_on) return a.starts_on === a.ends_on ? formatDay(a.starts_on) : `${formatDay(a.starts_on)} – ${formatDay(a.ends_on)}`;
  if (a.starts_on) return `od ${formatDay(a.starts_on)}`;
  if (a.ends_on) return `do ${formatDay(a.ends_on)}`;
  return '';
}

/** Kratak tekst za push (naslov = ime firme, tijelo = naslov + period + početak teksta). */
export function pushText(businessName: string, a: AnnouncementInput) {
  const period = periodText(a);
  const head = `${KIND_LABELS[a.kind].icon} ${a.title}${period ? ` (${period})` : ''}`;
  const rest = a.body.replace(/\s+/g, ' ');
  const body = `${head}: ${rest}`;
  return { title: businessName.slice(0, 60), body: body.length > 178 ? body.slice(0, 177) + '…' : body };
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** E-mail obavijesti: servisna informacija od firme, s odjavom SAMO od te firme. */
export function announcementEmail(ctx: { businessName: string; businessUrl: string; unsubscribeUrl: string }, a: AnnouncementInput) {
  const period = periodText(a);
  const subject = `${ctx.businessName}: ${a.title}${period ? ` (${period})` : ''}`;
  const bodyHtml = esc(a.body).replace(/\n/g, '<br>');
  const html =
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#1f2937;">' +
    '<tr><td style="padding:20px 0;">' +
    `<p style="font-size:13px;color:#6b7280;margin:0 0 6px 0;">Obavijest od firme <b>${esc(ctx.businessName)}</b></p>` +
    `<h2 style="color:#2563eb;margin:0 0 12px 0;font-size:20px;">${esc(KIND_LABELS[a.kind].icon)} ${esc(a.title)}</h2>` +
    (period ? `<p style="font-size:14px;margin:0 0 12px 0;"><b>Period:</b> ${esc(period)}</p>` : '') +
    `<p style="font-size:14px;line-height:1.5;margin:0 0 18px 0;">${bodyHtml}</p>` +
    `<p style="margin:0 0 22px 0;"><a href="${esc(ctx.businessUrl)}" style="background:#2563eb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px;">Pogledaj firmu</a></p>` +
    `<p style="font-size:12px;color:#94a3b8;margin:0;">Ovu poruku dobijate jer ste rezervisali kod firme ${esc(ctx.businessName)} preko POSLO ONE. ` +
    `<a href="${esc(ctx.unsubscribeUrl)}" style="color:#94a3b8;text-decoration:underline">Ne želim obavijesti od ove firme</a></p>` +
    '</td></tr></table>';
  const text = [
    `Obavijest od firme ${ctx.businessName}`,
    '',
    `${a.title}${period ? ` (${period})` : ''}`,
    '',
    a.body,
    '',
    `Firma: ${ctx.businessUrl}`,
    `Ne želim obavijesti od ove firme: ${ctx.unsubscribeUrl}`,
  ].join('\n');
  return { subject, html, text };
}

export type Recipient = { user_id: string; email: string | null; push_enabled: boolean; email_enabled: boolean; unsubscribe_token: string };

/** Ko dobija push, a ko e-mail: push ima prednost; e-mail ide onima bez push-a (ili kad push nije uspio). */
export function splitChannels(recipients: Recipient[], usersWithPush: Set<string>) {
  const push: string[] = [];
  const email: Recipient[] = [];
  for (const r of recipients) {
    if (r.push_enabled && usersWithPush.has(r.user_id)) push.push(r.user_id);
    else if (r.email_enabled && r.email && r.email.includes('@')) email.push(r);
  }
  return { push, email };
}
