import { AppShell } from "@/components/dashboard/app-shell";
import { navFor } from "@/components/dashboard/area-nav";
import { requireArea } from "@/lib/auth/context";
import { ROLE_LABELS } from "@/lib/permissions/roles";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireArea("admin");
  const membership = ctx.activeMembership!;
  return (
    <AppShell
      nav={navFor("admin", ctx)}
      activeHref="/admin"
      workspaceName={membership.organisation.name}
      user={{ name: ctx.profile?.full_name ?? "", email: ctx.email, roleLabel: ROLE_LABELS[membership.role] }}
    >
      {children}
    </AppShell>
  );
}
