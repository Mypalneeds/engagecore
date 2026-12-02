import { redirect } from "next/navigation";

import { getSessionContext, homeFor } from "@/lib/auth/context";

/** Sends each signed-in user to the right area for their role. */
export default async function DashboardRedirect() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  redirect(homeFor(ctx));
}
