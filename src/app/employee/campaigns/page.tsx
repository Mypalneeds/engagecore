import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { CampaignBadge, EmptyState } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/labels";
import { mediaUrl } from "@/lib/media";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Campaign } from "@/types/database";

export const metadata: Metadata = { title: "Campaigns" };

export default async function EmployeeCampaignsPage() {
  const ctx = await orgContext("employee");
  const supabase = await createClient();
  const [{ data }, { data: mine }] = await Promise.all([
    supabase
      .from("campaigns")
      .select("*, challenges(id, points), campaign_media(kind, storage_path, position)")
      .eq("organisation_id", ctx.orgId)
      .in("status", ["active", "paused", "completed"])
      .order("ends_at", { ascending: true }),
    supabase.from("submissions").select("challenge_id, status").eq("user_id", ctx.userId),
  ]);
  type Row = Campaign & { challenges: { id: string; points: number }[]; campaign_media: { kind: string; storage_path: string | null; position: number }[] | null };
  const campaigns = (data ?? []) as Row[];
  const done = new Set(((mine ?? []) as { challenge_id: string; status: string }[]).filter((s) => !["rejected", "resubmission_required"].includes(s.status)).map((s) => s.challenge_id));
  const now = Date.now();
  const live = campaigns.filter((c) => c.status === "active" && new Date(c.ends_at).getTime() > now);
  const past = campaigns.filter((c) => !live.includes(c));

  const list = (rows: Row[]) => (
    <div className="grid gap-3">
      {rows.map((c) => {
        const total = c.challenges.length;
        const completed = c.challenges.filter((ch) => done.has(ch.id)).length;
        const pts = c.challenges.reduce((a, ch) => a + ch.points, 0);
        const cover = [...(c.campaign_media ?? [])].sort((a, b) => a.position - b.position).find((m) => m.kind === "image" && m.storage_path);
        return (
          <Link key={c.id} href={`/employee/campaigns/${c.id}`}>
            <Card className="hover:border-primary/40 gap-0 py-4 transition-colors">
              <CardContent className="flex items-center gap-4">
                {cover?.storage_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(cover.storage_path)} alt="" loading="lazy" className="size-16 shrink-0 rounded-lg object-cover sm:size-20" />
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display font-semibold">{c.title}</p>
                    <CampaignBadge status={c.status} />
                  </div>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Ends {formatDate(c.ends_at)} · {completed}/{total} challenges done · up to {pts} pts
                  </p>
                  <div className="bg-muted mt-2 h-1.5 overflow-hidden rounded-full">
                    <div className="bg-primary h-full rounded-full" style={{ width: `${total ? (completed / total) * 100 : 0}%` }} />
                  </div>
                </div>
                <ChevronRight className="text-muted-foreground size-5 shrink-0" />
              </CardContent>
            </Card>
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      <PageHeader title="Campaigns" description="Pick a campaign, complete its challenges and upload your proof." />
      {live.length ? list(live) : <EmptyState title="No live campaigns right now" body="You'll get a notification when a new one starts." />}
      {past.length ? (
        <>
          <h2 className="mt-10 mb-3 text-lg font-bold">Past and paused</h2>
          {list(past)}
        </>
      ) : null}
    </>
  );
}
