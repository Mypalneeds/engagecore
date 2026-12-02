import { AppShell } from "@/components/dashboard/app-shell";
import { navFor } from "@/components/dashboard/area-nav";
import { brandingFrom } from "@/lib/engagement/branding";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { orgContext, otherWorkspaces, unreadCount } from "@/lib/server/org";

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const ctx = await orgContext("employee");
  const unread = await unreadCount();
  return (
    <AppShell
      nav={navFor("employee", ctx)}
      homeHref="/employee"
      notificationsHref="/employee/notifications"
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
