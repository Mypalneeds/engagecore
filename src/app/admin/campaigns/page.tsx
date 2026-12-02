import type { Metadata } from "next";
import Link from "next/link";
import { Briefcase, CalendarDays, CalendarRange, ChevronRight, HeartHandshake, LayoutTemplate, Plus, Rocket, type LucideIcon } from "lucide-react";

import { ActionForm, Submit } from "@/components/common/action-form";
import { CampaignBadge, EmptyState } from "@/components/common/bits";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isoToZonedDay } from "@/lib/dates";
import { CAMPAIGN_TEMPLATES, templateByKey } from "@/lib/engagement/templates";
import { ACTIVITY_LABELS, CAMPAIGN_TYPE_LABELS, formatDate } from "@/lib/labels";
import { can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { catchUpOrgJobs } from "@/lib/engagement/jobs";
import { createClient } from "@/lib/supabase/server";
import type { Campaign, Department } from "@/types/database";

import { createCampaign } from "./actions";
import { AIWriter } from "./ai-writer";
import { CampaignFields } from "./campaign-fields";

export const metadata: Metadata = { title: "Campaigns" };

/** Each template gets its own colour and icon so they're easy to tell apart at a glance. */
const TEMPLATE_LOOK: Record<string, { icon: LucideIcon; card: string; chip: string }> = {
  "product-launch": { icon: Rocket, card: "bg-secondary border-blue-200", chip: "bg-primary text-white" },
  hiring: { icon: Briefcase, card: "bg-success-soft border-green-200", chip: "bg-success text-white" },
  event: { icon: CalendarDays, card: "bg-highlight-soft border-orange-200", chip: "bg-highlight text-white" },
  csr: { icon: HeartHandshake, card: "bg-warning-soft border-amber-200", chip: "bg-warning text-white" },
  monthly: { icon: CalendarRange, card: "bg-slate-100 border-slate-300", chip: "bg-brand-navy text-white" },
};

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const template = templateByKey((await searchParams).template);
  const ctx = await orgContext("admin");
  await catchUpOrgJobs(ctx.orgId);
  const supabase = await createClient();
  const [{ data }, { data: depts }, { data: org }] = await Promise.all([
    supabase
      .from("campaigns")
      .select("*, challenges(count), submissions(count)")
      .eq("organisation_id", ctx.orgId)
      .order("created_at", { ascending: false }),
    supabase.from("departments").select("*").eq("organisation_id", ctx.orgId).order("name"),
    supabase.from("organisations").select("time_zone").eq("id", ctx.orgId).single(),
  ]);
  type Row = Campaign & { challenges: { count: number }[]; submissions: { count: number }[] };
  const campaigns = (data ?? []) as Row[];
  const manage = can(ctx.role, "campaigns.manage");
  const tz = (org?.time_zone as string) || "Africa/Lagos";
  const today = isoToZonedDay(new Date().toISOString(), tz);
  const inAMonth = isoToZonedDay(new Date(Date.now() + (template?.days ?? 30) * 864e5).toISOString(), tz);
  const prefill = template
    ? ({ title: template.title, description: template.description, rules: template.rules, campaign_type: template.type, department_ids: [] } as unknown as Campaign)
    : undefined;

  return (
    <>
      <PageHeader title="Campaigns" description="Group social posts into challenges with points. Employees see active campaigns." />

      {manage ? (
        <details className="group mb-6" open={campaigns.length === 0 || Boolean(template)}>
          <summary className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold">
            <Plus className="size-4" /> New campaign
          </summary>
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>New campaign</CardTitle>
              <CardDescription>It starts as a draft. Add posts and challenges, then publish.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="grid gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <LayoutTemplate className="text-primary size-4" aria-hidden /> Start from a template
                </p>
                <div className="grid gap-2 @md:grid-cols-2 @2xl:grid-cols-3">
                  {CAMPAIGN_TEMPLATES.map((t) => {
                    const look = TEMPLATE_LOOK[t.key] ?? TEMPLATE_LOOK.monthly;
                    const Icon = look.icon;
                    const selected = template?.key === t.key;
                    return (
                      <Link
                        key={t.key}
                        href={selected ? "/admin/campaigns" : `/admin/campaigns?template=${t.key}`}
                        scroll={false}
                        className={`flex gap-3 rounded-xl border p-3 text-sm transition hover:-translate-y-0.5 hover:shadow-md ${look.card} ${selected ? "ring-primary ring-2 ring-offset-2" : ""}`}
                      >
                        <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${look.chip}`} aria-hidden>
                          <Icon className="size-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{t.name}</span>
                          <span className="text-muted-foreground mt-0.5 block text-xs">{t.summary}</span>
                          <span className="text-foreground/70 mt-1.5 block text-xs font-medium">
                            {t.plan.map((p) => `${ACTIVITY_LABELS[p.activity]} ${p.points}`).join(" · ")} pts · {t.days} days
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
                {template ? (
                  <p className="text-muted-foreground text-xs">
                    Using <span className="text-foreground font-medium">{template.name}</span>: every post you add gets these challenges automatically,
                    {template.captions.length ? ` ${template.captions.length} caption${template.captions.length === 1 ? "" : "s"} and` : ""} a prize ladder are added for you.
                  </p>
                ) : null}
              </div>
              <ActionForm key={template?.key ?? "blank"} action={createCampaign} hidden={{ template: template?.key }} className="grid gap-4">
                <AIWriter />
                <input type="hidden" name="ai_captions" defaultValue="" />
                <CampaignFields departments={(depts ?? []) as Department[]} campaign={prefill} startsOn={today} endsOn={inAMonth} />
                <div>
                  <Submit pendingText="Creating…">Create draft</Submit>
                </div>
              </ActionForm>
            </CardContent>
          </Card>
        </details>
      ) : null}

      {campaigns.length === 0 ? (
        <EmptyState title="No campaigns yet" body={manage ? "Create your first campaign above." : "Campaigns created by your team will appear here."} />
      ) : (
        <div className="grid gap-3">
          {campaigns.map((c) => (
            <Link key={c.id} href={`/admin/campaigns/${c.id}`} className="block">
              <Card className={`hover:border-primary/40 gap-0 border-l-4 py-4 transition-colors ${c.status === "active" ? "border-l-success" : c.status === "draft" ? "border-l-slate-300" : c.status === "paused" ? "border-l-warning" : c.status === "completed" ? "border-l-primary" : "border-l-destructive"}`}>
                <CardContent className="flex items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display truncate font-semibold">{c.title}</p>
                      <CampaignBadge status={c.status} />
                      {c.is_public ? <Badge variant="outline">Public</Badge> : null}
                    </div>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {CAMPAIGN_TYPE_LABELS[c.campaign_type]} · {formatDate(c.starts_at)} – {formatDate(c.ends_at)} ·{" "}
                      {c.challenges[0]?.count ?? 0} challenges · {c.submissions[0]?.count ?? 0} submissions
                    </p>
                  </div>
                  <ChevronRight className="text-muted-foreground size-5 shrink-0" />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
