"use server";

import { revalidatePath } from "next/cache";

import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, int, ok, optStr, str, uuid, type ActionState } from "@/lib/server/action";

function refresh() {
  revalidatePath("/admin/store");
  revalidatePath("/employee/store");
}

export async function addStoreItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  if (!ctx) return fail("Only owners and admins can manage the store.");
  const name = str(formData, "name");
  const cost = int(formData, "cost", 0);
  const stockRaw = str(formData, "stock");
  const stock = stockRaw === "" ? null : Math.max(0, Number.parseInt(stockRaw, 10) || 0);
  if (name.length < 2) return fail("Name the prize.");
  if (cost < 1) return fail("Set a cost of at least 1 point.");
  const { error } = await ctx.supabase
    .from("store_items")
    .insert({ organisation_id: ctx.orgId, name, cost, stock, description: optStr(formData, "description") });
  if (error) return fail(dbMessage(error));
  refresh();
  return ok("Added to the store.");
}

export async function updateStoreItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  const id = uuid(formData, "id");
  if (!ctx || !id) return fail("Not allowed.");
  const patch: Record<string, unknown> = {};
  if (formData.has("active")) patch.active = str(formData, "active") === "true";
  if (formData.has("stock")) {
    const raw = str(formData, "stock");
    patch.stock = raw === "" ? null : Math.max(0, Number.parseInt(raw, 10) || 0);
  }
  if (formData.has("cost")) {
    const cost = int(formData, "cost", 0);
    if (cost < 1) return fail("Cost must be at least 1 point.");
    patch.cost = cost;
  }
  const { error } = await ctx.supabase.from("store_items").update(patch).eq("id", id);
  if (error) return fail(dbMessage(error));
  refresh();
  return ok("Saved.");
}

export async function decideRedemption(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  const id = uuid(formData, "id");
  const status = str(formData, "status");
  if (!ctx || !id || !["approved", "fulfilled", "rejected"].includes(status)) return fail("Not allowed.");
  const { error } = await ctx.supabase.rpc("decide_redemption", { p_redemption: id, p_status: status, p_note: optStr(formData, "note") });
  if (error) return fail(dbMessage(error));
  refresh();
  return ok(status === "rejected" ? "Declined. Points returned." : status === "fulfilled" ? "Marked as delivered." : "Approved.");
}
