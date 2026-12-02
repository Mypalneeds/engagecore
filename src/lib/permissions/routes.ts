/** Path prefixes that require a signed-in user. */
export const PROTECTED_PREFIXES = ["/dashboard", "/admin", "/employee", "/super-admin", "/access"] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Only allow same-origin relative redirects, to avoid open redirects via ?next=. */
export function safeNextPath(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
