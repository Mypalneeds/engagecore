"use server";

import { revalidatePath } from "next/cache";

import { notifyOrgChannels } from "@/lib/engagement/integrations";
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

export async function createBattle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  if (!ctx) return fail("You don't have permission to start battles.");
  const a = uuid(formData, "department_a");
  const b = uuid(formData, "department_b");
  const days = Math.min(90, Math.max(1, int(formData, "days", 7)));
  const title = str(formData, "title");
  if (!a || !b || a === b) return fail("Choose two different departments.");
  if (title.length < 2) return fail("Give the battle a name.");
  const { error } = await ctx.supabase.rpc("create_battle", {
    p_org: ctx.orgId,
    p_title: title,
    p_a: a,
    p_b: b,
    p_ends_at: new Date(Date.now() + days * 864e5).toISOString(),
    p_campaign: uuid(formData, "campaign_id"),
  });
  if (error) return fail(dbMessage(error));
  await notifyOrgChannels(ctx.orgId, { title: `Battle on: ${title}`, text: `A ${days}-day department battle has started. Every point counts.`, path: "/employee/leaderboard" });
  revalidatePath("/admin/leaderboard");
  return ok("Battle started. Both departments have been notified.");
}

export async function deleteBattle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "id");
  if (!ctx || !id) return fail("Not allowed.");
  const { error } = await ctx.supabase.from("department_battles").delete().eq("id", id);
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/leaderboard");
  return ok("Battle removed.");
}
