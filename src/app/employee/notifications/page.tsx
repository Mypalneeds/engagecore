import type { Metadata } from "next";

import { NotificationsView } from "@/components/common/notifications-view";
import { PageHeader } from "@/components/dashboard/app-shell";
import { orgContext } from "@/lib/server/org";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await orgContext("employee");
  return (
    <>
      <PageHeader title="Notifications" />
      <NotificationsView />
    </>
  );
}
