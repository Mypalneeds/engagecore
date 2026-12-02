"use server";

import { redirect } from "next/navigation";

import { setWorkspaceCookie } from "@/lib/auth/workspace-actions";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, fail, str, type ActionState } from "@/lib/server/action";

const SLUG = /^[a-z0-9-]{3,80}$/;

/** Join the campaign's organisation as a participant, switch to it, and open the campaign. */
async function joinAndOpen(slug: string): Promise<ActionState> {
  const supabase = await createClient();
  const { data: campaignId, error } = await supabase.rpc("join_public_campaign", { p_slug: slug });
  if (error || typeof campaignId !== "string") return fail(dbMessage(error, "We couldn't add you to this campaign."));

  const { data: campaign } = await supabase.from("campaigns").select("organisation_id").eq("id", campaignId).maybeSingle();
  const orgId = (campaign as { organisation_id?: string } | null)?.organisation_id;
  let role: string | undefined;
  if (orgId) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: member } = await supabase
      .from("organisation_members")
      .select("role")
      .eq("organisation_id", orgId)
      .eq("user_id", user?.id ?? "")
      .maybeSingle();
    role = (member as { role?: string } | null)?.role;
    await setWorkspaceCookie(orgId);
  }
  const staff = role && role !== "employee" && role !== "participant";
  redirect(staff ? `/admin/campaigns/${campaignId}` : `/employee/campaigns/${campaignId}`);
}

export async function joinPublic(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const slug = str(formData, "slug");
  if (!SLUG.test(slug)) return fail("This campaign link is not valid.");
  return joinAndOpen(slug);
}

export async function signUpAndJoin(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const slug = str(formData, "slug");
  if (!SLUG.test(slug)) return fail("This campaign link is not valid.");
  const fullName = str(formData, "full_name");
  const email = str(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (fullName.length < 2) return fail("Enter your full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.");
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return fail("Use a password of at least 8 characters with a letter and a number.");
  }

  const supabase = await createClient();
  const { data: info } = await supabase.rpc("get_public_campaign", { p_slug: slug });
  const orgName = (info as { organisation_name?: string } | null)?.organisation_name;
  if (!orgName) return fail("This campaign is no longer open to the public.");

  const back = `/c/${slug}`;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/auth/callback?next=${encodeURIComponent(back)}`,
      data: { signup_type: "public_campaign", full_name: fullName },
    },
  });
  if (error) {
    if (error.code === "user_already_exists") return fail("You already have an account. Sign in below to join.");
    if (error.code === "over_email_send_rate_limit") return fail("Too many sign-up emails were sent recently. Please try again later.");
    return fail("We couldn't create your account. Please try again.");
  }
  if (!data.session) redirect(`/check-email?${new URLSearchParams({ email, org: orgName })}`);
  return joinAndOpen(slug);
}
