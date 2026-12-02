import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { PeriodReport } from "@/types/database";

export type ImpactSettings = { avg_audience: number; cpm: number; cpc: number; reward_currency: string };

export async function impactSettings(orgId: string): Promise<ImpactSettings> {
  const supabase = await createClient();
  const { data } = await supabase.from("organisations").select("avg_audience, cpm, cpc, reward_currency").eq("id", orgId).single();
  return (data ?? { avg_audience: 300, cpm: 5, cpc: 0.5, reward_currency: "USD" }) as ImpactSettings;
}

export async function loadReport(orgId: string, from: Date, to: Date, campaignId?: string | null): Promise<PeriodReport | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_period_report", {
    p_org: orgId,
    p_from: from.toISOString(),
    p_to: to.toISOString(),
    p_campaign: campaignId ?? null,
  });
  if (error) return null;
  return data as PeriodReport;
}
