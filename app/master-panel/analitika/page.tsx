"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "../_lib/admin";
import { Badge, Notice, PageHeader, StatCard, btnGhost, btnPrimary, cardCls, type Tone } from "../_lib/ui";
import { waNumber, type Reason } from "../../../utils/masterAnalytics";

type Week = { week: string; count: number };
type Firm = {
  id: string; name: string; slug: string; city: string | null; phone: string | null; own: boolean; app: boolean; createdAt: string;
  services: number; bookings: number; bookings30: number; cancelled: number; completed: number; inquiries: number; inquiries30: number;
  rating: number | null; reviews: number; lastSeen: string | null; until: string | null; free: boolean; reasons: Reason[];
};
type Data = {
  totals: {
    firms: number; paying: number; newFirms30: number; clients: number; clients30: number; bookings: number; bookings30: number;
    bookingsPrev30: number; cancelled30: number; inquiries: number; inquiries30: number;
  };
  bookingsByWeek: Week[];
  clientsByWeek: Week[];
  firms: Firm[];
};

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}.`;
};
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const seenLabel = (iso: string | null) => {
  if (!iso) return "Nikad";
  const days = Math.round((midnight(new Date()) - midnight(new Date(iso))) / 86400000);
  if (days <= 0) return "Danas";
  if (days === 1) return "Jučer";
  return `Prije ${days} ${days % 10 === 1 && days % 100 !== 11 ? "dan" : "dana"}`;
};
const untilLabel = (f: Firm) => (f.until ? `${f.free ? "Besplatno do" : "Plaćeno do"} ${fmt(f.until)}` : f.own ? "Ne naplaćuje se" : "Bez isteka");
const state = (f: Firm): { tone: Tone; text: string } => {
  if (f.reasons.length) return { tone: f.reasons[0].level, text: f.reasons[0].short };
  if (Date.now() - Date.parse(f.createdAt) < 14 * 86400000) return { tone: "blue", text: "Nova firma" };
  return { tone: "green", text: "Sve radi" };
};
const pct = (part: number, all: number) => (all ? `${Math.round((part / all) * 100)}%` : "–");

function Bars({ title, note, rows }: { title: string; note: string; rows: Week[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className={`${cardCls} p-5`}>
      <h3 className="text-base font-semibold text-white">{title}</h3>
      <p className="mt-0.5 text-xs text-slate-400">{note}</p>
      <ol className="mt-5 flex items-end gap-1.5 sm:gap-3">
        {rows.map((r, i) => {
          const [, m, d] = r.week.split("-");
          const current = i === rows.length - 1;
          return (
            <li key={r.week} className="min-w-0 flex-1 text-center">
              <span className="text-sm font-semibold tabular-nums text-white">{r.count}</span>
              <span className="mt-1 flex h-36 items-end">
                <span className={`block w-full rounded-t-md ${current ? "bg-blue-500" : "bg-blue-500/45"}`} style={{ height: `${r.count ? Math.max(4, (r.count / max) * 100) : 1.5}%` }} />
              </span>
              <span className={`mt-2 block text-[11px] tabular-nums ${current ? "font-semibold text-blue-300" : "text-slate-400"}`}>{d}.{m}.</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function AnalyticsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setData(await adminFetch<Data>("/api/master/analytics"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const t = data?.totals;
  const calls = (data?.firms || [])
    .filter((f) => f.reasons.length)
    .sort((a, b) => Number(b.reasons[0].level === "red") - Number(a.reasons[0].level === "red") || b.reasons.length - a.reasons.length);

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12">
      <PageHeader
        title="Analitika"
        text="Koga danas nazvati, koliko se zakazuje i kako stoji svaka firma."
        actions={<button type="button" className={btnGhost} disabled={loading} onClick={() => { setLoading(true); load(); }}>{loading ? "Učitavam..." : "Osvježi"}</button>}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && loading && <div className="h-72 animate-pulse rounded-[var(--po-radius)] bg-white/5" />}

      {data && t && (
        <>
          <section className={`${cardCls} p-5`}>
            <h3 className="text-base font-semibold text-white">Koga danas nazvati{calls.length ? ` (${calls.length})` : ""}</h3>
            {calls.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">Nikoga. Kod svih firmi je sve u redu.</p>
            ) : (
              <ul className="mt-2 divide-y divide-white/[0.06]">
                {calls.map((f) => {
                  const wa = waNumber(f.phone);
                  return (
                    <li key={f.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${f.reasons[0].level === "red" ? "bg-red-400" : "bg-amber-400"}`} />
                          {f.name}
                          {f.phone && <span className="font-normal tabular-nums text-slate-400">{f.phone}</span>}
                        </p>
                        <ul className="mt-1.5 space-y-0.5 pl-[18px] text-sm text-slate-300">
                          {f.reasons.map((r) => <li key={r.short}>{r.text}</li>)}
                          <li className="text-xs text-slate-400">{untilLabel(f)}</li>
                        </ul>
                      </div>
                      {f.phone && (
                        <div className="flex shrink-0 gap-2 pl-[18px] sm:pl-0">
                          <a href={`tel:${f.phone.replace(/[^\d+]/g, "")}`} className={btnPrimary}>Pozovi</a>
                          {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>WhatsApp</a>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Firme" value={t.firms} hint={`${t.paying} na pretplati, ${t.newFirms30} novih u 30 dana`} />
            <StatCard label="Klijenti" value={t.clients} hint={`+${t.clients30} u 30 dana`} tone="green" />
            <StatCard label="Termini, 30 dana" value={t.bookings30} hint={`Prethodnih 30 dana: ${t.bookingsPrev30}. Ukupno: ${t.bookings}`} />
            <StatCard label="Upiti, 30 dana" value={t.inquiries30} hint={`Ukupno: ${t.inquiries}`} />
            <div className="col-span-2 grid lg:col-span-1">
              <StatCard label="Otkazano, 30 dana" value={pct(t.cancelled30, t.bookings30)} hint={`${t.cancelled30} od ${t.bookings30} termina`} tone="amber" />
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Bars title="Zakazani termini po sedmici" note="Datum je ponedjeljak, zadnji stubić je ova sedmica." rows={data.bookingsByWeek} />
            <Bars title="Novi klijenti po sedmici" note="Bez vlasnika, uposlenika i vaših probnih računa." rows={data.clientsByWeek} />
          </div>

          <section className={`${cardCls} p-5`}>
            <h3 className="text-base font-semibold text-white">Firme</h3>
            <div className="mt-4 hidden lg:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs text-slate-400">
                    {["Firma", "Termini", "Otkazano", "Upiti", "Usluge", "Ocjena", "U panelu", "Obavijesti", "Stanje"].map((h) => <th key={h} className="pb-2 pr-3 font-medium">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="align-top tabular-nums text-slate-200">
                  {data.firms.map((f) => (
                    <tr key={f.id} className="border-t border-white/[0.06]">
                      <td className="py-3 pr-3">
                        <span className="block font-semibold text-white">{f.name}</span>
                        <span className="block text-xs text-slate-400">{untilLabel(f)}</span>
                      </td>
                      <td className="py-3 pr-3">{f.bookings30}<span className="block text-xs text-slate-400">ukupno {f.bookings}</span></td>
                      <td className="py-3 pr-3">{pct(f.cancelled, f.bookings)}</td>
                      <td className="py-3 pr-3">{f.inquiries30}<span className="block text-xs text-slate-400">ukupno {f.inquiries}</span></td>
                      <td className="py-3 pr-3">{f.services}</td>
                      <td className="py-3 pr-3">{f.rating === null ? "–" : `${String(f.rating).replace(".", ",")} (${f.reviews})`}</td>
                      <td className="py-3 pr-3">{seenLabel(f.lastSeen)}</td>
                      <td className="py-3 pr-3">{f.app ? "Uključene" : "Isključene"}</td>
                      <td className="py-3"><Badge tone={state(f).tone}>{state(f).text}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-2 divide-y divide-white/[0.06] lg:hidden">
              {data.firms.map((f) => (
                <li key={f.id} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{f.name}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{untilLabel(f)}</p>
                    </div>
                    <Badge tone={state(f).tone}>{state(f).text}</Badge>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-3 text-sm tabular-nums text-slate-200">
                    {([
                      ["Termini", `${f.bookings30} (${f.bookings})`],
                      ["Upiti", `${f.inquiries30} (${f.inquiries})`],
                      ["Otkazano", pct(f.cancelled, f.bookings)],
                      ["Usluge", f.services],
                      ["U panelu", seenLabel(f.lastSeen)],
                      ["Obavijesti", f.app ? "Uključene" : "Isključene"],
                      ...(f.rating === null ? [] : [["Ocjena", `${String(f.rating).replace(".", ",")} (${f.reviews})`]]),
                    ] as [string, string | number][]).map(([k, v]) => (
                      <div key={k} className="min-w-0"><dt className="text-xs text-slate-400">{k}</dt><dd className="mt-0.5">{v}</dd></div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-400">Termini i upiti su za zadnjih 30 dana, uz ukupan broj. „Otkazano” je od svih termina te firme.</p>
          </section>
        </>
      )}
    </div>
  );
}
