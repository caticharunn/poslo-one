// Marketing e-mail: personalizacija i HTML u POSLO ONE stilu. Čiste funkcije (koristi ih i pregled u panelu).

export type EmailContent = {
  subject: string;
  preheader?: string | null;
  heading?: string | null;
  body: string;
  cta_label?: string | null;
  cta_url?: string | null;
};

export type EmailRecipient = {
  owner_name?: string | null;
  company_name?: string | null;
  city?: string | null;
};

export type EmailContext = {
  siteUrl: string;
  unsubscribeUrl: string;
  reason: string; // "ste registrovali firmu na POSLO ONE"
  address: string; // "Mostar, Bosna i Hercegovina"
};

export const TOKENS = [
  { token: '{{ime}}', label: 'Ime vlasnika (samo ime)' },
  { token: '{{firma}}', label: 'Naziv firme' },
  { token: '{{grad}}', label: 'Grad' },
];

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Prazno ime -> token nestaje zajedno s razmakom ispred ("Pozdrav {{ime}}," -> "Pozdrav,").
export function personalize(text: string, r: EmailRecipient): string {
  const first = (r.owner_name || '').trim().split(/\s+/)[0] || '';
  const values: Record<string, string> = {
    ime: first,
    firma: (r.company_name || '').trim() || 'vaša firma',
    grad: (r.city || '').trim(),
  };
  return text.replace(/ ?\{\{\s*(ime|firma|grad)\s*\}\}/g, (match, key: string) => {
    const v = values[key];
    if (!v) return '';
    return match.startsWith(' ') ? ` ${v}` : v;
  });
}

// Dozvoljeni linkovi u dugmetu: samo https (ili naš sajt).
export function safeUrl(url: string | null | undefined, siteUrl: string): string | null {
  const u = (url || '').trim();
  if (!u) return null;
  if (u.startsWith('/')) return `${siteUrl.replace(/\/$/, '')}${u}`;
  return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : null;
}

// Jednostavan zapis teksta: prazni red = novi pasus, "- " = stavka liste, **riječ** = podebljano.
export function bodyToHtml(body: string): string {
  const inline = (s: string) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong class="pe-strong" style="color:#0f172a">$1</strong>');
  const blocks = body.replace(/\r\n/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return blocks
    .map((block) => {
      const all = block.split('\n');
      // Pasus koji počinje rečenicom pa nastavlja listom ("uradite ova tri koraka:\n- ...") dijelimo na tekst i listu.
      const firstItem = all.findIndex((l) => /^\s*[-•]\s+/.test(l));
      if (firstItem > 0 && all.slice(firstItem).every((l) => /^\s*[-•]\s+/.test(l))) {
        return bodyToHtml(all.slice(0, firstItem).join('\n')).replace('margin:0 0 18px', 'margin:0 0 10px') + bodyToHtml(all.slice(firstItem).join('\n'));
      }
      const lines = all;
      if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
        const items = lines
          .map((l) => `<tr><td style="padding:0 10px 8px 0;vertical-align:top;color:#60a5fa;font-size:16px;line-height:24px">&#8226;</td><td class="pe-text" style="padding:0 0 8px;font-size:16px;line-height:24px;color:#334155">${inline(l.replace(/^\s*[-•]\s+/, ''))}</td></tr>`)
          .join('');
        return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${items}</table>`;
      }
      return `<p class="pe-text" style="margin:0 0 18px;font-size:16px;line-height:26px;color:#334155">${lines.map(inline).join('<br>')}</p>`;
    })
    .join('');
}

export function bodyToText(body: string): string {
  return body.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^\s*[-•]\s+/gm, '• ');
}

export function renderEmail(content: EmailContent, recipient: EmailRecipient, ctx: EmailContext) {
  const p = (s: string | null | undefined) => personalize(s || '', recipient);
  const subject = p(content.subject).slice(0, 200);
  const preheader = p(content.preheader);
  const heading = p(content.heading);
  const body = p(content.body);
  const ctaUrl = safeUrl(content.cta_url, ctx.siteUrl);
  const ctaLabel = p(content.cta_label);
  const site = ctx.siteUrl.replace(/\/$/, '');

  // Prati temu sistema: svijetla podloga po defaultu (Gmail je sam zatamni u tamnom načinu),
  // a klijenti koji podržavaju prefers-color-scheme (Apple Mail, iOS) dobiju tamnu verziju preko klasa.
  const html = `<!doctype html>
<html lang="bs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(subject)}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme: dark){
.pe-bg{background:#030712!important}
.pe-card{background:#0b1120!important;border-color:#1e2638!important}
.pe-title,.pe-strong,.pe-brand{color:#ffffff!important}
.pe-text{color:#cbd5e1!important}
.pe-foot{color:#64748b!important}
.pe-foot a{color:#94a3b8!important}
}
</style></head>
<body class="pe-bg" style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}&#8203;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="pe-bg" style="background:#f1f5f9"><tr><td align="center" style="padding:30px 14px 36px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 20px"><a href="${site}" style="text-decoration:none"><img src="${site}/icons/icon-192.png" width="48" height="48" alt="POSLO ONE" style="border-radius:11px;display:inline-block;vertical-align:middle;border:0"><span class="pe-brand" style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:20px;font-weight:800;letter-spacing:-0.3px;color:#0f172a">POSLO ONE</span></a></td></tr>
<tr><td class="pe-card" style="background:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden">
<div style="height:4px;background:#3b82f6;background-image:linear-gradient(90deg,#3b82f6,#8b5cf6)"></div>
<div style="padding:34px 30px 30px">
${heading ? `<h1 class="pe-title" style="margin:0 0 20px;font-size:26px;line-height:32px;font-weight:800;color:#0f172a;letter-spacing:-0.4px">${escapeHtml(heading)}</h1>` : ''}
${bodyToHtml(body)}
${ctaUrl && ctaLabel ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0 6px"><tr><td style="border-radius:12px;background:#2563eb"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(ctaLabel)} &rarr;</a></td></tr></table>` : ''}
<p class="pe-text" style="margin:28px 0 0;font-size:15px;line-height:22px;color:#334155">Pozdrav,<br><strong class="pe-strong" style="color:#0f172a">POSLO ONE tim</strong></p>
</div></td></tr>
<tr><td class="pe-foot" style="padding:22px 10px 0;font-size:12px;line-height:19px;color:#64748b;text-align:center">
Ovaj e-mail ste dobili jer ${escapeHtml(ctx.reason)}.<br>
POSLO ONE &middot; ${escapeHtml(ctx.address)} &middot; <a href="mailto:info@poslo.one" style="color:#475569">info@poslo.one</a><br>
<a href="${escapeHtml(ctx.unsubscribeUrl)}" style="color:#475569;text-decoration:underline">Odjavi se od ovih e-mailova</a>
</td></tr>
</table></td></tr></table>
</body></html>`;

  const text = [
    heading,
    '',
    bodyToText(body),
    '',
    ctaUrl && ctaLabel ? `${ctaLabel}: ${ctaUrl}` : '',
    '',
    'Pozdrav,',
    'POSLO ONE tim',
    '',
    `Ovaj e-mail ste dobili jer ${ctx.reason}.`,
    `POSLO ONE · ${ctx.address} · info@poslo.one`,
    `Odjava: ${ctx.unsubscribeUrl}`,
  ]
    .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
    .join('\n')
    .trim();

  return { subject, html, text };
}

// Poruka za "Piši lično" (otvara se u e-mail programu admina, šalje je on sam).
export function personalPitch(r: EmailRecipient & { category?: string | null }): { subject: string; body: string } {
  const first = (r.owner_name || '').trim().split(/\s+/)[0];
  const firma = (r.company_name || '').trim();
  const subject = firma ? `Online zakazivanje za ${firma}` : 'Online zakazivanje termina';
  const body = [
    `Pozdrav${first ? ` ${first}` : ''},`,
    '',
    'javljam se iz POSLO ONE-a. Pravimo online zakazivanje termina za male firme u BiH.',
    '',
    `Ideja je jednostavna: ${firma || 'vaši klijenti'} ${firma ? 'dobije' : 'dobiju'} link (i QR kod za vrata) preko kojeg klijenti sami vide slobodne termine i zakažu, a vi dobijete obavijest. Manje poziva i poruka, nema zaboravljenih termina jer klijent dobije podsjetnik dan prije.`,
    '',
    'Prvih 30 dana je besplatno, a sve postavite sami za par minuta. Ako negdje zapne, tu sam na telefonu.',
    '',
    'Možete pogledati ovdje: https://poslo.one',
    '',
    'Ako vas ne zanima, samo mi odgovorite i više vam neću pisati.',
    '',
    'Pozdrav,',
    'Harun, POSLO ONE',
    '060 30 50 153',
  ].join('\n');
  return { subject, body };
}
