import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Coins, MousePointerClick, UserPlus, Users } from "lucide-react";

import { StatTile } from "@/components/common/bits";
import { PrintButton } from "@/components/common/print-button";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { estimateImpact, formatCompact } from "@/lib/engagement/impact";
import { impactSettings, loadReport } from "@/lib/engagement/report-load";
import { ACTIVITY_LABELS, formatDate, formatMoney } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { cn } from "@/lib/utils";
import type { EngagementActivity } from "@/types/database";

export const metadata: Metadata = { title: "Reports" };

const DAY = 864e5;
const PERIODS = [
  { key: "last-week", label: "Last week" },
  { key: "this-week", label: "This week so far" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
] as const;

function mondayUtc(d: Date) {
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}

function range(key: string): { from: Date; to: Date } {
  const now = new Date();
  const thisMonday = mondayUtc(now);
  switch (key) {
    case "this-week":
      return { from: thisMonday, to: now };
    case "30d":
      return { from: new Date(now.getTime() - 30 * DAY), to: now };
    case "90d":
      return { from: new Date(now.getTime() - 90 * DAY), to: now };
    default:
      return { from: new Date(thisMonday.getTime() - 7 * DAY), to: thisMonday };
  }
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const ctx = await orgContext("admin", "submissions.review");
  const requested = (await searchParams).period;
  const period = PERIODS.find((p) => p.key === requested)?.key ?? "last-week";
  const { from, to } = range(period);
  const [report, settings] = await Promise.all([loadReport(ctx.orgId, from, to), impactSettings(ctx.orgId)]);
  if (!report) return <PageHeader title="Reports" description="This report couldn't be loaded. Try again." />;
  const impact = estimateImpact({ activities: report.activities, clicks: report.clicks, avgAudience: settings.avg_audience, cpm: settings.cpm, cpc: settings.cpc });
  const activities = Object.entries(report.activities) as [EngagementActivity, number][];

  return (
    <>
      <PageHeader
        title={`${ctx.orgName} report`}
        description={`${formatDate(from.toISOString())} – ${formatDate(new Date(to.getTime() - 1).toISOString())}. Owners and admins also get last week's report every Monday.`}
        actions={<PrintButton />}
      />
      <nav className="mb-6 flex flex-wrap gap-2 print:hidden" aria-label="Report period">
        {PERIODS.map((p) => (
          <Link
            key={p.key}
            href={`/admin/reports?period=${p.key}`}
            className={cn("rounded-full border px-3 py-1.5 text-sm", p.key === period ? "bg-primary text-primary-foreground border-primary" : "bg-white hover:bg-muted")}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      <Card className="bg-brand-navy mb-6 border-0 text-white print:border print:bg-white print:text-black">
        <CardContent className="grid gap-4 @xl:grid-cols-2">
          <div>
            <p className="text-xs font-semibold tracking-widest uppercase opacity-60">Estimated reach</p>
            <p className="font-display mt-1 text-4xl font-bold">{formatCompact(impact.reach)}</p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-widest uppercase opacity-60">Equivalent ad spend</p>
            <p className="font-display text-brand-orange mt-1 text-4xl font-bold">{formatMoney(impact.adValue, settings.reward_currency)}</p>
          </div>
        </CardContent>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatTile label="Approved actions" value={report.approved} hint={`${report.submissions} submitted`} icon={BadgeCheck} tone="green" />
        <StatTile label="People taking part" value={report.participants} icon={Users} tone="blue" />
        <StatTile label="Link clicks" value={report.clicks} icon={MousePointerClick} tone="blue" />
        <StatTile label="Points awarded" value={Number(report.points).toLocaleString()} icon={Coins} tone="orange" />
        <StatTile label="New members" value={report.new_members} icon={UserPlus} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Top performers</CardTitle>
          </CardHeader>
          <CardContent>
            {report.top_members.length ? (
              <ol className="grid gap-2 text-sm">
                {report.top_members.map((m, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span>
                      {i + 1}. {m.name || "Unnamed"}
                    </span>
                    <span className="font-semibold">{m.points} pts</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted-foreground text-sm">No points in this period.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Top campaigns</CardTitle>
          </CardHeader>
          <CardContent>
            {report.top_campaigns.length ? (
              <ol className="grid gap-2 text-sm">
                {report.top_campaigns.map((c) => (
                  <li key={c.id} className="flex justify-between gap-3">
                    <Link href={`/admin/campaigns/${c.id}`} className="truncate hover:underline">
                      {c.title}
                    </Link>
                    <span className="shrink-0 font-semibold">{c.approved} approved</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted-foreground text-sm">No approved work in this period.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>What people did</CardTitle>
          </CardHeader>
          <CardContent>
            {activities.length ? (
              <ul className="grid gap-2 text-sm">
                {activities.sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    <span>{ACTIVITY_LABELS[k] ?? k}</span>
                    <span className="font-semibold">{v}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">Nothing approved yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
