import type { Metadata } from "next";

import { LeaderboardView } from "@/components/common/leaderboard-view";
import { PageHeader } from "@/components/dashboard/app-shell";
import { orgContext } from "@/lib/server/org";

export const metadata: Metadata = { title: "Leaderboard" };

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ period?: string; campaign?: string; view?: string }> }) {
  const ctx = await orgContext("employee");
  return (
    <>
      <PageHeader title="Leaderboard" description="Ranked by points from approved submissions." />
      <LeaderboardView orgId={ctx.orgId} basePath="/employee/leaderboard" search={await searchParams} />
    </>
  );
}
