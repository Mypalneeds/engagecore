import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";

import { ActionForm, Submit } from "@/components/common/action-form";
import { CampaignBadge, EmptyState } from "@/components/common/bits";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isoToZonedDay } from "@/lib/dates";
import { CAMPAIGN_TYPE_LABELS, formatDate } from "@/lib/labels";
import { can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Campaign, Department } from "@/types/database";

import { createCampaign } from "./actions";
import { CampaignFields } from "./campaign-fields";

export const metadata: Metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  const ctx = await orgContext("admin");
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
  const inAMonth = isoToZonedDay(new Date(Date.now() + 30 * 864e5).toISOString(), tz);

  return (
    <>
      <PageHeader title="Campaigns" description="Group social posts into challenges with points. Employees see active campaigns." />

      {manage ? (
        <details className="group mb-6" open={campaigns.length === 0}>
          <summary className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold">
            <Plus className="size-4" /> New campaign
          </summary>
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>New campaign</CardTitle>
              <CardDescription>It starts as a draft. Add posts and challenges, then publish.</CardDescription>
            </CardHeader>
            <CardContent>
              <ActionForm action={createCampaign} className="grid gap-4">
                <CampaignFields departments={(depts ?? []) as Department[]} startsOn={today} endsOn={inAMonth} />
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
              <Card className="hover:border-primary/40 gap-0 py-4 transition-colors">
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
