import { AppShell } from "@/components/dashboard/app-shell";
import { navFor } from "@/components/dashboard/area-nav";
import { brandingFrom } from "@/lib/engagement/branding";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { orgContext, otherWorkspaces, unreadCount } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await orgContext("admin");
  const supabase = await createClient();
  const [{ count: review }, unread] = await Promise.all([
    supabase
      .from("submissions")
      .select("id", { count: "exact", head: true })
      .eq("organisation_id", ctx.orgId)
      .in("status", ["processing", "ai_matched", "pending_review"]),
    unreadCount(),
  ]);
  return (
    <AppShell
      nav={navFor("admin", ctx, { review: review ?? 0 })}
      homeHref="/admin"
      notificationsHref="/admin/notifications"
      unread={unread}
      workspaceName={ctx.orgName}
      workspaces={otherWorkspaces(ctx)}
      brand={brandingFrom(ctx.activeMembership?.organisation)}
      user={{ name: ctx.profile?.full_name ?? "", email: ctx.email, roleLabel: ROLE_LABELS[ctx.role] }}
    >
      {children}
    </AppShell>
  );
}
