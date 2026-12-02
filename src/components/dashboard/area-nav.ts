import { Building2, LayoutDashboard, ShieldCheck, type LucideIcon } from "lucide-react";

import type { SessionContext } from "@/lib/auth/context";
import type { AppArea } from "@/lib/permissions/roles";

export type AreaNavItem = { href: string; label: string; icon: LucideIcon };

/**
 * Navigation per area. Only pages that exist are listed, so nothing in the menu is a dead end;
 * later phases add campaigns, submissions, leaderboards and rewards here.
 */
export function navFor(area: AppArea, ctx: SessionContext): AreaNavItem[] {
  const items: AreaNavItem[] =
    area === "super-admin"
      ? [{ href: "/super-admin", label: "Organisations", icon: Building2 }]
      : [{ href: `/${area}`, label: "Overview", icon: LayoutDashboard }];

  if (area !== "super-admin" && ctx.isSuperAdmin) {
    items.push({ href: "/super-admin", label: "Platform admin", icon: ShieldCheck });
  }
  if (area === "super-admin" && ctx.activeMembership) {
    const home = ctx.activeMembership.role === "employee" ? "/employee" : "/admin";
    items.push({ href: home, label: ctx.activeMembership.organisation.name, icon: LayoutDashboard });
  }
  return items;
}
