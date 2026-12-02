"use server";

import { revalidatePath } from "next/cache";

import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, ok, str, uuid, type ActionState } from "@/lib/server/action";

export async function reviewIdentity(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("submissions.review");
  const id = uuid(formData, "id");
  if (!ctx || !id) return fail("Not allowed.");
  const verified = str(formData, "decision") === "verify";
  const { error } = await ctx.supabase.rpc("review_social_account", { p_account: id, p_verified: verified });
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/identities");
  return ok(verified ? "Verified." : "Rejected.");
}
