"use server";

import { redirect } from "next/navigation";

import { publicEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/permissions/routes";
import { createClient } from "@/lib/supabase/server";

import { enabledProviders, type OAuthProvider } from "./providers";

/** Starts Google or Microsoft sign-in. The provider must be switched on in Supabase and listed in NEXT_PUBLIC_AUTH_PROVIDERS. */
export async function signInWithProvider(formData: FormData): Promise<void> {
  const provider = String(formData.get("provider") ?? "") as OAuthProvider;
  const next = safeNextPath(formData.get("next"));
  if (!enabledProviders().includes(provider)) redirect("/login?error=provider");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/auth/callback?next=${encodeURIComponent(next)}`,
      scopes: provider === "azure" ? "email openid profile" : undefined,
    },
  });
  if (error || !data.url) redirect("/login?error=provider");
  redirect(data.url);
}
