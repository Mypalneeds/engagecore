import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, Submit } from "@/components/common/action-form";
import { EmptyState } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { REWARD_TYPE_LABELS, formatDate, formatMoney, ordinal } from "@/lib/labels";
import { can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Reward, RewardWinner, TeamMember } from "@/types/database";

import { markPaid } from "./actions";

export const metadata: Metadata = { title: "Rewards" };

export default async function RewardsPage() {
  const ctx = await orgContext("admin", "campaigns.manage");
  const supabase = await createClient();
  const [{ data: rewards }, { data: winners }, { data: campaigns }, { data: team }] = await Promise.all([
    supabase.from("rewards").select("*").eq("organisation_id", ctx.orgId).order("position"),
    supabase.from("reward_winners").select("*").eq("organisation_id", ctx.orgId).order("announced_at", { ascending: false }),
    supabase.from("campaigns").select("id, title, status").eq("organisation_id", ctx.orgId),
    supabase.rpc("get_team", { p_org: ctx.orgId }),
  ]);
  const rw = new Map(((rewards ?? []) as Reward[]).map((r) => [r.id, r]));
  const wn = (winners ?? []) as RewardWinner[];
  const titles = new Map(((campaigns ?? []) as { id: string; title: string }[]).map((c) => [c.id, c.title]));
  const people = new Map(((team ?? []) as TeamMember[]).map((m) => [m.user_id, m]));
  const canPay = can(ctx.role, "organisation.manage");
  const today = new Date().toISOString().slice(0, 10);
  const byCampaign = new Map<string, Reward[]>();
  for (const r of (rewards ?? []) as Reward[]) {
    const k = r.campaign_id ?? "";
    byCampaign.set(k, [...(byCampaign.get(k) ?? []), r]);
  }

  return (
    <>
      <PageHeader
        title="Rewards"
        description="Configure prizes on each campaign page, announce winners there, and confirm payments here. Payments happen outside EngageCore."
      />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Winners</CardTitle>
          <CardDescription>{wn.filter((w) => w.status !== "paid").length} awaiting payment</CardDescription>
        </CardHeader>
        <CardContent>
          {wn.length === 0 ? (
            <EmptyState title="No winners yet" body="Open a campaign, add rewards and press “Calculate and announce winners”." />
          ) : (
            <ul className="divide-y">
              {wn.map((w) => {
                const r = rw.get(w.reward_id);
                const p = people.get(w.user_id);
                return (
                  <li key={w.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {p?.full_name || p?.email || "Member"} · {ordinal(w.position)} · {r?.name}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {titles.get(w.campaign_id ?? "")} · {w.points} pts · {r ? formatMoney(r.value, r.currency) || REWARD_TYPE_LABELS[r.reward_type] : ""} · announced{" "}
                        {formatDate(w.announced_at)}
                        {w.status === "paid" ? ` · paid ${formatDate(w.paid_at)}${w.payment_note ? ` (${w.payment_note})` : ""}` : ""}
                      </p>
                    </div>
                    {w.status === "paid" ? (
                      <Badge variant="success">Paid</Badge>
                    ) : canPay ? (
                      <ActionForm action={markPaid} hidden={{ id: w.id }} className="flex flex-wrap items-center gap-2">
                        <Input type="date" name="paid_at" defaultValue={today} className="w-40" aria-label="Payment date" />
                        <Input name="note" placeholder="Reference (optional)" className="w-44" aria-label="Payment reference" />
                        <Submit size="sm">Mark paid</Submit>
                      </ActionForm>
                    ) : (
                      <Badge variant="warning">Awaiting payment</Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Configured rewards</CardTitle>
        </CardHeader>
        <CardContent>
          {byCampaign.size === 0 ? (
            <p className="text-muted-foreground text-sm">No rewards configured yet.</p>
          ) : (
            <div className="grid gap-4">
              {[...byCampaign.entries()].map(([cid, list]) => (
                <div key={cid}>
                  <Link href={`/admin/campaigns/${cid}`} className="font-semibold hover:underline">
                    {titles.get(cid) ?? "Campaign"}
                  </Link>
                  <ul className="text-muted-foreground mt-1 text-sm">
                    {list.map((r) => (
                      <li key={r.id}>
                        {ordinal(r.position)}: {r.name} {r.value != null ? `· ${formatMoney(r.value, r.currency)}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
