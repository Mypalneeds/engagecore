"use server";

import { revalidatePath } from "next/cache";

import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, int, ok, str, uuid, type ActionState } from "@/lib/server/action";

export async function adjustPoints(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  if (!ctx) return fail("Only owners and administrators can adjust points.");
  const user = uuid(formData, "user");
  if (!user) return fail("Choose a team member.");
  const { error } = await ctx.supabase.rpc("adjust_points", {
    p_org: ctx.orgId,
    p_user: user,
    p_points: int(formData, "points", 0),
    p_reason: str(formData, "reason"),
    p_campaign: uuid(formData, "campaign"),
  });
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/leaderboard");
  return ok("Points adjusted. The change is recorded in the points ledger and audit log.");
}
