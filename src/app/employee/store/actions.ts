"use server";

import { revalidatePath } from "next/cache";

import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, ok, uuid, type ActionState } from "@/lib/server/action";

export async function redeem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext();
  const item = uuid(formData, "item_id");
  if (!ctx || !item) return fail("Not allowed.");
  const { error } = await ctx.supabase.rpc("redeem_item", { p_item: item });
  if (error) return fail(dbMessage(error));
  revalidatePath("/employee/store");
  return ok("Requested. An admin will confirm it soon.");
}
