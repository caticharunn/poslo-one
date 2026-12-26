// Slanje e-maila preko Resenda za obavijesti firmi i uposleniku. Nikad ne baca grešku: vraća je li poslano.
export const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export type Mail = { to: string; subject: string; title: string; rows?: [string, string][]; text?: string; link?: { url: string; label: string } };

export function mailHtml(m: Mail) {
  return '<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#1f2937;padding:20px 0;">' +
    `<h2 style="color:#2563eb;margin:0 0 14px 0;font-size:20px;">${escapeHtml(m.title)}</h2>` +
    (m.rows || []).filter(([, v]) => v).map(([k, v]) => `<p style="font-size:14px;margin:0 0 6px 0;"><b>${escapeHtml(k)}:</b> ${escapeHtml(v)}</p>`).join('') +
    (m.text ? `<p style="font-size:14px;margin:12px 0 0 0;white-space:pre-wrap;">${escapeHtml(m.text)}</p>` : '') +
    (m.link ? `<p style="margin:18px 0;"><a href="${escapeHtml(m.link.url)}" style="background:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:11px 18px;border-radius:10px;display:inline-block;">${escapeHtml(m.link.label)}</a></p>` : '') +
    '<p style="font-size:13px;color:#6b7280;margin:16px 0 0 0;">POSLO ONE</p></div>';
}

export async function sendMail(m: Mail): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !m.to.includes('@')) return false;
  try {
    const { Resend } = await import('resend');
    const resend = new Resend(apiKey);
    const mail = { from: 'POSLO ONE <info@poslo.one>', to: m.to, subject: m.subject.replace(/[\r\n]+/g, ' ').slice(0, 200), html: mailHtml(m) };
    for (let attempt = 0; attempt < 3; attempt++) {
      const { error } = await resend.emails.send(mail);
      if (!error) return true;
      // Resend prima ograničen broj zahtjeva u sekundi: sačekaj i pokušaj ponovo.
      if (error.name !== 'rate_limit_exceeded') { console.error('E-mail nije poslan:', error.name); return false; }
      await new Promise((r) => setTimeout(r, 1100));
    }
  } catch (error) {
    console.error('E-mail nije poslan:', error);
  }
  return false;
}
