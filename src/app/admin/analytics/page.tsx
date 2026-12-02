import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Coins, Download, GitCompare, Megaphone, MousePointerClick, Sparkles, Users } from "lucide-react";

import { CampaignBadge, EmptyState, StatTile, Table, Td, Th } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { estimateImpact, formatCompact } from "@/lib/engagement/impact";
import { ACTIVITY_LABELS, PLATFORM_LABELS, formatMoney, formatMoneyExact } from "@/lib/labels";
import { can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Campaign, CampaignStatus, EngagementActivity, SocialPlatform } from "@/types/database";

export const metadata: Metadata = { title: "Analytics" };

type Analytics = {
  employees: number; participants: number; submissions: number; ai_matched: number; approved: number;
  rejected: number; pending: number; points: number; campaigns: number; active_campaigns: number; completed_campaigns: number;
};
type DeptRow = { department_id: string; department: string; members: number; participants: number; points: number; verified: number };
type SubRow = { campaign_id: string; user_id: string; status: string; platform: SocialPlatform; activity: EngagementActivity; points_awarded: number };

const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : "—");

export default async function AnalyticsPage() {
  const ctx = await orgContext("admin", "submissions.review");
  const supabase = await createClient();
  const [{ data: totals }, { data: depts }, { data: campaigns }, { data: subs }, { data: clickData }, { data: clickUsers }] = await Promise.all([
    supabase.rpc("get_org_analytics", { p_org: ctx.orgId }),
    supabase.rpc("get_department_leaderboard", { p_org: ctx.orgId }),
    supabase.from("campaigns").select("id, title, status, starts_at, ends_at").eq("organisation_id", ctx.orgId).neq("status", "draft").order("starts_at", { ascending: false }),
    supabase.from("submissions").select("campaign_id, user_id, status, platform, activity, points_awarded").eq("organisation_id", ctx.orgId).limit(20000),
    supabase.rpc("get_click_stats", { p_org: ctx.orgId }),
    supabase.from("post_clicks").select("user_id").eq("organisation_id", ctx.orgId).limit(50000),
  ]);
  const { data: orgRow } = await supabase.from("organisations").select("avg_audience, cpm, cpc, reward_currency").eq("id", ctx.orgId).single();
  const impactOrg = (orgRow ?? { avg_audience: 300, cpm: 5, cpc: 0.5, reward_currency: "USD" }) as { avg_audience: number; cpm: number; cpc: number; reward_currency: string };
  type ClickRow = { post_id: string; campaign_id: string; platform: SocialPlatform; title: string | null; url: string; clicks: number; clickers: number };
  const clickRows = (clickData ?? []) as ClickRow[];
  const totalClicks = clickRows.reduce((a, r) => a + Number(r.clicks), 0);
  const uniqueClickers = new Set(((clickUsers ?? []) as { user_id: string }[]).map((r) => r.user_id)).size;
  const clicksByCampaign = new Map<string, number>();
  for (const r of clickRows) clicksByCampaign.set(r.campaign_id, (clicksByCampaign.get(r.campaign_id) ?? 0) + Number(r.clicks));
  const a = (totals ?? {}) as Partial<Analytics>;
  const n = (k: keyof Analytics) => Number(a[k] ?? 0);
  const rows = (subs ?? []) as SubRow[];
  const deptRows = (depts ?? []) as DeptRow[];

  const perCampaign = new Map<string, { subs: number; approved: number; people: Set<string>; points: number }>();
  const byPlatform = new Map<string, number>();
  const byActivity = new Map<string, number>();
  for (const s of rows) {
    const c = perCampaign.get(s.campaign_id) ?? { subs: 0, approved: 0, people: new Set<string>(), points: 0 };
    c.subs++;
    c.people.add(s.user_id);
    if (s.status === "approved") {
      c.approved++;
      c.points += s.points_awarded;
      byPlatform.set(s.platform, (byPlatform.get(s.platform) ?? 0) + 1);
      byActivity.set(s.activity, (byActivity.get(s.activity) ?? 0) + 1);
    }
    perCampaign.set(s.campaign_id, c);
  }
  const impact = estimateImpact({
    activities: Object.fromEntries(byActivity) as Partial<Record<EngagementActivity, number>>,
    clicks: totalClicks,
    avgAudience: impactOrg.avg_audience,
    cpm: impactOrg.cpm,
    cpc: impactOrg.cpc,
  });
  const maxPlatform = Math.max(1, ...byPlatform.values());
  const maxActivity = Math.max(1, ...byActivity.values());
  const exportsAllowed = can(ctx.role, "organisation.manage");
  const campaignTitles = new Map(((campaigns ?? []) as { id: string; title: string }[]).map((c) => [c.id, c.title]));

  return (
    <>
      <PageHeader
        title="Analytics"
        description="How your team is taking part across campaigns."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/admin/analytics/compare"><GitCompare aria-hidden /> Compare campaigns</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a download href="/admin/export/submissions"><Download aria-hidden /> Submissions CSV</a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a download href="/admin/export/clicks"><Download aria-hidden /> Clicks CSV</a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a download href="/admin/export/leaderboard"><Download aria-hidden /> Leaderboard CSV</a>
            </Button>
            {exportsAllowed ? (
              <Button asChild variant="outline" size="sm">
                <a download href="/admin/export/points"><Download aria-hidden /> Points ledger CSV</a>
              </Button>
            ) : null}
          </div>
        }
      />

      <Card className="bg-brand-navy mb-6 border-0 text-white">
        <CardContent className="grid gap-5 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)] @2xl:items-center">
          <div>
            <p className="text-xs font-semibold tracking-widest text-white/60 uppercase">Estimated reach</p>
            <p className="font-display mt-1 text-4xl font-bold">{formatCompact(impact.reach)}</p>
            <p className="text-sm text-white/70">people saw your content through your team</p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-widest text-white/60 uppercase">Equivalent ad spend</p>
            <p className="font-display text-brand-orange mt-1 text-4xl font-bold">{formatMoney(impact.adValue, impactOrg.reward_currency)}</p>
            <p className="text-sm text-white/70">what the same reach and clicks would cost as ads</p>
          </div>
          <p className="flex gap-2 text-xs text-white/60">
            <Megaphone className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Based on {impactOrg.avg_audience.toLocaleString()} followers per person, {formatMoneyExact(Number(impactOrg.cpm), impactOrg.reward_currency)} per 1,000 views and{" "}
              {formatMoneyExact(Number(impactOrg.cpc), impactOrg.reward_currency)} per click. Shares count fully, comments and likes partly.{" "}
              {exportsAllowed ? (
                <Link href="/admin/settings#impact" className="text-white underline">
                  Adjust the assumptions
                </Link>
              ) : null}
            </span>
          </p>
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatTile label="Link clicks" value={totalClicks.toLocaleString()} hint={`${uniqueClickers} people opened campaign posts`} icon={MousePointerClick} tone="blue" />
        <StatTile label="Participation rate" value={pct(n("participants"), n("employees"))} hint={`${n("participants")} of ${n("employees")} members have submitted`} icon={Users} tone="blue" />
        <StatTile label="Approved submissions" value={n("approved")} hint={`${pct(n("approved"), n("submissions"))} of ${n("submissions")} submitted`} icon={BadgeCheck} tone="green" />
        <StatTile label="AI matched" value={n("ai_matched")} hint={`${n("pending")} waiting · ${n("rejected")} rejected`} icon={Sparkles} tone="orange" />
        <StatTile label="Points awarded" value={n("points").toLocaleString()} hint={`${n("active_campaigns")} active · ${n("completed_campaigns")} completed campaigns`} icon={Coins} />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Approved by platform</CardTitle>
          </CardHeader>
          <CardContent>
            <Bars items={[...byPlatform.entries()].map(([k, v]) => ({ label: PLATFORM_LABELS[k as SocialPlatform] ?? k, value: v }))} max={maxPlatform} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Approved by activity</CardTitle>
          </CardHeader>
          <CardContent>
            <Bars items={[...byActivity.entries()].map(([k, v]) => ({ label: ACTIVITY_LABELS[k as EngagementActivity] ?? k, value: v }))} max={maxActivity} />
          </CardContent>
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Post link clicks</CardTitle>
          <CardDescription>How many times each post was opened from EngageCore, and by how many people.</CardDescription>
        </CardHeader>
        <CardContent>
          {clickRows.length === 0 ? (
            <p className="text-muted-foreground text-sm">No posts yet.</p>
          ) : (
            <Table minWidth={560}>
              <thead>
                <tr><Th>Post</Th><Th>Campaign</Th><Th className="text-right">Clicks</Th><Th className="text-right">People</Th></tr>
              </thead>
              <tbody>
                {clickRows.slice(0, 15).map((r) => (
                  <tr key={r.post_id}>
                    <Td>
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
                        {PLATFORM_LABELS[r.platform]}{r.title ? ` · ${r.title}` : ""}
                      </a>
                    </Td>
                    <Td className="text-muted-foreground">{campaignTitles.get(r.campaign_id) ?? "Draft campaign"}</Td>
                    <Td className="text-right font-semibold">{Number(r.clicks).toLocaleString()}</Td>
                    <Td className="text-right">{Number(r.clickers)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Departments</CardTitle>
          <CardDescription>Points and verified activities per department.</CardDescription>
        </CardHeader>
        <CardContent>
          {deptRows.length === 0 ? (
            <p className="text-muted-foreground text-sm">Add departments on the Team page to compare them here.</p>
          ) : (
            <Table minWidth={560}>
              <thead>
                <tr><Th>Department</Th><Th>Members</Th><Th>Taking part</Th><Th>Verified</Th><Th className="text-right">Points</Th></tr>
              </thead>
              <tbody>
                {deptRows.map((d) => (
                  <tr key={d.department_id}>
                    <Td className="font-medium">{d.department}</Td>
                    <Td>{d.members}</Td>
                    <Td>{d.participants} <span className="text-muted-foreground">({pct(Number(d.participants), Number(d.members))})</span></Td>
                    <Td>{d.verified}</Td>
                    <Td className="text-right font-semibold">{Number(d.points).toLocaleString()}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Campaigns</CardTitle>
          <CardDescription>Published campaigns, newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          {!campaigns || campaigns.length === 0 ? (
            <EmptyState title="No published campaigns yet" body="Publish a campaign to start seeing results here." />
          ) : (
            <Table minWidth={720}>
              <thead>
                <tr><Th>Campaign</Th><Th>Status</Th><Th>Clicks</Th><Th>Participants</Th><Th>Submissions</Th><Th>Approval rate</Th><Th className="text-right">Points</Th><Th /></tr>
              </thead>
              <tbody>
                {(campaigns as Pick<Campaign, "id" | "title" | "status">[]).map((c) => {
                  const s = perCampaign.get(c.id);
                  return (
                    <tr key={c.id}>
                      <Td className="font-medium"><a href={`/admin/campaigns/${c.id}`} className="hover:underline">{c.title}</a></Td>
                      <Td><CampaignBadge status={c.status as CampaignStatus} /></Td>
                      <Td>{(clicksByCampaign.get(c.id) ?? 0).toLocaleString()}</Td>
                      <Td>{s?.people.size ?? 0}</Td>
                      <Td>{s?.subs ?? 0}</Td>
                      <Td>{pct(s?.approved ?? 0, s?.subs ?? 0)}</Td>
                      <Td className="text-right font-semibold">{(s?.points ?? 0).toLocaleString()}</Td>
                      <Td className="text-right">
                        <a download href={`/admin/export/submissions?campaign=${c.id}`} className="text-primary text-xs font-medium hover:underline">CSV</a>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Bars({ items, max }: { items: { label: string; value: number }[]; max: number }) {
  if (items.length === 0) return <p className="text-muted-foreground text-sm">No approved submissions yet.</p>;
  return (
    <ul className="grid gap-3">
      {items.sort((x, y) => y.value - x.value).map((i) => (
        <li key={i.label} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3 text-sm">
          <span className="truncate">{i.label}</span>
          <span className="bg-muted h-2.5 overflow-hidden rounded-full">
            <span className="bg-primary block h-full rounded-full" style={{ width: `${(i.value / max) * 100}%` }} />
          </span>
          <span className="text-right font-medium tabular-nums">{i.value}</span>
        </li>
      ))}
    </ul>
  );
}
