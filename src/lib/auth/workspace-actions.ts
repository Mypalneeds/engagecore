"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { WORKSPACE_COOKIE } from "@/lib/auth/context";
import { AREA_HOME, areaForRole } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/types/database";

/** Remember which organisation to work in. Only the user's own active memberships are accepted. */
export async function setWorkspaceCookie(orgId: string) {
  (await cookies()).set(WORKSPACE_COOKIE, orgId, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function switchWorkspace(formData: FormData): Promise<void> {
  const orgId = String(formData.get("org") ?? "");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !/^[0-9a-f-]{36}$/i.test(orgId)) redirect("/dashboard");
  const { data } = await supabase
    .from("organisation_members")
    .select("role")
    .eq("user_id", user.id)
    .eq("organisation_id", orgId)
    .eq("status", "active")
    .maybeSingle();
  if (!data) redirect("/dashboard");
  await setWorkspaceCookie(orgId);
  redirect(AREA_HOME[areaForRole(data.role as OrgRole)]);
}
