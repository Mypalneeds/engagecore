"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";

import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, isUuid, ok, type ActionState } from "@/lib/server/action";
import { runVerification } from "@/lib/verification/run";

export async function submitEvidence(input: {
  challengeId: string;
  path: string;
  hash: string;
  note?: string;
}): Promise<ActionState> {
  const ctx = await actionContext();
  if (!ctx) return fail("Please sign in again.");
  if (!isUuid(input.challengeId) || !/^[a-f0-9]{64}$/.test(input.hash) || typeof input.path !== "string") {
    return fail("Invalid submission.");
  }
  const { data, error } = await ctx.supabase.rpc("create_submission", {
    p_challenge: input.challengeId,
    p_screenshot_path: input.path,
    p_image_hash: input.hash,
    p_note: input.note?.slice(0, 500) ?? null,
  });
  if (error) return fail(dbMessage(error, "We couldn't save your submission."));
  const submission = data as { id: string; status: string; campaign_id: string };

  // Run the AI check after responding, so the employee isn't kept waiting.
  if (submission.status === "processing") {
    after(async () => {
      try {
        await runVerification(submission.id);
      } catch (e) {
        console.error("verification failed", e);
      }
    });
  }
  revalidatePath(`/employee/campaigns/${submission.campaign_id}`);
  revalidatePath("/employee/submissions");
  return ok(
    submission.status === "processing"
      ? "Submitted! EngageCore AI is checking your screenshot now."
      : "Submitted. This screenshot was seen before, so a reviewer will check it.",
  );
}
