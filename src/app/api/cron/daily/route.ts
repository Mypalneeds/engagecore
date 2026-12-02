import { NextResponse, type NextRequest } from "next/server";

import { announceClosed, reportEmailHtml, reportSummary, sendEmail } from "@/lib/engagement/jobs";
import { notifyOrgChannels } from "@/lib/engagement/integrations";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PeriodReport } from "@/types/database";

export const dynamic = "force-dynamic";

/**
 * Daily scheduler (Vercel Cron, see vercel.json): closes ended campaigns, announces winners, sends
 * reminders, and on Mondays sends last week's report. Vercel sends CRON_SECRET as a bearer token.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured" }, { status: 500 });

  const { data, error } = await admin.rpc("run_daily_jobs");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const result = data as { closed: { campaign_id: string; organisation_id: string; title: string; winners: number }[]; reminders: number };
  const byOrg = new Map<string, typeof result.closed>();
  for (const c of result.closed) byOrg.set(c.organisation_id, [...(byOrg.get(c.organisation_id) ?? []), c]);
  for (const [org, rows] of byOrg) await announceClosed(org, rows);

  let reports = 0;
  let emails = 0;
  const forceWeekly = request.nextUrl.searchParams.get("weekly") === "1";
  if (new Date().getUTCDay() === 1 || forceWeekly) {
    await admin.rpc("notify_weekly_reports");
    const { data: digests } = await admin.rpc("weekly_digests");
    for (const d of (digests ?? []) as { organisation_id: string; report: PeriodReport; recipients: { email: string }[] }[]) {
      const { data: org } = await admin.from("organisations").select("avg_audience, cpm, cpc, reward_currency").eq("id", d.organisation_id).single();
      if (!org) continue;
      const { line } = reportSummary(d.report, org as { avg_audience: number; cpm: number; cpc: number; reward_currency: string });
      reports++;
      await notifyOrgChannels(d.organisation_id, { title: "Last week on EngageCore", text: line, path: "/admin/reports" });
      const to = d.recipients.map((r) => r.email).filter(Boolean);
      if (await sendEmail(to, `${d.report.organisation}: your weekly EngageCore report`, reportEmailHtml(d.report, line))) emails++;
    }
  }

  return NextResponse.json({ closed: result.closed.length, reminders: result.reminders, reports, emails });
}
