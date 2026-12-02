"use server";

import { revalidatePath } from "next/cache";

import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, ok, str, uuid, type ActionState } from "@/lib/server/action";
import { runVerification } from "@/lib/verification/run";

export async function reviewSubmission(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("submissions.review");
  const id = uuid(formData, "id");
  const decision = str(formData, "decision");
  if (!ctx || !id || !["approved", "rejected", "resubmission_required"].includes(decision)) return fail("Not allowed.");
  const { error } = await ctx.supabase.rpc("review_submission", {
    p_submission: id,
    p_decision: decision,
    p_note: str(formData, "note") || null,
  });
  if (error) return fail(dbMessage(error));
  revalidatePath(`/admin/submissions/${id}`);
  revalidatePath("/admin/submissions");
  return ok(decision === "approved" ? "Approved. Points awarded." : decision === "rejected" ? "Rejected." : "Resubmission requested.");
}

export async function rerunAi(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("submissions.review");
  const id = uuid(formData, "id");
  if (!ctx || !id) return fail("Not allowed.");
  // Confirm the reviewer can see this submission (RLS) before using the server-side job.
  const { data } = await ctx.supabase.from("submissions").select("id, status").eq("id", id).maybeSingle();
  if (!data) return fail("Submission not found.");
  if (data.status !== "processing") return fail("The AI check has already run for this submission.");
  const result = await runVerification(id);
  revalidatePath(`/admin/submissions/${id}`);
  return result.startsWith("skipped") ? fail("AI isn't configured yet (missing server key). Review it manually.") : ok("AI check finished.");
}
