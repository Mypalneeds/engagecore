import { signInWithProvider } from "@/lib/auth/oauth-actions";
import { PROVIDER_LABELS, enabledProviders } from "@/lib/auth/providers";
import { Button } from "@/components/ui/button";

function Mark({ provider }: { provider: "google" | "azure" }) {
  return provider === "google" ? (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#F25022" d="M2 2h9.5v9.5H2z" />
      <path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" />
      <path fill="#00A4EF" d="M2 12.5h9.5V22H2z" />
      <path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" />
    </svg>
  );
}

/** "Continue with Google / Microsoft". Renders nothing until providers are configured. */
export function OAuthButtons({ next }: { next?: string }) {
  const providers = enabledProviders();
  if (!providers.length) return null;
  return (
    <div className="grid gap-3">
      {providers.map((p) => (
        <form key={p} action={signInWithProvider}>
          <input type="hidden" name="provider" value={p} />
          <input type="hidden" name="next" value={next ?? "/dashboard"} />
          <Button type="submit" variant="outline" size="lg" className="w-full">
            <Mark provider={p} /> Continue with {PROVIDER_LABELS[p]}
          </Button>
        </form>
      ))}
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" /> or with email <span className="bg-border h-px flex-1" />
      </div>
    </div>
  );
}
