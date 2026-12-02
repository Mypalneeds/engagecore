"use server";

import { redirect } from "next/navigation";

import { setWorkspaceCookie } from "@/lib/auth/workspace-actions";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, fail, str, type ActionState } from "@/lib/server/action";

type InviteInfo = { organisation_name: string; email: string | null; role: string; valid: boolean };

/** Where to land after joining: the invited campaign if there is one, otherwise the user's home. */
async function landingFor(token: string, role: string | undefined): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_invitation_campaign", { p_token: token });
  const id = (data as { id?: string } | null)?.id;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return "/dashboard";
  return role === "employee" ? `/employee/campaigns/${id}` : `/admin/campaigns/${id}`;
}

async function lookup(token: string): Promise<InviteInfo | null> {
  if (!/^[a-f0-9]{48}$/.test(token)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_invitation", { p_token: token });
  return ((data ?? []) as InviteInfo[])[0] ?? null;
}

export async function joinWithNewAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const token = str(formData, "token");
  const invite = await lookup(token);
  if (!invite?.valid) return fail("This invitation link is no longer valid. Ask your administrator for a new one.");

  const fullName = str(formData, "full_name");
  const email = (invite.email ?? str(formData, "email")).toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (fullName.length < 2) return fail("Enter your full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.");
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return fail("Use a password of at least 8 characters with a letter and a number.");
  }

  const supabase = await createClient();
  const next = await landingFor(token, invite.role);
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/auth/callback?next=${encodeURIComponent(next)}`,
      data: { signup_type: "invitation", full_name: fullName, invite_token: token },
    },
  });
  if (error) {
    if (error.code === "user_already_exists") return fail("You already have an account. Sign in below to accept the invitation.");
    if (error.code === "over_email_send_rate_limit") return fail("Too many sign-up emails were sent recently. Please try again later.");
    return fail("We couldn't create your account. Please try again.");
  }
  if (!data.session) redirect(`/check-email?${new URLSearchParams({ email, org: invite.organisation_name })}`);
  redirect(next);
}

export async function joinWithExistingAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const token = str(formData, "token");
  const invite = await lookup(token);
  // Work out the landing page first: once accepted, a private invite is no longer valid to look up.
  const next = invite?.valid ? await landingFor(token, invite.role) : "/dashboard";
  const supabase = await createClient();
  const { data: orgId, error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error) return fail(dbMessage(error, "We couldn't accept this invitation."));
  if (typeof orgId === "string") await setWorkspaceCookie(orgId);
  redirect(next);
}
