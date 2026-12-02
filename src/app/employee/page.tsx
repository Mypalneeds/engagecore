import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, Medal, Megaphone, ShoppingBag, Sparkles, Star, Trophy } from "lucide-react";

import { AchievementsCard } from "@/components/common/achievements";
import { CampaignBadge, StatTile } from "@/components/common/bits";
import { QuickLinks } from "@/components/common/quick-links";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import { EMPTY_ACHIEVEMENTS } from "@/lib/engagement/badges";
import type { Achievements, Campaign } from "@/types/database";

export const metadata: Metadata = { title: "My dashboard" };

export default async function EmployeeHomePage() {
  const ctx = await orgContext("employee");
  const supabase = await createClient();
  const [statsRes, campaignsRes, accRes, achRes, balRes] = await Promise.all([
    supabase.rpc("get_my_stats", { p_org: ctx.orgId }),
    supabase
      .from("campaigns")
      .select("*, challenges(count)")
      .eq("organisation_id", ctx.orgId)
      .eq("status", "active")
      .gt("ends_at", new Date().toISOString())
      .order("ends_at")
      .limit(5),
    supabase.from("social_accounts").select("id", { count: "exact", head: true }).eq("organisation_id", ctx.orgId).eq("user_id", ctx.userId).eq("is_current", true),
    supabase.rpc("get_member_achievements", { p_org: ctx.orgId }),
    supabase.rpc("get_my_balance", { p_org: ctx.orgId }),
  ]);
  const achievements = (achRes.data ?? EMPTY_ACHIEVEMENTS) as Achievements;
  const balance = Number((balRes.data as { balance?: number } | null)?.balance ?? 0);
  const s = ((statsRes.data ?? [])[0] ?? {}) as { total_points?: number; rank?: number | null; approved?: number; pending?: number; rejected?: number };
  const campaigns = (campaignsRes.data ?? []) as (Campaign & { challenges: { count: number }[] })[];
  const firstName = ctx.profile?.full_name?.split(" ")[0];

  return (
    <>
      <PageHeader title={firstName ? `Hi ${firstName}` : "Welcome"} description={`Engage. Compete. Get recognised at ${ctx.orgName}.`} />

      {!accRes.count ? (
        <Card className="bg-highlight-soft border-highlight/30 mb-6">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">First step: register your social media usernames</p>
              <p className="text-muted-foreground text-sm">Your screenshots are matched to them, so you can&apos;t earn points without them.</p>
            </div>
            <Button asChild variant="highlight">
              <Link href="/employee/profile">Add usernames</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Total points" value={s.total_points ?? 0} icon={Star} tone="orange" />
        <StatTile label="Current rank" value={s.rank ? `#${s.rank}` : "—"} icon={Trophy} tone="blue" />
        <StatTile label="Approved" value={s.approved ?? 0} icon={CheckCircle2} tone="green" />
        <StatTile label="Pending" value={s.pending ?? 0} icon={Clock} hint={s.rejected ? `${s.rejected} rejected` : undefined} />
      </div>

      <QuickLinks
        items={[
          { href: "/employee/campaigns", label: "Campaigns", hint: `${campaigns.length} live now`, icon: Megaphone, tone: "blue" },
          { href: "/employee/leaderboard", label: "Leaderboard", hint: s.rank ? `You're #${s.rank}` : "See who's leading", icon: Trophy, tone: "orange" },
          { href: "/employee/store", label: "Points store", hint: `${balance} pts to spend`, icon: ShoppingBag, tone: "green" },
          ...(ctx.role !== "participant"
            ? [{ href: "/employee/wall", label: "Shout-out wall", hint: "Thank a colleague", icon: Sparkles, tone: "navy" as const }]
            : [{ href: "/employee/profile", label: "Social accounts", hint: "Keep usernames up to date", icon: Star, tone: "navy" as const }]),
        ]}
      />

      <div className="mb-6">
        <AchievementsCard a={achievements} />
      </div>

      {balance > 0 ? (
        <p className="text-muted-foreground mb-6 text-sm">
          You have <span className="text-foreground font-semibold">{balance} points</span> to spend.{" "}
          <Link href="/employee/store" className="text-primary font-semibold hover:underline">
            Visit the points store
          </Link>
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Medal className="text-highlight size-5" /> Live campaigns
          </CardTitle>
          <CardDescription>Complete challenges before they close.</CardDescription>
        </CardHeader>
        <CardContent>
          {campaigns.length === 0 ? (
            <p className="text-muted-foreground text-sm">No live campaigns right now. You&apos;ll be notified when one starts.</p>
          ) : (
            <ul className="divide-y">
              {campaigns.map((c) => (
                <li key={c.id}>
                  <Link href={`/employee/campaigns/${c.id}`} className="hover:bg-muted -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.title}</p>
                      <p className="text-muted-foreground text-xs">
                        {c.challenges[0]?.count ?? 0} challenges · ends {formatDate(c.ends_at)}
                      </p>
                    </div>
                    <CampaignBadge status={c.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
