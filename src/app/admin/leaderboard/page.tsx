import type { Metadata } from "next";
import { Download } from "lucide-react";

import { ActionForm, Submit } from "@/components/common/action-form";
import { Field } from "@/components/common/bits";
import { LeaderboardView } from "@/components/common/leaderboard-view";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { TeamMember } from "@/types/database";

import { adjustPoints } from "./actions";

export const metadata: Metadata = { title: "Leaderboard" };

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ period?: string; campaign?: string; view?: string }> }) {
  const ctx = await orgContext("admin");
  const search = await searchParams;
  const canAdjust = can(ctx.role, "organisation.manage");
  const canExport = can(ctx.role, "submissions.review");

  let members: TeamMember[] = [];
  let campaigns: { id: string; title: string }[] = [];
  if (canAdjust) {
    const supabase = await createClient();
    const [{ data: team }, { data: camps }] = await Promise.all([
      supabase.rpc("get_team", { p_org: ctx.orgId }),
      supabase.from("campaigns").select("id, title").eq("organisation_id", ctx.orgId).neq("status", "draft").order("starts_at", { ascending: false }),
    ]);
    members = ((team ?? []) as TeamMember[]).filter((m) => m.status === "active" && m.user_id !== ctx.userId);
    campaigns = (camps ?? []) as { id: string; title: string }[];
  }
  const exportQuery = new URLSearchParams();
  if (search.period) exportQuery.set("period", search.period);
  if (search.campaign) exportQuery.set("campaign", search.campaign);

  return (
    <>
      <PageHeader
        title="Leaderboard"
        description="Ranked by points from approved submissions."
        actions={
          canExport ? (
            <Button asChild variant="outline" size="sm">
              <a download href={`/admin/export/leaderboard?${exportQuery}`}><Download aria-hidden /> Export CSV</a>
            </Button>
          ) : null
        }
      />
      <LeaderboardView orgId={ctx.orgId} basePath="/admin/leaderboard" search={search} />

      {canAdjust ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Adjust points</CardTitle>
            <CardDescription>
              For corrections or bonuses. Adjustments are added to the ledger (never overwritten), the member is notified, and the change is audited.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={adjustPoints} resetOnSuccess className="grid gap-4 @2xl:grid-cols-[1fr_8rem_1fr] @2xl:items-end">
              <Field label="Team member" name="user">
                <NativeSelect id="user" name="user" required options={members.map((m) => ({ value: m.user_id, label: `${m.full_name || m.email} (${m.total_points} pts)` }))} placeholder="Choose…" />
              </Field>
              <Field label="Points (+/−)" name="points" type="number" min={-10000} max={10000} required placeholder="e.g. 10 or -5" />
              <Field label="Campaign (optional)" name="campaign">
                <NativeSelect id="campaign" name="campaign" options={campaigns.map((c) => ({ value: c.id, label: c.title }))} placeholder="No campaign" />
              </Field>
              <Field label="Reason" name="reason" required minLength={3} maxLength={300} placeholder="Why this adjustment is being made" className="@2xl:col-span-2" />
              <div><Submit>Apply adjustment</Submit></div>
            </ActionForm>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
