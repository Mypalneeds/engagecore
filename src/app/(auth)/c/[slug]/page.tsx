import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { Users } from "lucide-react";

import { ActionForm, Submit } from "@/components/common/action-form";
import { Field } from "@/components/common/bits";
import { CampaignPreview, type InviteCampaign } from "@/components/common/campaign-preview";
import { FormAlert } from "@/components/forms/form-field";
import { buttonVariants } from "@/components/ui/button";
import { brandStyle, brandingFrom } from "@/lib/engagement/branding";
import { createClient } from "@/lib/supabase/server";

import { joinPublic, signUpAndJoin } from "./actions";

type PublicCampaign = InviteCampaign & { status: "active" | "paused" | "completed"; participants: number; brand_color: string | null; logo_path: string | null };

const loadCampaign = cache(async (slug: string): Promise<PublicCampaign | null> => {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_public_campaign", { p_slug: slug });
  return (data ?? null) as PublicCampaign | null;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await loadCampaign((await params).slug);
  if (!c) return { title: "Campaign unavailable" };
  const description = c.description?.slice(0, 180) || `Join ${c.organisation_name}'s campaign on EngageCore.`;
  return { title: `${c.title} · ${c.organisation_name}`, description, openGraph: { title: c.title, description } };
}

export default async function PublicCampaignPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const [c, { data: auth }] = await Promise.all([loadCampaign(slug), supabase.auth.getUser()]);

  if (!c) {
    return (
      <div className="grid gap-6">
        <h1 className="text-3xl font-bold">Campaign unavailable</h1>
        <FormAlert tone="error">This campaign link is invalid, or the campaign is no longer open to the public.</FormAlert>
        <Link href="/" className="text-primary text-sm font-semibold hover:underline">
          Go to the EngageCore home page
        </Link>
      </div>
    );
  }

  const open = c.status === "active" && new Date(c.ends_at) > new Date();
  const user = auth.user;
  const back = `/c/${slug}`;

  // Already part of the organisation? Then the button just opens the campaign.
  let isMember = false;
  if (user) {
    const { count } = await supabase.from("campaigns").select("id", { count: "exact", head: true }).eq("id", c.id);
    isMember = (count ?? 0) > 0;
  }

  const brand = brandingFrom(c);
  return (
    <div className="grid gap-8" style={brandStyle(brand.color)}>
      <div className="grid gap-2">
        {brand.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={brand.logoUrl} alt={c.organisation_name} className="mb-2 max-h-12 max-w-48 object-contain" />
        ) : null}
        <p className="text-brand-orange text-sm font-bold tracking-widest uppercase">Open campaign</p>
        <h1 className="text-3xl font-bold">Take part with {c.organisation_name}</h1>
        <p className="text-muted-foreground">
          Share, engage and earn points on the leaderboard.
          {c.participants > 0 ? (
            <span className="text-foreground ml-1 inline-flex items-center gap-1 font-medium">
              <Users className="size-4" aria-hidden /> {c.participants} taking part
            </span>
          ) : null}
        </p>
      </div>

      <CampaignPreview c={c} />

      {!open ? (
        <p className="bg-muted text-muted-foreground rounded-lg border px-4 py-3 text-sm">
          {c.status === "paused" ? "This campaign is paused and isn't taking new participants right now." : "This campaign has ended and isn't taking new participants."}
        </p>
      ) : user ? (
        <ActionForm action={joinPublic} hidden={{ slug }} className="grid gap-4">
          <p className="text-sm">
            Signed in as <span className="font-semibold">{user.email}</span>.
          </p>
          <Submit size="lg" pendingText={isMember ? "Opening…" : "Joining…"}>
            {isMember ? "Open the campaign" : "Join this campaign"}
          </Submit>
        </ActionForm>
      ) : (
        <>
          <ActionForm action={signUpAndJoin} hidden={{ slug }} className="grid gap-5">
            <Field label="Full name" name="full_name" autoComplete="name" required />
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Create a password" name="password" type="password" autoComplete="new-password" required hint="At least 8 characters, with a letter and a number." />
            <Submit size="lg" pendingText="Creating account…">Create account and join</Submit>
          </ActionForm>
          <div className="grid gap-3 text-center">
            <p className="text-muted-foreground text-sm">Already have an EngageCore account?</p>
            <Link href={`/login?next=${encodeURIComponent(back)}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              Sign in to join
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
