"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "../_lib/admin";
import { Badge, Modal, Notice, PageHeader, btnGhost, btnPrimary, cardCls, inputCls, labelCls, type Tone } from "../_lib/ui";

type Firm = {
  id: string;
  name: string | null;
  status: string | null;
  owner_email: string | null;
  plan: string | null;
  plan_until: string | null;
  billing_status: string | null;
  billing_provider: string | null;
  created_at: string | null;
  reference: string;
  access_until: string | null; // null = bez isteka
  free_period: boolean;
  pay_from: string;
};

const BANK_FIELDS: { key: string; label: string; placeholder: string }[] = [
  { key: "recipient", label: "Primalac (ime i prezime ili naziv obrta/firme)", placeholder: "npr. Harun Ćatić" },
  { key: "address", label: "Adresa primaoca", placeholder: "Ulica i broj, 88000 Mostar" },
  { key: "account", label: "Broj računa (16 cifara)", placeholder: "npr. 1234567890123456" },
  { key: "bank", label: "Banka", placeholder: "npr. UniCredit Bank d.d. Mostar" },
  { key: "iban", label: "IBAN (za uplate iz inostranstva)", placeholder: "BA39 ..." },
  { key: "swift", label: "SWIFT / BIC", placeholder: "npr. UNCRBA22" },
];

const PROVIDER: Record<string, string> = { free: "Trajno besplatno", dodo: "Kartica (Dodo)", bank: "Uplatnica", lemonsqueezy: "Lemon Squeezy", paypal: "PayPal" };
const STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: "Aktivna", tone: "green" },
  pending: { label: "Čeka potvrdu", tone: "amber" },
  bank_pending: { label: "Čeka uplatu", tone: "amber" },
  cancelled: { label: "Otkazana", tone: "gray" },
  suspended: { label: "Neuspjela naplata", tone: "red" },
  expired: { label: "Istekla", tone: "red" },
};

const fmt = (iso: string | null) => {
  if (!iso) return "–";
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}.`;
};

// "Besplatno do 23.01.2027. (još 29 dana)": računa se samo od dana prijave firme.
function accessLabel(f: Firm): { text: string; soon: boolean } {
  if (f.billing_provider === "free") return { text: "Ne naplaćuje se", soon: false };
  if (f.status !== "active") return { text: f.status === "suspended" ? "Suspendovana" : "Nije odobrena, ne računa se", soon: false };
  if (!f.access_until) return { text: "Bez isteka", soon: false };
  const left = Math.ceil((new Date(f.access_until).getTime() - Date.now()) / 86400000);
  if (left <= 0) return { text: `${f.free_period ? "Besplatni period istekao" : "Isteklo"} ${fmt(f.access_until)}`, soon: true };
  const days = `još ${left} ${left % 10 === 1 && left % 100 !== 11 ? "dan" : "dana"}`;
  return { text: `${f.free_period ? "Besplatno do" : "Plaćeno do"} ${fmt(f.access_until)} (${days})`, soon: left <= 7 };
}

export default function MasterBillingPage() {
  const [bank, setBank] = useState<Record<string, string>>({});
  const [firms, setFirms] = useState<Firm[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState<Firm | null>(null);
  const [form, setForm] = useState({ plan: "starter", months: 1 });
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<"paying" | "other">("paying");
  const [editing, setEditing] = useState<Firm | null>(null);
  const [edit, setEdit] = useState({ plan: "pro", until: "" });

  const load = useCallback(async () => {
    try {
      const data = await adminFetch<{ bank: Record<string, string>; firms: Firm[] }>("/api/master/billing");
      setBank(data.bank);
      setFirms(data.firms);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveBank = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminFetch("/api/master/billing", { method: "PUT", body: bank });
      setNotice("Podaci za uplatnicu su sačuvani. Firme ih vide na stranici Paket čim izaberu uplatnicu.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const confirmPayment = async () => {
    if (!confirming) return;
    setBusy(true);
    setError("");
    try {
      const res = await adminFetch<{ planUntil: string }>("/api/master/billing", {
        method: "POST",
        body: { businessId: confirming.id, plan: form.plan, months: form.months },
      });
      setNotice(`Uplata za „${confirming.name}” je potvrđena. Paket vrijedi do ${fmt(res.planUntil)}`);
      setConfirming(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toInput = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const saveEdit = async (clear = false) => {
    if (!editing) return;
    if (!clear && !edit.until) {
      setError("Izaberite datum isteka.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await adminFetch<{ planUntil: string | null }>("/api/master/billing", {
        method: "PATCH",
        body: { businessId: editing.id, plan: edit.plan, until: clear ? null : edit.until },
      });
      setNotice(res.planUntil ? `„${editing.name}”: paket vrijedi do ${fmt(res.planUntil)}` : `„${editing.name}”: ponovo važi 30 dana od prijave.`);
      setEditing(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const bankReady = Boolean(bank.recipient && (bank.account || bank.iban));
  // Pretplate = odobrene firme koje plaćaju. Vlasnikova, testne, neodobrene i suspendovane su pod "Ostale".
  const isPaying = (f: Firm) => f.status === "active" && f.billing_provider !== "free";
  const shown = (firms || []).filter((f) => isPaying(f) === (filter === "paying"));

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <PageHeader title="Plaćanja" text="Podaci za uplatnicu i ručna potvrda uplata. Kartične pretplate (Dodo) se ažuriraju same." />
      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="ok">{notice}</Notice>}

      <section className={`${cardCls} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Podaci za uplatnicu</h2>
            <p className="mt-1 text-xs text-slate-400">
              {bankReady ? "Uplatnica je uključena: firme je vide kao opciju na stranici Paket." : "Dok ne upišete primaoca i broj računa (ili IBAN), opcija uplatnice se firmama ne prikazuje."}
            </p>
          </div>
          <Badge tone={bankReady ? "green" : "gray"}>{bankReady ? "Uključeno" : "Isključeno"}</Badge>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {BANK_FIELDS.map((f) => (
            <label key={f.key} className="space-y-1.5">
              <span className={labelCls}>{f.label}</span>
              <input
                className={inputCls}
                value={bank[f.key] || ""}
                placeholder={f.placeholder}
                maxLength={200}
                onChange={(e) => setBank((b) => ({ ...b, [f.key]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end">
          <button type="button" className={btnPrimary} disabled={saving || !firms} onClick={saveBank}>
            {saving ? "Spremam..." : "Sačuvaj podatke"}
          </button>
        </div>
      </section>

      <section className={`${cardCls} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-white">Firme</h2>
          <div className="flex gap-2">
            <button type="button" className={filter === "paying" ? btnPrimary : btnGhost} onClick={() => setFilter("paying")}>Pretplate</button>
            <button type="button" className={filter === "other" ? btnPrimary : btnGhost} onClick={() => setFilter("other")}>Ostale</button>
          </div>
        </div>

        {!firms ? (
          <div className="mt-4 h-24 animate-pulse rounded-lg bg-white/5" />
        ) : shown.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">{filter === "paying" ? "Još nema firmi na pretplati." : "Nema ostalih firmi."}</p>
        ) : (
          <div className="mt-4 divide-y divide-white/[0.06]">
            {shown.map((f) => {
              const st = f.billing_status ? STATUS[f.billing_status] : null;
              return (
                <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{f.name || "Bez naziva"}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {f.owner_email || "–"} · Poziv na broj <span className="font-mono text-slate-200">{f.reference}</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone="blue">{f.plan === "starter" ? "Starter" : "Pro"}</Badge>
                      {f.billing_provider && <Badge tone="gray">{PROVIDER[f.billing_provider] || f.billing_provider}</Badge>}
                      {st && <Badge tone={st.tone}>{st.label}</Badge>}
                      <span className={`text-[11px] ${accessLabel(f).soon ? "font-semibold text-amber-400" : "text-slate-400"}`}>{accessLabel(f).text}</span>
                    </div>
                  </div>
                  {f.status === "active" && f.billing_provider !== "dodo" && f.billing_provider !== "free" && (
                    <div className="flex gap-2">
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => {
                        setEdit({ plan: f.plan === "starter" ? "starter" : "pro", until: toInput(f.access_until) });
                        setEditing(f);
                      }}
                    >
                      Uredi datum
                    </button>
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => {
                        setForm({ plan: f.plan === "pro" ? "pro" : "starter", months: 1 });
                        setConfirming(f);
                      }}
                    >
                      Potvrdi uplatu
                    </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {editing && (
        <Modal title={`Uredi: ${editing.name || ""}`} onClose={() => !busy && setEditing(null)}>
          <div className="space-y-4">
            <p className="text-sm text-slate-300">Besplatnih 30 dana teče samo od dana prijave, pa ovo treba samo za poseban dogovor (npr. duža proba). Plaćanje se ovdje ne evidentira; za uplatu koristi „Potvrdi uplatu”.</p>
            <label className="block space-y-1.5">
              <span className={labelCls}>Paket</span>
              <select className={inputCls} value={edit.plan} onChange={(e) => setEdit((v) => ({ ...v, plan: e.target.value }))}>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className={labelCls}>Vrijedi do (uključujući taj dan)</span>
              <input type="date" className={inputCls} value={edit.until} onChange={(e) => setEdit((v) => ({ ...v, until: e.target.value }))} />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              {editing.plan_until && (
                <button type="button" className={btnGhost} disabled={busy} onClick={() => saveEdit(true)}>Vrati na 30 dana od prijave</button>
              )}
              <button type="button" className={btnGhost} disabled={busy} onClick={() => setEditing(null)}>Odustani</button>
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => saveEdit()}>{busy ? "Spremam..." : "Sačuvaj"}</button>
            </div>
          </div>
        </Modal>
      )}

      {confirming && (
        <Modal title={`Potvrdi uplatu: ${confirming.name || ""}`} onClose={() => !busy && setConfirming(null)}>
          <div className="space-y-4">
            <p className="text-sm text-slate-300">
              Provjerite da je uplata s pozivom na broj <span className="font-mono text-white">{confirming.reference}</span> stigla na račun. Paket se produžava od {fmt(confirming.pay_from)}
            </p>
            <label className="block space-y-1.5">
              <span className={labelCls}>Paket</span>
              <select className={inputCls} value={form.plan} onChange={(e) => setForm((v) => ({ ...v, plan: e.target.value }))}>
                <option value="starter">Starter · 15 KM/mjesečno</option>
                <option value="pro">Pro · 50 KM/mjesečno</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className={labelCls}>Broj plaćenih mjeseci</span>
              <select className={inputCls} value={form.months} onChange={(e) => setForm((v) => ({ ...v, months: Number(e.target.value) }))}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {m} {m === 1 ? "mjesec" : m < 5 ? "mjeseca" : "mjeseci"} · {(form.plan === "pro" ? 50 : 15) * m} KM
                  </option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} disabled={busy} onClick={() => setConfirming(null)}>Odustani</button>
              <button type="button" className={btnPrimary} disabled={busy} onClick={confirmPayment}>{busy ? "Spremam..." : "Potvrdi uplatu"}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
