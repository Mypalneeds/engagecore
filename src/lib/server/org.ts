import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { WORKSPACE_COOKIE, requireArea, type SessionContext } from "@/lib/auth/context";
import { ROLE_LABELS, can, type Capability } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/types/database";

export type OrgContext = SessionContext & { orgId: string; orgName: string; role: OrgRole };

/** Signed-in member of an organisation area, with the active organisation resolved. */
export async function orgContext(area: "admin" | "employee", capability?: Capability): Promise<OrgContext> {
  const ctx = await requireArea(area);
  const m = ctx.activeMembership!;
  if (capability && !can(m.role, capability)) redirect(`/${area}`);
  return { ...ctx, orgId: m.organisation.id, orgName: m.organisation.name, role: m.role };
}

/** For server actions: same checks, but returns null instead of redirecting. */
export async function actionContext(capability?: Capability) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: rows } = await supabase
    .from("organisation_members")
    .select("organisation_id, role, status, organisations!inner(status)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .eq("organisations.status", "active")
    .order("created_at", { ascending: true });
  const preferred = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const data = rows?.find((r) => r.organisation_id === preferred) ?? rows?.[0];
  if (!data) return null;
  const role = data.role as OrgRole;
  if (capability && !can(role, capability)) return null;
  return { supabase, userId: user.id, orgId: data.organisation_id as string, role };
}

export async function unreadCount(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}

/** The user's other usable organisations, for the workspace switcher. */
export function otherWorkspaces(ctx: OrgContext) {
  return ctx.memberships
    .filter((m) => m.status === "active" && m.organisation.status === "active" && m.organisation.id !== ctx.orgId)
    .map((m) => ({ id: m.organisation.id, name: m.organisation.name, roleLabel: ROLE_LABELS[m.role] }));
}
