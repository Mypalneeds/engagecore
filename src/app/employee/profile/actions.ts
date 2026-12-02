"use server";

import { revalidatePath } from "next/cache";

import { PLATFORMS } from "@/lib/labels";
import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, ok, str, type ActionState } from "@/lib/server/action";
import type { SocialPlatform } from "@/types/database";

export async function saveSocialAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext();
  if (!ctx) return fail("Please sign in again.");
  const platform = str(formData, "platform") as SocialPlatform;
  if (!PLATFORMS.includes(platform)) return fail("Choose a platform.");
  let username = str(formData, "username");
  // Accept a pasted profile URL and keep only the handle.
  const m = username.match(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|tiktok\.com|linkedin\.com\/in|facebook\.com)\/@?([^/?#]+)/i);
  if (m) username = m[1];
  if (!username) return fail("Enter your username.");
  if (username.length > 100) return fail("That username is too long.");

  const { error } = await ctx.supabase.rpc("set_social_account", { p_org: ctx.orgId, p_platform: platform, p_username: username });
  if (error) return fail(dbMessage(error));
  revalidatePath("/employee/profile");
  return ok("Saved. A reviewer will verify it.");
}
