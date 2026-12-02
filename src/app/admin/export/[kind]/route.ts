import { NextResponse, type NextRequest } from "next/server";

import { toCsv } from "@/lib/csv";
import { can, type Capability } from "@/lib/permissions/roles";
import { actionContext } from "@/lib/server/org";
import { isUuid } from "@/lib/server/action";
import type { LeaderboardRow, TeamMember } from "@/types/database";

/**
 * CSV exports (PRD §14). Each export runs on the signed-in user's own database session,
 * so RLS and the database functions decide what rows they may see.
 */
const KINDS: Record<string, Capability> = {
  submissions: "submissions.review",
  leaderboard: "submissions.review",
  points: "organisation.manage",
  clicks: "submissions.review",
  team: "members.manage",
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const capability = KINDS[kind];
  if (!capability) return new NextResponse("Unknown export", { status: 404 });

  const ctx = await actionContext();
  if (!ctx || !can(ctx.role, capability)) return new NextResponse("Not allowed", { status: 403 });
  const { supabase, orgId } = ctx;

  const campaignParam = request.nextUrl.searchParams.get("campaign");
  const campaign = isUuid(campaignParam) ? campaignParam : null;

  let csv: string;
  if (kind === "submissions") {
    let q = supabase
      .from("submissions")
      .select("id, submitted_at, status, platform, activity, points_awarded, note, review_note, reviewed_at, user_id, campaigns(title), ai_verifications(confidence, decision, created_at)")
      .eq("organisation_id", orgId)
      .order("submitted_at", { ascending: false })
      .limit(10000);
    if (campaign) q = q.eq("campaign_id", campaign);
    const [{ data, error }, { data: team }] = await Promise.all([q, supabase.rpc("get_team", { p_org: orgId })]);
    if (error) return new NextResponse("Export failed", { status: 500 });
    const people = new Map(((team ?? []) as TeamMember[]).map((m) => [m.user_id, m]));
    type Row = {
      id: string; submitted_at: string; status: string; platform: string; activity: string; points_awarded: number;
      note: string | null; review_note: string | null; reviewed_at: string | null; user_id: string;
      campaigns: { title: string } | null; ai_verifications: { confidence: number | null; decision: string | null; created_at: string }[];
    };
    csv = toCsv(
      ["Submission ID", "Submitted at", "Employee", "Email", "Department", "Campaign", "Platform", "Activity", "Status", "AI confidence", "AI decision", "Points", "Employee note", "Review note", "Reviewed at"],
      ((data ?? []) as unknown as Row[]).map((r) => {
        const p = people.get(r.user_id);
        const ai = [...(r.ai_verifications ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
        return [r.id, r.submitted_at, p?.full_name, p?.email, p?.department, r.campaigns?.title, r.platform, r.activity, r.status,
          ai?.confidence ?? null, ai?.decision ?? null, r.points_awarded, r.note, r.review_note, r.reviewed_at];
      }),
    );
  } else if (kind === "leaderboard") {
    const period = request.nextUrl.searchParams.get("period");
    const { data, error } = await supabase.rpc("get_leaderboard", {
      p_org: orgId,
      p_period: period === "month" || period === "week" ? period : "all",
      p_campaign: campaign,
      p_department: null,
      p_limit: 500,
    });
    if (error) return new NextResponse("Export failed", { status: 500 });
    csv = toCsv(["Rank", "Name", "Department", "Points", "Verified activities"],
      ((data ?? []) as LeaderboardRow[]).map((r) => [r.rank, r.full_name, r.department, r.points, r.verified]));
  } else if (kind === "clicks") {
    let q = supabase
      .from("post_clicks")
      .select("clicked_at, user_id, awarded, campaigns(title), campaign_posts(platform, title, url)")
      .eq("organisation_id", orgId)
      .order("clicked_at", { ascending: false })
      .limit(50000);
    if (campaign) q = q.eq("campaign_id", campaign);
    const [{ data, error }, { data: team }] = await Promise.all([q, supabase.rpc("get_team", { p_org: orgId })]);
    if (error) return new NextResponse("Export failed", { status: 500 });
    const people = new Map(((team ?? []) as TeamMember[]).map((m) => [m.user_id, m]));
    type Row = { clicked_at: string; user_id: string; awarded: boolean; campaigns: { title: string } | null; campaign_posts: { platform: string; title: string | null; url: string } | null };
    csv = toCsv(["Clicked at", "Employee", "Email", "Department", "Campaign", "Platform", "Post", "Post URL", "Earned points"],
      ((data ?? []) as unknown as Row[]).map((r) => [r.clicked_at, people.get(r.user_id)?.full_name, people.get(r.user_id)?.email, people.get(r.user_id)?.department,
        r.campaigns?.title, r.campaign_posts?.platform, r.campaign_posts?.title, r.campaign_posts?.url, r.awarded ? "yes" : "no"]));
  } else if (kind === "points") {
    let q = supabase
      .from("points_transactions")
      .select("created_at, user_id, kind, points, reason, authorised_by, campaigns(title)")
      .eq("organisation_id", orgId)
      .order("created_at", { ascending: false })
      .limit(20000);
    if (campaign) q = q.eq("campaign_id", campaign);
    const [{ data, error }, { data: team }] = await Promise.all([q, supabase.rpc("get_team", { p_org: orgId })]);
    if (error) return new NextResponse("Export failed", { status: 500 });
    const people = new Map(((team ?? []) as TeamMember[]).map((m) => [m.user_id, m]));
    type Row = { created_at: string; user_id: string; kind: string; points: number; reason: string | null; authorised_by: string | null; campaigns: { title: string } | null };
    csv = toCsv(["Date", "Employee", "Email", "Campaign", "Type", "Points", "Reason", "Authorised by"],
      ((data ?? []) as unknown as Row[]).map((r) => [r.created_at, people.get(r.user_id)?.full_name, people.get(r.user_id)?.email,
        r.campaigns?.title, r.kind, r.points, r.reason, r.authorised_by ? people.get(r.authorised_by)?.full_name ?? "" : ""]));
  } else {
    const { data, error } = await supabase.rpc("get_team", { p_org: orgId });
    if (error) return new NextResponse("Export failed", { status: 500 });
    csv = toCsv(["Name", "Email", "Role", "Status", "Department", "Employee code", "Job title", "Joined", "Points", "Verified identities"],
      ((data ?? []) as TeamMember[]).map((m) => [m.full_name, m.email, m.role, m.status, m.department, m.employee_code, m.job_title, m.joined_at, m.total_points, m.identities]));
  }

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="engagecore-${kind}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
