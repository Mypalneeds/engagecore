import type { Metadata } from "next";
import { Gift } from "lucide-react";

import { EmptyState } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { REWARD_TYPE_LABELS, formatDate, formatMoney, ordinal } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Reward, RewardWinner } from "@/types/database";

export const metadata: Metadata = { title: "Rewards" };

export default async function EmployeeRewardsPage() {
  const ctx = await orgContext("employee");
  const supabase = await createClient();
  const [{ data: rewards }, { data: winners }, { data: campaigns }, { data: lb }] = await Promise.all([
    supabase.from("rewards").select("*").eq("organisation_id", ctx.orgId).order("position"),
    supabase.from("reward_winners").select("*").eq("organisation_id", ctx.orgId).order("announced_at", { ascending: false }),
    supabase.from("campaigns").select("id, title, status").eq("organisation_id", ctx.orgId).neq("status", "draft"),
    supabase.rpc("get_leaderboard", { p_org: ctx.orgId, p_limit: 500 }),
  ]);
  const rw = (rewards ?? []) as Reward[];
  const wn = (winners ?? []) as RewardWinner[];
  const titles = new Map(((campaigns ?? []) as { id: string; title: string; status: string }[]).map((c) => [c.id, c]));
  const names = new Map(((lb ?? []) as { user_id: string; full_name: string }[]).map((r) => [r.user_id, r.full_name]));
  const rewardById = new Map(rw.map((r) => [r.id, r]));
  const winnerFor = new Set(wn.map((w) => w.reward_id));
  const upcoming = rw.filter((r) => !winnerFor.has(r.id) && r.campaign_id && ["active", "paused"].includes(titles.get(r.campaign_id)?.status ?? ""));

  return (
    <>
      <PageHeader title="Rewards" description="What you can win, and who has won." />
      <h2 className="mb-3 text-lg font-bold">Up for grabs</h2>
      {upcoming.length === 0 ? (
        <EmptyState title="No open rewards right now" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((r) => (
            <Card key={r.id} className="gap-2 py-5">
              <CardContent>
                <div className="bg-highlight-soft text-highlight mb-3 flex size-10 items-center justify-center rounded-lg">
                  <Gift className="size-5" />
                </div>
                <p className="font-display font-bold">
                  {ordinal(r.position)} place · {r.name}
                </p>
                <p className="text-muted-foreground text-sm">
                  {[REWARD_TYPE_LABELS[r.reward_type], formatMoney(r.value, r.currency)].filter(Boolean).join(" · ")}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">{titles.get(r.campaign_id!)?.title}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <h2 className="mt-10 mb-3 text-lg font-bold">Winners</h2>
      {wn.length === 0 ? (
        <EmptyState title="No winners announced yet" />
      ) : (
        <Card>
          <CardContent>
            <ul className="divide-y">
              {wn.map((w) => {
                const r = rewardById.get(w.reward_id);
                const me = w.user_id === ctx.userId;
                return (
                  <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="font-medium">
                        {names.get(w.user_id) ?? "Team member"} {me ? <Badge variant="highlight">You!</Badge> : null}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {ordinal(w.position)} · {r?.name} · {titles.get(w.campaign_id ?? "")?.title} · {formatDate(w.announced_at)}
                      </p>
                    </div>
                    <Badge variant={w.status === "paid" ? "success" : "warning"}>{w.status === "paid" ? "Paid" : "Announced"}</Badge>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
