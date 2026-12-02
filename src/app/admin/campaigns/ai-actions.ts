"use server";

import { revalidatePath } from "next/cache";

import { groqTextJson } from "@/lib/groq/text";
import { groqConfigured } from "@/lib/groq/vision";
import { PLATFORMS } from "@/lib/labels";
import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, ok, str, uuid, type ActionState } from "@/lib/server/action";
import type { SocialPlatform } from "@/types/database";

const SYSTEM = `You write copy for employee advocacy campaigns: companies ask staff to like, comment on and share
company social media posts. Write in plain, warm, professional English. No emojis unless asked. Never invent facts,
prices, dates or statistics that the brief doesn't give. Captions are what an employee would post in their own voice.
Always answer with a single JSON object and nothing else.`;

export type CampaignDraft = {
  title: string;
  description: string;
  rules: string;
  captions: { platform: SocialPlatform | null; body: string; hashtags: string }[];
};

function text(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function captionsFrom(v: unknown): CampaignDraft["captions"] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 6)
    .map((c) => {
      const r = (c ?? {}) as Record<string, unknown>;
      const platform = typeof r.platform === "string" && (PLATFORMS as string[]).includes(r.platform.toLowerCase()) ? (r.platform.toLowerCase() as SocialPlatform) : null;
      return { platform, body: text(r.body, 2200), hashtags: text(r.hashtags, 500) };
    })
    .filter((c) => c.body.length >= 2);
}

async function allowed(kind: "campaign" | "captions") {
  const ctx = await actionContext("campaigns.manage");
  if (!ctx) return { error: "You don't have permission to do this." } as const;
  if (!groqConfigured()) return { error: "AI writing isn't set up yet. Add GROQ_API_KEY in Vercel." } as const;
  const { error } = await ctx.supabase.rpc("log_ai_text_request", { p_org: ctx.orgId, p_kind: kind });
  if (error) return { error: dbMessage(error) } as const;
  return { ctx } as const;
}

/** Drafts a campaign title, description, rules and captions from a short brief. The admin reviews before saving. */
export async function writeCampaignWithAI(brief: string): Promise<{ error?: string; draft?: CampaignDraft }> {
  const b = brief.trim().slice(0, 1500);
  if (b.length < 10) return { error: "Describe the campaign in a sentence or two first." };
  const gate = await allowed("campaign");
  if ("error" in gate) return { error: gate.error };
  const { data: org } = await gate.ctx.supabase.from("organisations").select("name, industry").eq("id", gate.ctx.orgId).single();
  try {
    const out = (await groqTextJson({
      system: SYSTEM,
      prompt: `Company: ${org?.name ?? "the company"}${org?.industry ? ` (${org.industry})` : ""}.
Campaign brief from the marketing team: """${b}"""

Return JSON: {"title": string (max 80 chars), "description": string (2-4 sentences telling employees what the campaign is and why it matters),
"rules": string (2-4 short participation rules), "captions": [{"platform": "linkedin"|"instagram"|"facebook"|"tiktok"|null, "body": string, "hashtags": string}] (3 captions, different tones)}`,
    })) as Record<string, unknown>;
    const draft: CampaignDraft = {
      title: text(out.title, 140),
      description: text(out.description, 4000),
      rules: text(out.rules, 4000),
      captions: captionsFrom(out.captions),
    };
    if (!draft.title) return { error: "The AI didn't return a usable draft. Try rewording the brief." };
    return { draft };
  } catch {
    return { error: "The AI writer is busy right now. Try again in a minute." };
  }
}

/** Adds three AI-written captions to a campaign, based on its details and posts. */
export async function suggestCaptionsWithAI(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const campaignId = uuid(formData, "campaign_id");
  if (!campaignId) return fail("Not allowed.");
  const gate = await allowed("captions");
  if ("error" in gate) return fail(gate.error ?? "Not allowed.");
  const { ctx } = gate;
  const platform = str(formData, "platform");
  const [{ data: camp }, { data: posts }, { data: org }] = await Promise.all([
    ctx.supabase.from("campaigns").select("title, description").eq("id", campaignId).single(),
    ctx.supabase.from("campaign_posts").select("platform, title").eq("campaign_id", campaignId).limit(10),
    ctx.supabase.from("organisations").select("name").eq("id", ctx.orgId).single(),
  ]);
  if (!camp) return fail("Campaign not found.");
  const target = (PLATFORMS as string[]).includes(platform) ? platform : null;
  try {
    const out = (await groqTextJson({
      system: SYSTEM,
      prompt: `Company: ${org?.name ?? ""}. Campaign: ${camp.title}. ${camp.description ?? ""}
Posts in this campaign: ${(posts ?? []).map((p) => `${p.platform}${p.title ? `: ${p.title}` : ""}`).join("; ") || "not added yet"}.
Write 3 ready-to-post captions${target ? ` for ${target}` : ", one each for different platforms"} that employees can paste when sharing.
Return JSON: {"captions": [{"platform": ${target ? `"${target}"` : `"linkedin"|"instagram"|"facebook"|"tiktok"|null`}, "body": string, "hashtags": string}]}`,
    })) as Record<string, unknown>;
    const captions = captionsFrom(out.captions);
    if (!captions.length) return fail("The AI didn't return captions. Try again.");
    const { error } = await ctx.supabase
      .from("campaign_captions")
      .insert(captions.map((c) => ({ ...c, hashtags: c.hashtags || null, organisation_id: ctx.orgId, campaign_id: campaignId })));
    if (error) return fail(error.code === "42501" ? "This campaign can no longer be edited." : dbMessage(error));
    revalidatePath(`/admin/campaigns/${campaignId}`);
    return ok(`${captions.length} captions added. Edit or remove any you don't like.`);
  } catch {
    return fail("The AI writer is busy right now. Try again in a minute.");
  }
}
