"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { zonedDayToIso } from "@/lib/dates";
import { notifyOrgChannels } from "@/lib/engagement/integrations";
import { templateByKey } from "@/lib/engagement/templates";
import { ACTIVITIES, CAMPAIGN_TYPES, PLATFORMS, REWARD_TYPES } from "@/lib/labels";
import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, int, ok, optStr, str, uuid, type ActionState } from "@/lib/server/action";
import type { CampaignStatus, ChallengePlanItem, SocialPlatform } from "@/types/database";

async function orgTimeZone(ctx: NonNullable<Awaited<ReturnType<typeof actionContext>>>) {
  const { data } = await ctx.supabase.from("organisations").select("time_zone").eq("id", ctx.orgId).single();
  return (data?.time_zone as string) || "Africa/Lagos";
}

async function campaignFields(formData: FormData, tz: string) {
  const title = str(formData, "title");
  if (title.length < 2 || title.length > 140) return { error: "Give the campaign a name (2–140 characters)." };
  const startsAt = zonedDayToIso(str(formData, "starts_on"), tz);
  const endsAt = zonedDayToIso(str(formData, "ends_on"), tz, true);
  if (!startsAt || !endsAt) return { error: "Choose a start and end date." };
  if (new Date(endsAt) <= new Date(startsAt)) return { error: "The end date must be after the start date." };
  const type = str(formData, "campaign_type");
  const departmentIds = formData.getAll("department_ids").filter((v): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v));
  return {
    values: {
      title,
      description: optStr(formData, "description"),
      rules: optStr(formData, "rules"),
      campaign_type: (CAMPAIGN_TYPES as string[]).includes(type) ? type : "special",
      starts_at: startsAt,
      ends_at: endsAt,
      department_ids: departmentIds,
    },
  };
}

export async function createCampaign(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  if (!ctx) return fail("You don't have permission to create campaigns.");
  const f = await campaignFields(formData, await orgTimeZone(ctx));
  if ("error" in f) return fail(f.error!);
  // The id is generated here instead of read back with RETURNING: the read-back is checked against the
  // SELECT policy, whose helper can't see a row inserted in the same statement, so Postgres rejects it.
  const id = crypto.randomUUID();
  const template = templateByKey(str(formData, "template"));
  const { error } = await ctx.supabase
    .from("campaigns")
    .insert({ id, ...f.values, organisation_id: ctx.orgId, created_by: ctx.userId, challenge_plan: template?.plan ?? [] });
  if (error) return fail(dbMessage(error));

  // Captions from the template and/or the AI writer, and the template's prize ladder.
  const captions: { platform: SocialPlatform | null; body: string; hashtags: string | null }[] = [...(template?.captions ?? [])];
  try {
    const ai = JSON.parse(str(formData, "ai_captions") || "[]") as unknown;
    if (Array.isArray(ai)) captions.push(...ai.slice(0, 6).map(cleanCaption).filter((c): c is NonNullable<typeof c> => c !== null));
  } catch {
    // ignore malformed hidden field
  }
  if (captions.length) {
    await ctx.supabase.from("campaign_captions").insert(captions.map((c) => ({ ...c, organisation_id: ctx.orgId, campaign_id: id })));
  }
  if (template?.rewards.length) {
    const { data: org } = await ctx.supabase.from("organisations").select("reward_currency").eq("id", ctx.orgId).single();
    await ctx.supabase.from("rewards").insert(
      template.rewards.map((r) => ({
        organisation_id: ctx.orgId,
        campaign_id: id,
        name: r.name,
        position: r.position,
        reward_type: "recognition",
        currency: (org?.reward_currency as string) || "NGN",
      })),
    );
  }
  redirect(`/admin/campaigns/${id}`);
}

export async function updateCampaign(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "campaign_id");
  if (!ctx || !id) return fail("Not allowed.");
  const f = await campaignFields(formData, await orgTimeZone(ctx));
  if ("error" in f) return fail(f.error!);
  const { error, count } = await ctx.supabase.from("campaigns").update(f.values, { count: "exact" }).eq("id", id);
  if (error) return fail(dbMessage(error));
  if (!count) return fail("This campaign can no longer be edited.");
  revalidatePath(`/admin/campaigns/${id}`);
  return ok("Campaign saved.");
}

const STATUSES: CampaignStatus[] = ["active", "paused", "completed", "cancelled"];
export async function setCampaignStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "campaign_id");
  const status = str(formData, "status") as CampaignStatus;
  if (!ctx || !id || !STATUSES.includes(status)) return fail("Not allowed.");
  const { data: before } = await ctx.supabase.from("campaigns").select("title, published_at").eq("id", id).single();
  const { error } = await ctx.supabase.rpc("set_campaign_status", { p_campaign: id, p_status: status });
  if (error) return fail(dbMessage(error));
  if (status === "active" && before && !before.published_at) {
    await notifyOrgChannels(ctx.orgId, {
      title: `New campaign: ${before.title}`,
      text: "A new campaign is live. Take part in the challenges and earn points.",
      path: `/employee/campaigns/${id}`,
    });
  }
  revalidatePath(`/admin/campaigns/${id}`);
  revalidatePath("/admin/campaigns");
  return ok(status === "active" ? "Published. Employees have been notified." : "Status updated.");
}

export async function deleteDraftCampaign(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "campaign_id");
  if (!ctx || !id) return fail("Not allowed.");
  const { error, count } = await ctx.supabase.from("campaigns").delete({ count: "exact" }).eq("id", id).eq("status", "draft");
  if (error) return fail(dbMessage(error));
  if (!count) return fail("Only draft campaigns can be deleted.");
  redirect("/admin/campaigns");
}

export async function addPost(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !campaignId) return fail("Not allowed.");
  const platform = str(formData, "platform");
  if (!(PLATFORMS as string[]).includes(platform)) return fail("Choose a platform.");
  let url: URL;
  try {
    url = new URL(str(formData, "url"));
  } catch {
    return fail("Paste the full post link, starting with https://");
  }
  if (url.protocol !== "https:") return fail("The post link must start with https://");
  const hosts: Record<string, RegExp> = {
    instagram: /(^|\.)instagram\.com$/,
    facebook: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/,
    tiktok: /(^|\.)tiktok\.com$/,
    linkedin: /(^|\.)(linkedin\.com|lnkd\.in)$/,
  };
  if (!hosts[platform].test(url.hostname)) return fail(`That doesn't look like a ${platform} link.`);
  const publishedOn = str(formData, "published_on");
  const postId = crypto.randomUUID();
  const { error } = await ctx.supabase.from("campaign_posts").insert({
    id: postId,
    organisation_id: ctx.orgId,
    campaign_id: campaignId,
    platform,
    url: url.toString(),
    title: optStr(formData, "title"),
    published_on: /^\d{4}-\d{2}-\d{2}$/.test(publishedOn) ? publishedOn : null,
  });
  if (error) return fail(error.code === "42501" ? "This campaign can no longer be edited." : dbMessage(error));
  // Campaigns made from a template create their planned challenges for every new post.
  const { data: camp } = await ctx.supabase.from("campaigns").select("challenge_plan").eq("id", campaignId).single();
  const plan = ((camp?.challenge_plan ?? []) as ChallengePlanItem[]).filter((p) => (ACTIVITIES as string[]).includes(p.activity));
  if (plan.length && str(formData, "apply_plan") !== "no") {
    await ctx.supabase.from("challenges").insert(
      plan.map((p) => ({
        organisation_id: ctx.orgId,
        campaign_id: campaignId,
        post_id: postId,
        activity: p.activity,
        points: Math.max(0, Math.min(1000, Math.round(p.points))),
      })),
    );
  }
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok(plan.length ? `Post added with ${plan.length} challenges from the template.` : "Post added. Now add the challenges for it.");
}

export async function deletePost(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "id");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !id || !campaignId) return fail("Not allowed.");
  const { count: subs } = await ctx.supabase
    .from("submissions")
    .select("id, challenges!inner(post_id)", { count: "exact", head: true })
    .eq("challenges.post_id", id);
  if (subs) return fail("This post already has submissions, so it can't be removed.");
  const { error } = await ctx.supabase.from("campaign_posts").delete().eq("id", id);
  if (error) return fail(dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Post removed.");
}

export async function addChallenge(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const campaignId = uuid(formData, "campaign_id");
  const postId = uuid(formData, "post_id");
  if (!ctx || !campaignId || !postId) return fail("Not allowed.");
  const activity = str(formData, "activity");
  if (!(ACTIVITIES as string[]).includes(activity)) return fail("Choose an activity.");
  const points = int(formData, "points", -1);
  if (points < 0 || points > 1000) return fail("Points must be between 0 and 1000.");
  const maxSubs = Math.min(20, Math.max(1, int(formData, "max_submissions", 1)));
  const { error } = await ctx.supabase.from("challenges").insert({
    organisation_id: ctx.orgId,
    campaign_id: campaignId,
    post_id: postId,
    activity,
    points,
    max_submissions: maxSubs,
    instructions: optStr(formData, "instructions"),
  });
  if (error) return fail(error.code === "42501" ? "This campaign can no longer be edited." : dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Challenge added.");
}

export async function deleteChallenge(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "id");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !id || !campaignId) return fail("Not allowed.");
  const { count: subs } = await ctx.supabase.from("submissions").select("id", { count: "exact", head: true }).eq("challenge_id", id);
  if (subs) return fail("This challenge already has submissions, so it can't be removed.");
  const { error } = await ctx.supabase.from("challenges").delete().eq("id", id);
  if (error) return fail(dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Challenge removed.");
}

export async function addReward(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !campaignId) return fail("Not allowed.");
  const name = str(formData, "name");
  if (name.length < 2) return fail("Name the reward, e.g. “First prize”.");
  const position = int(formData, "position", 0);
  if (position < 1 || position > 100) return fail("Winning position must be between 1 and 100.");
  const type = str(formData, "reward_type");
  const valueRaw = str(formData, "value").replace(/[, ]/g, "");
  const value = valueRaw === "" ? null : Number(valueRaw);
  if (value !== null && (!Number.isFinite(value) || value < 0)) return fail("Enter a valid reward value.");
  const { data: org } = await ctx.supabase.from("organisations").select("reward_currency").eq("id", ctx.orgId).single();
  const { error } = await ctx.supabase.from("rewards").insert({
    organisation_id: ctx.orgId,
    campaign_id: campaignId,
    name,
    description: optStr(formData, "description"),
    reward_type: (REWARD_TYPES as string[]).includes(type) ? type : "cash",
    value,
    currency: (org?.reward_currency as string) || "NGN",
    position,
    eligibility: optStr(formData, "eligibility"),
  });
  if (error) return fail(error.code === "23505" ? `There's already a reward for position ${position}.` : dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Reward added.");
}

export async function deleteReward(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "id");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !id || !campaignId) return fail("Not allowed.");
  const { error, count } = await ctx.supabase.from("rewards").delete({ count: "exact" }).eq("id", id);
  if (error) return fail(dbMessage(error));
  if (!count) return fail("Rewards that already have a winner can't be removed.");
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Reward removed.");
}

export async function announceWinners(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !campaignId) return fail("Not allowed.");
  const { data, error } = await ctx.supabase.rpc("announce_winners", { p_campaign: campaignId });
  if (!error && data) {
    const { data: camp } = await ctx.supabase.from("campaigns").select("title").eq("id", campaignId).single();
    await notifyOrgChannels(ctx.orgId, {
      title: `Winners announced: ${camp?.title ?? "campaign"}`,
      text: `${data} winner${data === 1 ? "" : "s"} announced. Congratulations to everyone who took part!`,
      path: "/employee/wall",
    });
  }
  if (error) return fail(dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  revalidatePath("/admin/rewards");
  return ok(data ? `${data} winner${data === 1 ? "" : "s"} announced and notified.` : "No new winners: nobody has points for the open positions yet.");
}

// ---------------------------------------------------------------------------
// Featured media (images, videos, video links)
// ---------------------------------------------------------------------------
const MEDIA_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpe?g|webp|gif|mp4|webm|mov)$/i;

async function nextMediaPosition(ctx: NonNullable<Awaited<ReturnType<typeof actionContext>>>, campaignId: string) {
  const { data } = await ctx.supabase.from("campaign_media").select("position").eq("campaign_id", campaignId).order("position", { ascending: false }).limit(1);
  return ((data?.[0]?.position as number | undefined) ?? -1) + 1;
}

/** Called after the browser uploads a file to the campaign-media bucket. */
export async function addUploadedMedia(input: { campaignId: string; path: string; kind: "image" | "video"; caption?: string }): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  if (!ctx || !isUuidLike(input.campaignId)) return fail("Not allowed.");
  if (!MEDIA_PATH.test(input.path) || !input.path.startsWith(`${ctx.orgId}/${input.campaignId}/`)) return fail("Invalid upload.");
  if (input.kind !== "image" && input.kind !== "video") return fail("Invalid file type.");
  const { error } = await ctx.supabase.from("campaign_media").insert({
    organisation_id: ctx.orgId,
    campaign_id: input.campaignId,
    kind: input.kind,
    storage_path: input.path,
    caption: input.caption?.trim().slice(0, 200) || null,
    position: await nextMediaPosition(ctx, input.campaignId),
  });
  if (error) {
    await ctx.supabase.storage.from("campaign-media").remove([input.path]);
    return fail(error.code === "42501" ? "This campaign can no longer be edited." : dbMessage(error));
  }
  revalidatePath(`/admin/campaigns/${input.campaignId}`);
  return ok("Added.");
}

export async function addVideoLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !campaignId) return fail("Not allowed.");
  let url: URL;
  try {
    url = new URL(str(formData, "url"));
  } catch {
    return fail("Paste the full video link, starting with https://");
  }
  if (url.protocol !== "https:") return fail("The video link must start with https://");
  const { error } = await ctx.supabase.from("campaign_media").insert({
    organisation_id: ctx.orgId,
    campaign_id: campaignId,
    kind: "video_link",
    url: url.toString(),
    caption: optStr(formData, "caption")?.slice(0, 200) ?? null,
    position: await nextMediaPosition(ctx, campaignId),
  });
  if (error) return fail(error.code === "42501" ? "This campaign can no longer be edited." : dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Video link added.");
}

export async function deleteMedia(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "id");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !id || !campaignId) return fail("Not allowed.");
  const { data, error } = await ctx.supabase.from("campaign_media").delete().eq("id", id).select("storage_path");
  if (error) return fail(dbMessage(error));
  const path = (data?.[0]?.storage_path as string | null | undefined) ?? null;
  if (path) await ctx.supabase.storage.from("campaign-media").remove([path]);
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Removed.");
}

export async function makeCover(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "id");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !id || !campaignId) return fail("Not allowed.");
  const { data } = await ctx.supabase.from("campaign_media").select("position").eq("campaign_id", campaignId).order("position").limit(1);
  const first = (data?.[0]?.position as number | undefined) ?? 0;
  const { error } = await ctx.supabase.from("campaign_media").update({ position: first - 1 }).eq("id", id);
  if (error) return fail(dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Set as cover.");
}

function isUuidLike(v: string) {
  return /^[0-9a-f-]{36}$/i.test(v);
}

export async function setCampaignPublic(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !campaignId) return fail("Not allowed.");
  const makePublic = str(formData, "public") === "true";
  const { error } = await ctx.supabase.rpc("set_campaign_public", { p_campaign: campaignId, p_public: makePublic });
  if (error) return fail(dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  revalidatePath("/admin/campaigns");
  return ok(makePublic ? "This campaign is now open to the public." : "This campaign is now staff only.");
}

// ---------------------------------------------------------------------------
// Ready-to-post captions
// ---------------------------------------------------------------------------
function cleanCaption(raw: unknown): { platform: SocialPlatform | null; body: string; hashtags: string | null } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const body = typeof r.body === "string" ? r.body.trim().slice(0, 2200) : "";
  if (body.length < 2) return null;
  const platform = typeof r.platform === "string" && (PLATFORMS as string[]).includes(r.platform) ? (r.platform as SocialPlatform) : null;
  const hashtags = typeof r.hashtags === "string" && r.hashtags.trim() ? r.hashtags.trim().slice(0, 500) : null;
  return { platform, body, hashtags };
}

export async function addCaption(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !campaignId) return fail("Not allowed.");
  const caption = cleanCaption({ body: str(formData, "body"), hashtags: str(formData, "hashtags"), platform: str(formData, "platform") });
  if (!caption) return fail("Write the caption first.");
  const { error } = await ctx.supabase.from("campaign_captions").insert({ ...caption, organisation_id: ctx.orgId, campaign_id: campaignId });
  if (error) return fail(error.code === "42501" ? "This campaign can no longer be edited." : dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Caption added. Employees can copy it in one tap.");
}

export async function deleteCaption(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("campaigns.manage");
  const id = uuid(formData, "id");
  const campaignId = uuid(formData, "campaign_id");
  if (!ctx || !id || !campaignId) return fail("Not allowed.");
  const { error } = await ctx.supabase.from("campaign_captions").delete().eq("id", id);
  if (error) return fail(dbMessage(error));
  revalidatePath(`/admin/campaigns/${campaignId}`);
  return ok("Caption removed.");
}
