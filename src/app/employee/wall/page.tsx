import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { WallFeed } from "@/components/common/wall-feed";
import { PageHeader } from "@/components/dashboard/app-shell";
import { orgContext } from "@/lib/server/org";

export const metadata: Metadata = { title: "Shout-out wall" };

export default async function EmployeeWallPage() {
  const ctx = await orgContext("employee");
  if (ctx.role === "participant") redirect("/employee");
  return (
    <>
      <PageHeader title="Shout-out wall" description={`Wins, winners and thank-yous across ${ctx.orgName}.`} />
      <WallFeed orgId={ctx.orgId} userId={ctx.userId} canModerate={false} campaignBase="/employee/campaigns" />
    </>
  );
}
