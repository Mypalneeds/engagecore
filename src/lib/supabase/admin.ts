import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client for trusted server jobs only (AI verification). It bypasses RLS, so it is
 * never exposed to the browser and only calls narrowly-scoped database functions.
 * Returns null when SUPABASE_SERVICE_ROLE_KEY isn't configured.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
