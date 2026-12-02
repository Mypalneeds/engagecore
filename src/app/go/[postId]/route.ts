import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Tracked link to a campaign post. Records the click (and awards first-click points to employees
 * while the campaign is live), then sends the person on to the social media post.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  const origin = request.nextUrl.origin;
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return NextResponse.redirect(new URL("/dashboard", origin));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/go/${postId}`)}`, origin));

  const { data, error } = await supabase.rpc("record_post_click", { p_post: postId });
  const url = (data as { url?: string } | null)?.url;
  if (error || !url || !/^https:\/\//i.test(url)) return NextResponse.redirect(new URL("/dashboard", origin));

  const res = NextResponse.redirect(url, 303);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
