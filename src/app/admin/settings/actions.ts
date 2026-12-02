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

export async function saveBranding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  if (!ctx) return fail("Only owners and administrators can change settings.");
  const useColor = str(formData, "use_color") === "on";
  const color = str(formData, "brand_color");
  if (useColor && !/^#[0-9a-fA-F]{6}$/.test(color)) return fail("Choose a colour.");
  const { error } = await ctx.supabase.from("organisations").update({ brand_color: useColor ? color.toLowerCase() : null }).eq("id", ctx.orgId);
  if (error) return fail(dbMessage(error));
  revalidatePath("/", "layout");
  return ok(useColor ? "Brand colour saved." : "Using EngageCore colours.");
}

/** Called after the browser uploads the logo to Storage. The path must be inside this organisation's folder. */
export async function setLogo(path: string | null): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  if (!ctx) return fail("Only owners and administrators can change settings.");
  if (path !== null && !new RegExp(`^${ctx.orgId}/branding/[0-9a-f-]{36}\\.(png|jpg|webp)$`).test(path)) return fail("Invalid file.");
  const { data: old } = await ctx.supabase.from("organisations").select("logo_path").eq("id", ctx.orgId).single();
  const { error } = await ctx.supabase.from("organisations").update({ logo_path: path }).eq("id", ctx.orgId);
  if (error) return fail(dbMessage(error));
  if (old?.logo_path && old.logo_path !== path) await ctx.supabase.storage.from("campaign-media").remove([old.logo_path as string]);
  revalidatePath("/", "layout");
  return ok(path ? "Logo updated." : "Logo removed.");
}

export async function saveImpact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  if (!ctx) return fail("Only owners and administrators can change settings.");
  const audience = int(formData, "avg_audience", 300);
  const cpm = Number(str(formData, "cpm"));
  const cpc = Number(str(formData, "cpc"));
  if (audience < 1 || audience > 10_000_000) return fail("Followers per person must be at least 1.");
  if (!Number.isFinite(cpm) || cpm < 0 || !Number.isFinite(cpc) || cpc < 0) return fail("Enter ad prices of 0 or more.");
  const { error } = await ctx.supabase.from("organisations").update({ avg_audience: audience, cpm, cpc }).eq("id", ctx.orgId);
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/analytics");
  revalidatePath("/admin/settings");
  return ok("Impact assumptions saved.");
}

export async function saveIntegrations(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("organisation.manage");
  if (!ctx) return fail("Only owners and administrators can change settings.");
  const { isSlackWebhook, isTeamsWebhook, sendToWebhooks } = await import("@/lib/engagement/integrations");
  const slack = str(formData, "slack_webhook_url") || null;
  const teams = str(formData, "teams_webhook_url") || null;
  if (slack && !isSlackWebhook(slack)) return fail("That isn't a Slack incoming webhook URL (it starts with https://hooks.slack.com/services/).");
  if (teams && !isTeamsWebhook(teams)) return fail("That isn't a Teams webhook or Workflows URL.");
  const { error } = await ctx.supabase
    .from("org_integrations")
    .upsert({ organisation_id: ctx.orgId, slack_webhook_url: slack, teams_webhook_url: teams, updated_at: new Date().toISOString() });
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/settings");
  if (str(formData, "test") === "1" && (slack || teams)) {
    const res = await sendToWebhooks({ slack, teams }, { title: "EngageCore is connected", text: "You'll get new campaigns, winners and weekly results here.", path: "/admin" });
    const failed = [slack && !res.slack ? "Slack" : null, teams && !res.teams ? "Teams" : null].filter(Boolean);
    if (failed.length) return fail(`Saved, but the test message to ${failed.join(" and ")} didn't go through. Check the URL.`);
    return ok("Saved and test message sent.");
  }
  return ok(slack || teams ? "Saved. Alerts will go to your channels." : "Channel alerts turned off.");
}
