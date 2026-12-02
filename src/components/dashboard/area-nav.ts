import type { SessionContext } from "@/lib/auth/context";
import { can } from "@/lib/permissions/roles";

import type { NavItem } from "./nav-links";

/** Navigation per area, filtered by what the role can actually do (the server re-checks every action). */
export function navFor(area: "admin" | "employee" | "super-admin", ctx: SessionContext, counts: { review?: number } = {}): NavItem[] {
  const role = ctx.activeMembership?.role;
  let items: NavItem[] = [];

  if (area === "admin" && role) {
    items = [
      { href: "/admin", label: "Overview", icon: "dashboard", exact: true },
      { href: "/admin/campaigns", label: "Campaigns", icon: "megaphone" },
      { href: "/admin/submissions", label: "Submissions", icon: "review", badge: counts.review },
      { href: "/admin/identities", label: "Social identities", icon: "identity" },
      { href: "/admin/leaderboard", label: "Leaderboard", icon: "trophy" },
      ...(can(role, "campaigns.manage") ? [{ href: "/admin/rewards", label: "Rewards", icon: "award" }] : []),
      { href: "/admin/wall", label: "Shout-out wall", icon: "wall" },
      ...(can(role, "organisation.manage") ? [{ href: "/admin/store", label: "Points store", icon: "store" }] : []),
      { href: "/admin/analytics", label: "Analytics", icon: "chart" },
      { href: "/admin/reports", label: "Reports", icon: "report" },
      ...(can(role, "members.manage") ? [{ href: "/admin/team", label: "Team", icon: "users" }] : []),
      ...(can(role, "organisation.manage") ? [{ href: "/admin/settings", label: "Settings", icon: "settings" }] : []),
    ];
  } else if (area === "employee") {
    items = [
      { href: "/employee", label: "Home", icon: "home", exact: true },
      { href: "/employee/campaigns", label: "Campaigns", icon: "megaphone" },
      { href: "/employee/submissions", label: "My submissions", icon: "list" },
      { href: "/employee/leaderboard", label: "Leaderboard", icon: "trophy" },
      { href: "/employee/rewards", label: "Rewards", icon: "award" },
      { href: "/employee/store", label: "Points store", icon: "store" },
      ...(role !== "participant" ? [{ href: "/employee/wall", label: "Shout-out wall", icon: "wall" }] : []),
      { href: "/employee/profile", label: "Social accounts", icon: "user" },
    ];
  } else if (area === "super-admin") {
    items = [{ href: "/super-admin", label: "Platform overview", icon: "building", exact: true }];
  }

  if (area !== "super-admin" && ctx.isSuperAdmin) {
    items.push({ href: "/super-admin", label: "Platform admin", icon: "shield" });
  }
  if (area === "super-admin" && ctx.activeMembership) {
    items.push({
      href: ctx.activeMembership.role === "employee" ? "/employee" : "/admin",
      label: ctx.activeMembership.organisation.name,
      icon: "dashboard",
    });
  }
  return items;
}
