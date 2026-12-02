import type { Metadata } from "next";

import { BattlesList } from "@/components/common/battles-view";
import { LeaderboardView } from "@/components/common/leaderboard-view";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Battle } from "@/types/database";

export const metadata: Metadata = { title: "Leaderboard" };

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ period?: string; campaign?: string; view?: string }> }) {
  const ctx = await orgContext("employee");
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_battles", { p_org: ctx.orgId });
  const battles = (data ?? []) as Battle[];
  return (
    <>
      <PageHeader title="Leaderboard" description="Ranked by points from approved submissions." />
      {battles.length ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Department battles</CardTitle>
            <CardDescription>Scored on points per person, so every member counts.</CardDescription>
          </CardHeader>
          <CardContent>
            <BattlesList battles={battles} />
          </CardContent>
        </Card>
      ) : null}
      <LeaderboardView orgId={ctx.orgId} basePath="/employee/leaderboard" search={await searchParams} />
    </>
  );
}
