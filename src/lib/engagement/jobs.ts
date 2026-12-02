import "server-only";

import { estimateImpact, formatCompact } from "@/lib/engagement/impact";
import { notifyOrgChannels } from "@/lib/engagement/integrations";
import { publicEnv } from "@/lib/env";
import { formatMoney } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import type { PeriodReport } from "@/types/database";

type Closed = { campaign_id: string; organisation_id?: string; title: string; winners: number };

export async function announceClosed(orgId: string, rows: Closed[]) {
  for (const r of rows) {
    await notifyOrgChannels(orgId, {
      title: `${r.title} has ended`,
      text: r.winners > 0 ? `${r.winners} winner${r.winners === 1 ? "" : "s"} announced. Congratulations!` : "Thanks to everyone who took part.",
      path: "/employee/wall",
    });
  }
}

/**
 * Catches up the organisation's due work (closing ended campaigns, reminders) when an admin opens the
 * dashboard, so nothing depends on the daily scheduler alone. Safe to call repeatedly.
 */
export async function catchUpOrgJobs(orgId: string) {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("run_org_jobs", { p_org: orgId });
    const rows = (data ?? []) as Closed[];
    if (rows.length) await announceClosed(orgId, rows);
  } catch {
    // never block the page
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function reportSummary(r: PeriodReport, org: { avg_audience: number; cpm: number; cpc: number; reward_currency: string }) {
  const impact = estimateImpact({ activities: r.activities, clicks: r.clicks, avgAudience: org.avg_audience, cpm: org.cpm, cpc: org.cpc });
  return { impact, line: `${r.approved} approved actions, ${r.clicks} link clicks, about ${formatCompact(impact.reach)} people reached (worth about ${formatMoney(impact.adValue, org.reward_currency)} in ads).` };
}

export function reportEmailHtml(r: PeriodReport, summary: string): string {
  const site = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const top = r.top_members.map((m, i) => `<li>${i + 1}. ${esc(m.name || "Someone")} · ${m.points} pts</li>`).join("");
  return `<div style="font-family:Arial,sans-serif;color:#0b1b33;max-width:560px">
<h2 style="margin:0 0 8px">${esc(r.organisation)}: your week on EngageCore</h2>
<p>${esc(summary)}</p>
<p>${r.participants} people took part and ${r.new_members} joined.</p>
${top ? `<p><strong>Top performers</strong></p><ol style="padding-left:18px;margin:0">${top}</ol>` : ""}
<p style="margin-top:20px"><a href="${site}/admin/reports" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Open the full report</a></p>
</div>`;
}

/** Sends email through Resend when RESEND_API_KEY and REPORT_FROM_EMAIL are set (needs a verified domain). */
export async function sendEmail(to: string[], subject: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.REPORT_FROM_EMAIL;
  if (!key || !from || !to.length) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
