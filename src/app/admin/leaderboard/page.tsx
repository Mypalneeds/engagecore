import type { Metadata } from "next";
import { Download, Trash2 } from "lucide-react";

import { ActionForm, ConfirmSubmit, Submit } from "@/components/common/action-form";
import { BattlesList } from "@/components/common/battles-view";
import { Field } from "@/components/common/bits";
import { LeaderboardView } from "@/components/common/leaderboard-view";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Battle, Department, TeamMember } from "@/types/database";

import { adjustPoints, createBattle, deleteBattle } from "./actions";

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
  const canBattle = can(ctx.role, "campaigns.manage");
  const supabase = await createClient();
  const [{ data: battleData }, { data: deptData }, { data: liveCamps }] = await Promise.all([
    supabase.rpc("get_battles", { p_org: ctx.orgId }),
    canBattle ? supabase.from("departments").select("*").eq("organisation_id", ctx.orgId).order("name") : Promise.resolve({ data: [] }),
    canBattle ? supabase.from("campaigns").select("id, title").eq("organisation_id", ctx.orgId).in("status", ["active", "draft"]).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  const battles = (battleData ?? []) as Battle[];
  const departments = (deptData ?? []) as Department[];
  const deptOptions = departments.map((d) => ({ value: d.id, label: d.name }));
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

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Department battles</CardTitle>
          <CardDescription>Pit two departments against each other. Scored on points per person, so team size doesn&apos;t decide the winner.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <BattlesList
            battles={battles}
            actions={
              canBattle
                ? (b) => (
                    <ActionForm action={deleteBattle} hidden={{ id: b.id }} inlineMessage>
                      <ConfirmSubmit variant="ghost" size="sm" className="size-8 p-0" confirm="Remove this battle?">
                        <Trash2 className="size-4" aria-label="Remove battle" />
                      </ConfirmSubmit>
                    </ActionForm>
                  )
                : undefined
            }
          />
          {canBattle ? (
            departments.length < 2 ? (
              <p className="text-muted-foreground text-sm">Add at least two departments on the Team page to start a battle.</p>
            ) : (
              <ActionForm action={createBattle} className="grid gap-4 border-t pt-5">
                <p className="text-sm font-semibold">Start a battle</p>
                <div className="grid gap-4 @md:grid-cols-2">
                  <Field label="Name" name="title" placeholder="Sales vs Engineering: launch week" required className="@md:col-span-2" />
                  <Field label="Department" name="department_a">
                    <NativeSelect id="department_a" name="department_a" options={deptOptions} defaultValue={departments[0]?.id} />
                  </Field>
                  <Field label="Against" name="department_b">
                    <NativeSelect id="department_b" name="department_b" options={deptOptions} defaultValue={departments[1]?.id} />
                  </Field>
                  <Field label="Length in days" name="days" type="number" min={1} max={90} defaultValue={7} />
                  <Field label="Count points from" name="battle_campaign">
                    <NativeSelect
                      id="battle_campaign"
                      name="campaign_id"
                      options={[{ value: "", label: "All campaigns" }, ...((liveCamps ?? []) as { id: string; title: string }[]).map((c) => ({ value: c.id, label: c.title }))]}
                    />
                  </Field>
                </div>
                <div><Submit pendingText="Starting…">Start battle</Submit></div>
              </ActionForm>
            )
          ) : null}
        </CardContent>
      </Card>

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
