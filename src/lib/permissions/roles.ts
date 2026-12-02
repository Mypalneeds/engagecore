import type { OrgRole } from "@/types/database";

/** The three signed-in application areas (PRD §5). */
export type AppArea = "admin" | "employee" | "super-admin";

export const ROLE_LABELS: Record<OrgRole, string> = {
  owner: "Organisation Owner",
  admin: "Administrator",
  marketing_manager: "Marketing Manager",
  reviewer: "Reviewer",
  employee: "Employee",
  participant: "Public participant",
};

/** Roles that work in the organisation dashboard. Everyone else is an employee. */
export const ADMIN_AREA_ROLES: readonly OrgRole[] = ["owner", "admin", "marketing_manager", "reviewer"];

/**
 * Capabilities per role (PRD §6.3). The database enforces these through RLS and
 * server functions; this map drives server-side checks and which navigation is shown.
 */
export const CAPABILITIES = {
  "organisation.manage": ["owner", "admin"],
  "members.manage": ["owner", "admin"],
  "campaigns.manage": ["owner", "admin", "marketing_manager"],
  "submissions.review": ["owner", "admin", "marketing_manager", "reviewer"],
  "campaigns.participate": ["employee", "participant"],
} as const satisfies Record<string, readonly OrgRole[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(role: OrgRole, capability: Capability): boolean {
  return (CAPABILITIES[capability] as readonly OrgRole[]).includes(role);
}

export function areaForRole(role: OrgRole): AppArea {
  return ADMIN_AREA_ROLES.includes(role) ? "admin" : "employee";
}

export const AREA_HOME: Record<AppArea, string> = {
  admin: "/admin",
  employee: "/employee",
  "super-admin": "/super-admin",
};
