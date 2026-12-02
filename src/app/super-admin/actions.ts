"use server";

import { revalidatePath } from "next/cache";

import { dbMessage, fail, ok, str, uuid, type ActionState } from "@/lib/server/action";
import { createClient } from "@/lib/supabase/server";

/** Suspend or reactivate a workspace. The database function re-checks platform admin rights and audits it. */
export async function setOrganisationStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const org = uuid(formData, "org");
  const status = str(formData, "status");
  if (!org || (status !== "active" && status !== "suspended")) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_organisation_status", {
    p_org: org,
    p_status: status,
    p_reason: str(formData, "reason").slice(0, 300) || null,
  });
  if (error) return fail(dbMessage(error));
  revalidatePath("/super-admin");
  return ok(status === "suspended" ? "Organisation suspended." : "Organisation reactivated.");
}
