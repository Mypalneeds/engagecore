"use server";

import { revalidatePath } from "next/cache";

import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, ok, str, uuid, type ActionState } from "@/lib/server/action";

export async function markPaid(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  const id = uuid(formData, "id");
  if (!ctx || !id) return fail("Only owners and administrators can confirm payments.");
  const paidAt = str(formData, "paid_at");
  const { error } = await ctx.supabase.rpc("mark_reward_paid", {
    p_winner: id,
    p_paid_at: /^\d{4}-\d{2}-\d{2}$/.test(paidAt) ? paidAt : null,
    p_note: str(formData, "note") || null,
  });
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/rewards");
  return ok("Marked as paid.");
}
