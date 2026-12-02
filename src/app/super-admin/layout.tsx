import { AppShell } from "@/components/dashboard/app-shell";
import { navFor } from "@/components/dashboard/area-nav";
import { requireArea } from "@/lib/auth/context";

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireArea("super-admin");
  return (
    <AppShell
      nav={navFor("super-admin", ctx)}
      activeHref="/super-admin"
      workspaceName="EngageCore platform"
      user={{ name: ctx.profile?.full_name ?? "", email: ctx.email, roleLabel: "Super Administrator" }}
    >
      {children}
    </AppShell>
  );
}
