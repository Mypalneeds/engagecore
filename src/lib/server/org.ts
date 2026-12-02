import "server-only";

import { redirect } from "next/navigation";

import { requireArea, type SessionContext } from "@/lib/auth/context";
import { can, type Capability } from "@/lib/permissions/roles";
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
  const { data } = await supabase
    .from("organisation_members")
    .select("organisation_id, role, status, organisations!inner(status)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .eq("organisations.status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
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
