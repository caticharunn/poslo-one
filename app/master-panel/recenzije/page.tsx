"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "../_lib/admin";
import { Badge, Notice, PageHeader, btnGhost, cardCls } from "../_lib/ui";

type Review = {
  id: string;
  author_name: string;
  rating: number;
  comment: string | null;
  owner_reply: string | null;
  status: "visible" | "reported" | "hidden";
  report_reason: string | null;
  created_at: string;
  businesses: { name: string | null; slug: string | null } | null;
};

const fmt = (iso: string) => { const d = new Date(iso); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.`; };

// Recenzije svih firmi: prijavljene su na vrhu; administrator ih sakrije ili vrati.
export default function MasterReviewsPage() {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await adminFetch<{ reviews: Review[] }>("/api/master/reviews");
      setReviews(data.reviews);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const setStatus = async (id: string, status: "visible" | "hidden") => {
    setBusy(id);
    try {
      await adminFetch("/api/master/reviews", { method: "PATCH", body: { id, status } });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška");
    } finally {
      setBusy("");
    }
  };

  const reported = (reviews || []).filter((r) => r.status === "reported").length;
  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-12">
      <PageHeader title="Recenzije" text={reported ? `Prijavljenih: ${reported}. Pregledajte ih i odlučite da li ostaju.` : "Sve recenzije sa stranica firmi."} />
      {error && <Notice tone="error">{error}</Notice>}
      {reviews === null && <p className="text-sm text-slate-500">Učitavanje...</p>}
      {reviews?.length === 0 && <p className="text-sm text-slate-500">Još nema recenzija.</p>}
      {reviews?.map((r) => (
        <article key={r.id} className={`${cardCls} p-4 ${r.status === "hidden" ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">{r.businesses?.name || "Firma"}</span>
            <span className="text-xs text-slate-500">· {r.author_name} · {fmt(r.created_at)}</span>
            <span className="text-sm text-amber-400">{"★".repeat(r.rating)}<span className="text-gray-600">{"★".repeat(5 - r.rating)}</span></span>
            {r.status === "reported" && <Badge tone="amber">Prijavljeno</Badge>}
            {r.status === "hidden" && <Badge tone="gray">Sakriveno</Badge>}
          </div>
          {r.comment && <p className="mt-2 whitespace-pre-line text-sm text-slate-300">{r.comment}</p>}
          {r.report_reason && <p className="mt-2 text-xs text-amber-200">Razlog prijave: {r.report_reason}</p>}
          {r.owner_reply && <p className="mt-2 text-xs text-slate-400">Odgovor firme: {r.owner_reply}</p>}
          <div className="mt-3 flex gap-2">
            {r.status !== "hidden" ? (
              <button type="button" disabled={busy === r.id} onClick={() => void setStatus(r.id, "hidden")} className={btnGhost}>Sakrij</button>
            ) : null}
            {r.status !== "visible" ? (
              <button type="button" disabled={busy === r.id} onClick={() => void setStatus(r.id, "visible")} className={btnGhost}>{r.status === "reported" ? "Ostavi (odbij prijavu)" : "Vrati"}</button>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  );
}
