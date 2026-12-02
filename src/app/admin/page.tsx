import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ClipboardCheck, FileText, Megaphone, Plus, Sparkles, Star, Users } from "lucide-react";

import { CampaignBadge, StatTile } from "@/components/common/bits";
import { QuickLinks } from "@/components/common/quick-links";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatDateTime } from "@/lib/labels";
import { ROLE_LABELS, can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { catchUpOrgJobs } from "@/lib/engagement/jobs";
import { createClient } from "@/lib/supabase/server";
import type { Campaign } from "@/types/database";

export const metadata: Metadata = { title: "Overview" };

const ACTION_LABELS: Record<string, string> = {
  "organisation.registered": "Organisation registered",
  "invitations.created": "Invitations created",
  "invitation.accepted": "Invitation accepted",
  "invitation.revoked": "Invitation revoked",
  "member.updated": "Member updated",
  "campaign.active": "Campaign published",
  "campaign.paused": "Campaign paused",
  "campaign.completed": "Campaign completed",
  "campaign.cancelled": "Campaign cancelled",
  "submission.approved": "Submission approved",
  "submission.rejected": "Submission rejected",
  "submission.resubmission_required": "Resubmission requested",
  "points.adjusted": "Points adjusted",
  "rewards.announced": "Winners announced",
  "reward.paid": "Reward marked paid",
  "social_account.registered": "Social account registered",
  "social_account.verified": "Social account verified",
  "social_account.rejected": "Social account rejected",
};

export default async function AdminOverviewPage() {
  const ctx = await orgContext("admin");
  await catchUpOrgJobs(ctx.orgId);
  const supabase = await createClient();
  const [statsRes, campaignsRes, auditRes, teamCount] = await Promise.all([
    supabase.rpc("get_org_analytics", { p_org: ctx.orgId }),
    supabase.from("campaigns").select("*").eq("organisation_id", ctx.orgId).in("status", ["draft", "active", "paused"]).order("created_at", { ascending: false }).limit(5),
    can(ctx.role, "organisation.manage")
      ? supabase.from("audit_logs").select("id, action, created_at").eq("organisation_id", ctx.orgId).order("created_at", { ascending: false }).limit(8)
      : Promise.resolve({ data: [] }),
    supabase.from("organisation_members").select("id", { count: "exact", head: true }).eq("organisation_id", ctx.orgId),
  ]);
  const s = (statsRes.data ?? {}) as Record<string, number>;
  const campaigns = (campaignsRes.data ?? []) as Campaign[];
  const audit = (auditRes.data ?? []) as { id: number; action: string; created_at: string }[];
  const firstName = ctx.profile?.full_name?.split(" ")[0];
  const participation = s.employees ? Math.round(((s.participants ?? 0) / s.employees) * 100) : 0;

  const steps = [
    { done: (teamCount.count ?? 0) > 1, label: "Invite your team", href: "/admin/team", show: can(ctx.role, "members.manage") },
    { done: (s.campaigns ?? 0) + campaigns.length > 0, label: "Create a campaign with posts and challenges", href: "/admin/campaigns", show: can(ctx.role, "campaigns.manage") },
    { done: (s.active_campaigns ?? 0) > 0, label: "Publish it so employees can take part", href: "/admin/campaigns", show: can(ctx.role, "campaigns.manage") },
    { done: (s.approved ?? 0) > 0, label: "Review submissions and award points", href: "/admin/submissions", show: true },
  ].filter((x) => x.show);
  const gettingStarted = steps.some((x) => !x.done);

  return (
    <>
      <PageHeader title={firstName ? `Welcome, ${firstName}` : "Welcome"} description={`${ctx.orgName} · ${ROLE_LABELS[ctx.role]}`} />

      {gettingStarted ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Get started</CardTitle>
            <CardDescription>Four steps to your first engagement campaign.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-2">
              {steps.map((x, i) => (
                <li key={x.label}>
                  <Link href={x.href} className="hover:bg-muted -mx-2 flex items-center gap-3 rounded-lg px-2 py-2">
                    <span className={x.done ? "bg-success flex size-6 items-center justify-center rounded-full text-white" : "bg-secondary text-primary flex size-6 items-center justify-center rounded-full text-xs font-bold"}>
                      {x.done ? <CheckCircle2 className="size-4" /> : i + 1}
                    </span>
                    <span className={x.done ? "text-muted-foreground line-through" : "font-medium"}>{x.label}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Active members" value={s.employees ?? 0} icon={Users} tone="blue" hint={`${participation}% have taken part`} />
        <StatTile label="Live campaigns" value={s.active_campaigns ?? 0} icon={Megaphone} tone="orange" />
        <StatTile label="Awaiting review" value={s.pending ?? 0} icon={ClipboardCheck} hint={`${s.ai_matched ?? 0} AI matched overall`} />
        <StatTile label="Points awarded" value={s.points ?? 0} icon={Star} tone="green" hint={`${s.approved ?? 0} approved submissions`} />
      </div>

      <QuickLinks
        items={[
          { href: "/admin/campaigns", label: "New campaign", hint: "Start from a template or AI", icon: Plus, tone: "blue" },
          { href: "/admin/submissions", label: "Review submissions", hint: `${s.pending ?? 0} waiting`, icon: ClipboardCheck, tone: "orange" },
          { href: "/admin/wall", label: "Shout-out wall", hint: "Celebrate your people", icon: Sparkles, tone: "green" },
          { href: "/admin/reports", label: "Weekly report", hint: "Reach, ad value, top people", icon: FileText, tone: "navy" },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Campaigns in progress</CardTitle>
          </CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <p className="text-muted-foreground text-sm">No open campaigns.</p>
            ) : (
              <ul className="divide-y">
                {campaigns.map((c) => (
                  <li key={c.id}>
                    <Link href={`/admin/campaigns/${c.id}`} className="hover:bg-muted -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.title}</p>
                        <p className="text-muted-foreground text-xs">Ends {formatDate(c.ends_at)}</p>
                      </div>
                      <CampaignBadge status={c.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {can(ctx.role, "campaigns.manage") ? (
              <Button asChild variant="outline" size="sm" className="mt-4">
                <Link href="/admin/campaigns">Manage campaigns</Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>

        {can(ctx.role, "organisation.manage") ? (
          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>From your organisation&apos;s audit log.</CardDescription>
            </CardHeader>
            <CardContent>
              {audit.length === 0 ? (
                <p className="text-muted-foreground text-sm">No activity yet.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {audit.map((e) => (
                    <li key={e.id} className="flex justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span className="font-medium">{ACTION_LABELS[e.action] ?? e.action}</span>
                      <span className="text-muted-foreground shrink-0">{formatDateTime(e.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </>
  );
}
