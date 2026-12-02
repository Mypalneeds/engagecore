import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { AREA_HOME, areaForRole, type AppArea } from "@/lib/permissions/roles";
import type { MemberStatus, Organisation, OrgRole, Profile } from "@/types/database";

/** Cookie holding the organisation the user chose to work in (only ever matched against their own memberships). */
export const WORKSPACE_COOKIE = "ec_org";

export type Membership = {
  role: OrgRole;
  status: MemberStatus;
  organisation: Pick<Organisation, "id" | "name" | "slug" | "status" | "brand_color" | "logo_path">;
};

export type SessionContext = {
  userId: string;
  email: string;
  profile: Profile | null;
  isSuperAdmin: boolean;
  memberships: Membership[];
  /** The membership the user is working in: their chosen workspace, else the first usable one. */
  activeMembership: Membership | null;
};

/** Loads who the user is and what they belong to. Cached per request. */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const membershipQuery = (columns: string) =>
    supabase
      .from("organisation_members")
      .select(`role, status, created_at, organisation:organisations!inner(${columns})`)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });
  const [profileRes, adminRes, firstMemberships] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
    membershipQuery("id, name, slug, status, brand_color, logo_path"),
  ]);
  // Before the branding migration has been run, fall back to the columns that always exist.
  const membershipsRes =
    firstMemberships.error?.code === "42703" || firstMemberships.error?.code === "PGRST204"
      ? await membershipQuery("id, name, slug, status")
      : firstMemberships;

  if (membershipsRes.error) throw membershipsRes.error;

  type MembershipRow = { role: OrgRole; status: MemberStatus; organisation: Membership["organisation"] };
  const memberships: Membership[] = ((membershipsRes.data ?? []) as unknown as MembershipRow[]).map((m) => ({
    role: m.role,
    status: m.status,
    organisation: m.organisation,
  }));

  const usable = memberships.filter((m) => m.status === "active" && m.organisation.status === "active");
  const preferred = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const activeMembership = usable.find((m) => m.organisation.id === preferred) ?? usable[0] ?? null;

  return {
    userId: user.id,
    email: user.email ?? "",
    profile: (profileRes.data as Profile | null) ?? null,
    isSuperAdmin: Boolean(adminRes.data),
    memberships,
    activeMembership,
  };
});

/** Where a signed-in user should land. */
export function homeFor(ctx: SessionContext): string {
  if (ctx.activeMembership) return AREA_HOME[areaForRole(ctx.activeMembership.role)];
  if (ctx.isSuperAdmin) return AREA_HOME["super-admin"];
  return "/access";
}

/**
 * Server-side guard for an application area. Call at the top of each area layout/page.
 * Redirects instead of rendering when the user may not be there.
 */
export async function requireArea(area: AppArea): Promise<SessionContext & { area: AppArea }> {
  const ctx = await getSessionContext();
  if (!ctx) redirect(`/login?next=${encodeURIComponent(AREA_HOME[area])}`);

  const allowed =
    area === "super-admin"
      ? ctx.isSuperAdmin
      : ctx.activeMembership !== null && areaForRole(ctx.activeMembership.role) === area;

  if (!allowed) redirect(homeFor(ctx));
  return { ...ctx, area };
}
