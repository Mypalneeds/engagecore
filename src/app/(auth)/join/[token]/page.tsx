import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, Submit } from "@/components/common/action-form";
import { Field } from "@/components/common/bits";
import { FormAlert } from "@/components/forms/form-field";
import { Input } from "@/components/ui/input";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/types/database";

import { joinWithExistingAccount, joinWithNewAccount } from "./actions";
import { CampaignPreview, type InviteCampaign } from "@/components/common/campaign-preview";

export const metadata: Metadata = { title: "Join your team" };

type Invite = { organisation_name: string; role: OrgRole; email: string | null; full_name: string | null; valid: boolean };

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const validToken = /^[a-f0-9]{48}$/.test(token);
  const [{ data }, { data: auth }, { data: campaignData }] = await Promise.all([
    validToken ? supabase.rpc("get_invitation", { p_token: token }) : Promise.resolve({ data: [] }),
    supabase.auth.getUser(),
    validToken ? supabase.rpc("get_invitation_campaign", { p_token: token }) : Promise.resolve({ data: null }),
  ]);
  const campaign = (campaignData ?? null) as InviteCampaign | null;
  const invite = ((data ?? []) as Invite[])[0];

  if (!invite?.valid) {
    return (
      <div className="grid gap-6">
        <h1 className="text-3xl font-bold">Invitation unavailable</h1>
        <FormAlert tone="error">This invitation link is invalid, expired or has already been used.</FormAlert>
        <p className="text-muted-foreground text-sm">Ask your organisation administrator to send you a new link.</p>
      </div>
    );
  }

  const user = auth.user;
  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <p className="text-brand-orange text-sm font-bold tracking-widest uppercase">You&apos;re invited</p>
        <h1 className="text-3xl font-bold">Join {invite.organisation_name}</h1>
        <p className="text-muted-foreground">
          You&apos;ll join as <span className="text-foreground font-medium">{ROLE_LABELS[invite.role]}</span>.{" "}
          {campaign ? "Here's the campaign you've been invited to." : "Take part in social media challenges, earn points and get recognised."}
        </p>
      </div>
      {campaign ? <CampaignPreview c={campaign} /> : null}

      {user ? (
        <ActionForm action={joinWithExistingAccount} hidden={{ token }} className="grid gap-4">
          <p className="text-sm">
            Signed in as <span className="font-semibold">{user.email}</span>.
          </p>
          <Submit size="lg" pendingText="Joining…">{campaign ? "Join and open the campaign" : "Accept invitation"}</Submit>
        </ActionForm>
      ) : (
        <>
          <ActionForm action={joinWithNewAccount} hidden={{ token }} className="grid gap-5">
            <Field label="Full name" name="full_name" defaultValue={invite.full_name ?? ""} autoComplete="name" required />
            {invite.email ? (
              <Field label="Email" name="email_display" hint="This invitation is for this email address.">
                <Input id="email_display" value={invite.email} readOnly disabled />
              </Field>
            ) : (
              <Field label="Email" name="email" type="email" autoComplete="email" required />
            )}
            <Field label="Create a password" name="password" type="password" autoComplete="new-password" required hint="At least 8 characters, with a letter and a number." />
            <Submit size="lg" pendingText="Creating account…">{campaign ? "Create account and join the campaign" : "Create account and join"}</Submit>
          </ActionForm>
          <p className="text-muted-foreground text-center text-sm">
            Already have an EngageCore account?{" "}
            <Link href={`/login?next=${encodeURIComponent(`/join/${token}`)}`} className="text-primary font-semibold hover:underline">
              Sign in to accept
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
