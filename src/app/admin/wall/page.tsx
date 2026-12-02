import type { Metadata } from "next";

import { WallFeed } from "@/components/common/wall-feed";
import { PageHeader } from "@/components/dashboard/app-shell";
import { can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";

export const metadata: Metadata = { title: "Shout-out wall" };

export default async function AdminWallPage() {
  const ctx = await orgContext("admin");
  return (
    <>
      <PageHeader title="Shout-out wall" description="Celebrate people publicly. Winners and new campaigns appear here automatically. Pin the posts you want everyone to see." />
      <WallFeed orgId={ctx.orgId} userId={ctx.userId} canModerate={can(ctx.role, "campaigns.manage")} campaignBase="/admin/campaigns" />
    </>
  );
}
