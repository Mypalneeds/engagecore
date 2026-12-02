import type { Metadata } from "next";

import { Table, Td, Th } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { estimateImpact, formatCompact } from "@/lib/engagement/impact";
import { impactSettings, loadReport } from "@/lib/engagement/report-load";
import { formatDate, formatMoney } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { PeriodReport } from "@/types/database";

export const metadata: Metadata = { title: "Compare campaigns" };

type Camp = { id: string; title: string; starts_at: string; ends_at: string; created_at: string; status: string };

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const ctx = await orgContext("admin", "submissions.review");
  const supabase = await createClient();
  const { data } = await supabase
    .from("campaigns")
    .select("id, title, starts_at, ends_at, created_at, status")
    .eq("organisation_id", ctx.orgId)
    .neq("status", "draft")
    .order("starts_at", { ascending: false });
  const campaigns = (data ?? []) as Camp[];
  const sp = await searchParams;
  const pick = (id: string | undefined, fallback: number) => campaigns.find((c) => c.id === id) ?? campaigns[fallback];
  const chosen = [pick(sp.a, 0), pick(sp.b, 1)].filter((c): c is Camp => Boolean(c));
  const settings = await impactSettings(ctx.orgId);

  const now = Date.now();
  const reports = await Promise.all(
    chosen.map(async (c) => {
      const from = new Date(Math.max(new Date(c.created_at).getTime(), now - 399 * 864e5));
      const r = await loadReport(ctx.orgId, from, new Date(now + 864e5), c.id);
      return { c, r };
    }),
  );

  const rows: { label: string; value: (r: PeriodReport, c: Camp) => string | number }[] = [
    { label: "Dates", value: (_r, c) => `${formatDate(c.starts_at)} – ${formatDate(c.ends_at)}` },
    { label: "People taking part", value: (r) => r.participants },
    { label: "Submissions", value: (r) => r.submissions },
    { label: "Approved", value: (r) => r.approved },
    { label: "Approval rate", value: (r) => (r.submissions ? `${Math.round((r.approved / r.submissions) * 100)}%` : "—") },
    { label: "Approved per day", value: (r, c) => (r.approved / Math.max(1, Math.round((new Date(c.ends_at).getTime() - new Date(c.starts_at).getTime()) / 864e5))).toFixed(1) },
    { label: "Link clicks", value: (r) => r.clicks },
    { label: "Points awarded", value: (r) => Number(r.points).toLocaleString() },
    {
      label: "Estimated reach",
      value: (r) => formatCompact(estimateImpact({ activities: r.activities, clicks: r.clicks, avgAudience: settings.avg_audience, cpm: settings.cpm, cpc: settings.cpc }).reach),
    },
    {
      label: "Equivalent ad spend",
      value: (r) =>
        formatMoney(estimateImpact({ activities: r.activities, clicks: r.clicks, avgAudience: settings.avg_audience, cpm: settings.cpm, cpc: settings.cpc }).adValue, settings.reward_currency),
    },
    { label: "Top performer", value: (r) => (r.top_members[0] ? `${r.top_members[0].name} (${r.top_members[0].points})` : "—") },
  ];
  const options = campaigns.map((c) => ({ value: c.id, label: c.title }));

  return (
    <>
      <PageHeader back={{ href: "/admin/analytics", label: "Analytics" }} title="Compare campaigns" description="See side by side which campaign worked better." />
      {campaigns.length < 2 ? (
        <p className="text-muted-foreground text-sm">You need at least two published campaigns to compare.</p>
      ) : (
        <>
          <Card className="mb-6">
            <CardContent>
              <form className="grid gap-3 @xl:grid-cols-[1fr_1fr_auto] @xl:items-end">
                <label className="grid gap-1 text-sm font-medium">
                  Campaign A
                  <NativeSelect name="a" options={options} defaultValue={chosen[0]?.id} />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Campaign B
                  <NativeSelect name="b" options={options} defaultValue={chosen[1]?.id} />
                </label>
                <Button type="submit">Compare</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Table minWidth={520}>
                <thead>
                  <tr>
                    <Th />
                    {reports.map(({ c }) => (
                      <Th key={c.id}>{c.title}</Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label}>
                      <Td className="text-muted-foreground">{row.label}</Td>
                      {reports.map(({ c, r }) => (
                        <Td key={c.id} className="font-medium">
                          {r ? row.value(r, c) : "—"}
                        </Td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
