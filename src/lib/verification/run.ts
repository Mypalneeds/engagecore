import "server-only";

import { GroqError, groqConfigured, groqModel, groqVisionJson } from "@/lib/groq/vision";
import { createAdminClient } from "@/lib/supabase/admin";

const PLATFORMS = ["instagram", "facebook", "tiktok", "linkedin"];
const ACTIVITIES = ["like", "comment", "share", "repost", "follow", "save"];

const SYSTEM = `You are EngageCore's evidence checker. You examine a screenshot that an employee says proves they engaged with a company's social media post.
Report only what is visibly in the image. Never guess a username that is not visible. Reply with a single JSON object and nothing else.`;

function prompt(platform: string, activity: string) {
  return `The employee claims this screenshot shows them doing "${activity}" on ${platform}.
Return JSON with exactly these keys:
{
  "platform": one of ${JSON.stringify([...PLATFORMS, "unknown"])} — the app shown in the screenshot,
  "username": the username/handle/name of the account that performed the action, exactly as visible (no @), or null if not visible,
  "activity": one of ${JSON.stringify([...ACTIVITIES, "unknown"])} — the engagement the screenshot shows was performed,
  "action_completed": true only if the screenshot clearly shows the action already done (e.g. filled/red heart for like, posted comment visible with the author's name, shared/reposted confirmation, "Following" button),
  "confidence": integer 0-100, how confident you are in the whole assessment,
  "post_context": short description of the post the action relates to (max 200 chars),
  "inconsistencies": array of short strings for anything suspicious (signs of editing, mismatched UI, cropped-out names, a different account), empty if none
}`;
}

/** Normalise model output into the shape apply_ai_result expects; never trust it blindly. */
export function sanitizeAiResult(raw: unknown) {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const lower = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
  const platform = PLATFORMS.includes(lower(r.platform)) ? lower(r.platform) : "unknown";
  let activity = lower(r.activity);
  if (activity === "liked") activity = "like";
  if (activity === "commented") activity = "comment";
  if (activity === "shared") activity = "share";
  if (activity === "reposted") activity = "repost";
  if (activity === "followed") activity = "follow";
  if (!ACTIVITIES.includes(activity)) activity = "unknown";
  const username =
    typeof r.username === "string" && r.username.trim() && !/^(null|none|unknown|n\/a)$/i.test(r.username.trim())
      ? r.username.trim().replace(/^@+/, "").slice(0, 100)
      : null;
  let confidence = typeof r.confidence === "number" ? r.confidence : Number(r.confidence);
  if (!Number.isFinite(confidence)) confidence = 0;
  if (confidence > 0 && confidence <= 1) confidence *= 100;
  confidence = Math.round(Math.max(0, Math.min(100, confidence)));
  const completed = r.action_completed === true || lower(r.action_completed) === "true";
  const inconsistencies = Array.isArray(r.inconsistencies)
    ? r.inconsistencies.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.slice(0, 300)).slice(0, 10)
    : [];
  return {
    platform,
    username,
    activity,
    action_completed: completed,
    confidence,
    post_context: typeof r.post_context === "string" ? r.post_context.slice(0, 500) : null,
    inconsistencies,
  };
}

/**
 * Run the AI stage for one submission (PRD §10.4 stages 2–6). Identity, duplicate and campaign
 * rules are applied by the database in apply_ai_result. Any failure routes to human review;
 * AI problems never auto-reject.
 */
export async function runVerification(submissionId: string): Promise<string> {
  const admin = createAdminClient();
  if (!admin) return "skipped: SUPABASE_SERVICE_ROLE_KEY not configured";

  const { data: rows, error } = await admin.rpc("submission_for_ai", { p_submission: submissionId });
  if (error) return `error: ${error.message}`;
  const sub = (rows ?? [])[0] as { screenshot_path: string; platform: string; activity: string } | undefined;
  if (!sub) return "skipped: not awaiting AI";

  const model = groqModel();
  const apply = (succeeded: boolean, result: unknown, err: string | null, latency: number | null) =>
    admin.rpc("apply_ai_result", {
      p_submission: submissionId,
      p_model: model,
      p_succeeded: succeeded,
      p_result: result,
      p_error: err,
      p_latency_ms: latency,
    });

  if (!groqConfigured()) {
    await apply(false, null, "AI verification is not configured", null);
    return "manual: groq not configured";
  }

  const { data: file, error: dlError } = await admin.storage.from("evidence").download(sub.screenshot_path);
  if (dlError || !file) {
    await apply(false, null, "Screenshot could not be read", null);
    return "manual: download failed";
  }
  if (file.size > 4 * 1024 * 1024) {
    await apply(false, null, "Screenshot too large for AI check", null);
    return "manual: too large";
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = file.type && file.type.startsWith("image/") ? file.type : "image/jpeg";
  const dataUrl = `data:${mime};base64,${bytes.toString("base64")}`;

  const started = Date.now();
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await groqVisionJson({ system: SYSTEM, prompt: prompt(sub.platform, sub.activity), imageDataUrl: dataUrl });
      const result = sanitizeAiResult(raw);
      const { data: decision, error: applyError } = await apply(true, result, null, Date.now() - started);
      if (applyError) return `error: ${applyError.message}`;
      return String(decision);
    } catch (e) {
      const err = e instanceof GroqError ? e : new GroqError("Unexpected AI error", false);
      if (err.retryable && attempt < 2) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      await apply(false, null, err.message, Date.now() - started);
      return `manual: ${err.message}`;
    }
  }
  return "manual";
}
