"use client";

import { createContext, useContext } from "react";
import { normalizeSchedule, type Schedule } from "../../../utils/schedule";

export type DashboardBusiness = {
  id: string;
  slug: string;
  name: string;
  category: string;
  city: string;
  address: string;
  phone: string;
  owner_email: string;
  work_start: string;
  work_end: string;
  work_days: string[];
  google_review_url: string;
  rebook_weeks: number | null;
  closed_dates: string[];
  schedule: Schedule | null;
  logo_url: string;
  plan: "starter" | "pro";
  auto_confirm: boolean;
  jobs_mode: "on" | "off" | null;
  jobs_enabled: boolean;
  created_at: string;
};

export type BusinessContextValue = {
  business: DashboardBusiness;
  ownerName: string;
  setOwnerName: (name: string) => void;
  refresh: () => Promise<void>;
};

export const BusinessContext = createContext<BusinessContextValue | null>(null);

export function useBusiness() {
  const value = useContext(BusinessContext);
  if (!value) throw new Error("useBusiness mora biti unutar dashboard layouta.");
  return value;
}

export function normalizeBusiness(b: Record<string, unknown> | null | undefined): DashboardBusiness {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    id: str(b?.id),
    slug: str(b?.slug),
    name: str(b?.name),
    category: str(b?.category),
    city: str(b?.city),
    address: str(b?.address),
    phone: str(b?.phone),
    owner_email: str(b?.owner_email),
    work_start: str(b?.work_start),
    work_end: str(b?.work_end),
    work_days: Array.isArray(b?.work_days) ? (b!.work_days as unknown[]).filter((d): d is string => typeof d === "string") : [],
    google_review_url: str(b?.google_review_url),
    rebook_weeks: typeof b?.rebook_weeks === "number" ? b.rebook_weeks : null,
    closed_dates: Array.isArray(b?.closed_dates) ? (b!.closed_dates as unknown[]).filter((d): d is string => typeof d === "string") : [],
    schedule: normalizeSchedule(b?.schedule),
    logo_url: str(b?.logo_url),
    plan: b?.plan === "starter" ? "starter" : "pro",
    auto_confirm: b?.auto_confirm !== false,
    jobs_mode: b?.jobs_mode === "on" || b?.jobs_mode === "off" ? b.jobs_mode : null,
    jobs_enabled: b?.jobs_enabled === true,
    created_at: str(b?.created_at),
  };
}
