"use server";

import { revalidatePath } from "next/cache";

import { ACTIVITIES } from "@/lib/labels";
import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, int, ok, optStr, str, type ActionState } from "@/lib/server/action";

const SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"];

function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function saveOrganisation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  if (!ctx) return fail("Only owners and administrators can change settings.");
  const name = str(formData, "name");
  const email = str(formData, "business_email");
  const contact = str(formData, "contact_person");
  const tz = str(formData, "time_zone");
  const currency = str(formData, "reward_currency").toUpperCase();
  const size = str(formData, "company_size");
  if (name.length < 2 || name.length > 120) return fail("Enter an organisation name between 2 and 120 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid business email.");
  if (contact.length < 2 || contact.length > 120) return fail("Enter a contact person.");
  if (!validTimeZone(tz)) return fail("Choose a valid time zone, for example Africa/Lagos.");
  if (!/^[A-Z]{3}$/.test(currency)) return fail("Use a three-letter currency code, for example NGN.");

  const { error } = await ctx.supabase
    .from("organisations")
    .update({
      name,
      business_email: email,
      contact_person: contact,
      industry: optStr(formData, "industry")?.slice(0, 80) ?? null,
      company_size: SIZES.includes(size) ? size : null,
      time_zone: tz,
      reward_currency: currency,
    })
    .eq("id", ctx.orgId);
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin", "layout");
  return ok("Organisation details saved.");
}

export async function saveVerification(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  if (!ctx) return fail("Only owners and administrators can change settings.");
  const match = int(formData, "ai_match_threshold", 90);
  const review = int(formData, "ai_review_threshold", 70);
  if (match < 50 || match > 100) return fail("The AI match threshold must be between 50 and 100.");
  if (review < 0 || review > match) return fail("The review threshold must be between 0 and the match threshold.");

  const points: Record<string, number> = {};
  for (const a of ACTIVITIES) {
    const v = int(formData, `points_${a}`, -1);
    if (v < 0 || v > 1000) return fail("Default points must be between 0 and 1000.");
    points[a] = v;
  }

  const clickPoints = int(formData, "click_points", -1);
  if (clickPoints < 0 || clickPoints > 100) return fail("Points for opening a post must be between 0 and 100.");

  const { error } = await ctx.supabase
    .from("organisations")
    .update({
      click_points: clickPoints,
      auto_approve_ai_matched: formData.get("auto_approve_ai_matched") === "on",
      ai_match_threshold: match,
      ai_review_threshold: review,
      default_points: points,
    })
    .eq("id", ctx.orgId);
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/settings");
  return ok("Verification settings saved.");
}
