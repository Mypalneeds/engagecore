export type OAuthProvider = "google" | "azure";

export const PROVIDER_LABELS: Record<OAuthProvider, string> = { google: "Google", azure: "Microsoft" };

/** Providers shown on the sign-in page. Set NEXT_PUBLIC_AUTH_PROVIDERS=google,azure once they're enabled in Supabase. */
export function enabledProviders(): OAuthProvider[] {
  return (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "")
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter((p): p is OAuthProvider => p === "google" || p === "azure");
}
