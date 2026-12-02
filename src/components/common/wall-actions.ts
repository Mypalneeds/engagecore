"use server";

import { revalidatePath } from "next/cache";

import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, ok, str, uuid, type ActionState } from "@/lib/server/action";

function refresh() {
  revalidatePath("/employee/wall");
  revalidatePath("/admin/wall");
}

export async function postShoutout(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext();
  if (!ctx || ctx.role === "participant") return fail("Not allowed.");
  const message = str(formData, "message");
  if (message.length < 2 || message.length > 500) return fail("Write a message of up to 500 characters.");
  const { error } = await ctx.supabase.rpc("post_shoutout", { p_org: ctx.orgId, p_message: message, p_recipient: uuid(formData, "recipient") });
  if (error) return fail(dbMessage(error));
  refresh();
  return ok("Posted to the wall.");
}

export async function moderateShoutout(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext();
  const id = uuid(formData, "id");
  const action = str(formData, "do");
  if (!ctx || !id || !["delete", "pin", "unpin"].includes(action)) return fail("Not allowed.");
  const { error } = await ctx.supabase.rpc("moderate_shoutout", { p_shoutout: id, p_action: action });
  if (error) return fail(dbMessage(error));
  refresh();
  return ok(action === "delete" ? "Removed." : action === "pin" ? "Pinned to the top." : "Unpinned.");
}
