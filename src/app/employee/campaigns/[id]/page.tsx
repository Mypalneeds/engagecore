import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, MessageSquareQuote } from "lucide-react";

import { CampaignBadge, SubmissionBadge } from "@/components/common/bits";
import { CampaignMediaGallery, type MediaItem } from "@/components/common/campaign-media";
import { CopyButton } from "@/components/common/copy-button";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ACTIVITY_LABELS, PLATFORM_LABELS, formatDate } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Campaign, CampaignCaption, CampaignPost, Challenge, SocialAccount, Submission } from "@/types/database";

import { UploadEvidence } from "./upload-evidence";

export const metadata: Metadata = { title: "Campaign" };

export default async function EmployeeCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await orgContext("employee");
  const supabase = await createClient();
  const { data: c } = await supabase.from("campaigns").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  const campaign = c as Campaign;
  const [postsRes, chRes, subsRes, accRes, mediaRes, orgRes, clickRes] = await Promise.all([
    supabase.from("campaign_posts").select("*").eq("campaign_id", id).order("created_at"),
    supabase.from("challenges").select("*").eq("campaign_id", id).order("created_at"),
    supabase.from("submissions").select("*").eq("campaign_id", id).eq("user_id", ctx.userId).order("submitted_at", { ascending: false }),
    supabase.from("social_accounts").select("*").eq("organisation_id", ctx.orgId).eq("user_id", ctx.userId).eq("is_current", true),
    supabase.from("campaign_media").select("kind, storage_path, url, caption").eq("campaign_id", id).order("position").order("created_at"),
    supabase.from("organisations").select("click_points").eq("id", ctx.orgId).single(),
    supabase.from("post_clicks").select("post_id").eq("campaign_id", id).eq("user_id", ctx.userId).eq("awarded", true),
  ]);
  const { data: captionData } = await supabase.from("campaign_captions").select("*").eq("campaign_id", id).order("created_at");
  const captions = (captionData ?? []) as CampaignCaption[];
  const clickPoints = (orgRes.data?.click_points as number | undefined) ?? 0;
  const clickedPosts = new Set(((clickRes.data ?? []) as { post_id: string }[]).map((r) => r.post_id));
  const media = (mediaRes.data ?? []) as MediaItem[];
  const posts = (postsRes.data ?? []) as CampaignPost[];
  const challenges = (chRes.data ?? []) as Challenge[];
  const subs = (subsRes.data ?? []) as Submission[];
  const accounts = new Map(((accRes.data ?? []) as SocialAccount[]).filter((a) => a.status !== "rejected").map((a) => [a.platform, a]));

  const now = Date.now();
  const open =
    campaign.status === "active" && now >= new Date(campaign.starts_at).getTime() && now <= new Date(campaign.ends_at).getTime();
  const closedReason =
    campaign.status === "paused"
      ? "This campaign is paused."
      : campaign.status !== "active"
        ? "This campaign has ended."
        : now < new Date(campaign.starts_at).getTime()
          ? `Opens ${formatDate(campaign.starts_at)}.`
          : now > new Date(campaign.ends_at).getTime()
            ? "The submission period has ended."
            : null;

  return (
    <>
      <PageHeader
        back={{ href: "/employee/campaigns", label: "Campaigns" }}
        title={campaign.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <CampaignBadge status={campaign.status} /> {formatDate(campaign.starts_at)} – {formatDate(campaign.ends_at)}
          </span>
        }
      />
      {media.length || campaign.description || campaign.rules ? (
        <Card className="mb-6">
          <CardContent className="grid gap-4 text-sm">
            {media.length ? <CampaignMediaGallery items={media} /> : null}
            {campaign.description ? <p className="whitespace-pre-line">{campaign.description}</p> : null}
            {campaign.rules ? (
              <div>
                <p className="font-semibold">Rules</p>
                <p className="text-muted-foreground whitespace-pre-line">{campaign.rules}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {captions.length && !closedReason ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquareQuote className="text-primary size-5" aria-hidden /> Not sure what to write?
            </CardTitle>
            <CardDescription>Copy a caption, then paste it when you share or comment. Make it your own if you like.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {captions.map((c) => {
              const full = c.hashtags ? `${c.body}\n\n${c.hashtags}` : c.body;
              return (
                <div key={c.id} className="flex flex-col gap-3 rounded-lg border p-3 @md:flex-row @md:items-start @md:justify-between">
                  <p className="min-w-0 text-sm whitespace-pre-line">
                    {c.platform ? <span className="text-muted-foreground mr-1 text-xs font-semibold">{PLATFORM_LABELS[c.platform]}:</span> : null}
                    {c.body}
                    {c.hashtags ? <span className="text-primary"> {c.hashtags}</span> : null}
                  </p>
                  <div className="shrink-0">
                    <CopyButton value={full} label="Copy" />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}
      {closedReason ? <p className="bg-warning-soft text-warning mb-6 rounded-lg px-4 py-3 text-sm font-medium">{closedReason}</p> : null}

      <div className="grid gap-6">
        {posts.map((post) => {
          const account = accounts.get(post.platform);
          return (
            <Card key={post.id}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {PLATFORM_LABELS[post.platform]}
                  {post.title ? <span className="text-muted-foreground font-normal">· {post.title}</span> : null}
                </CardTitle>
                <CardDescription>
                  {account ? (
                    <>
                      Use your registered account <span className="text-foreground font-semibold">{account.username}</span>
                    </>
                  ) : (
                    <span className="text-destructive">
                      Register your {PLATFORM_LABELS[post.platform]} username first.{" "}
                      <Link href="/employee/profile" className="underline">Add it now</Link>
                    </span>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Button asChild variant="outline" className="w-full sm:w-fit">
                    <a href={`/go/${post.id}`} target="_blank" rel="noopener noreferrer">
                      Open the post on {PLATFORM_LABELS[post.platform]} <ExternalLink />
                    </a>
                  </Button>
                  {clickPoints > 0 && open ? (
                    clickedPosts.has(post.id) ? (
                      <span className="text-success text-sm font-medium">+{clickPoints} pts earned for opening</span>
                    ) : (
                      <span className="text-muted-foreground text-sm">Earn {clickPoints} pts just for opening it</span>
                    )
                  ) : null}
                </div>
                <div className="grid gap-4 @xl:grid-cols-2">
                  {challenges
                    .filter((ch) => ch.post_id === post.id)
                    .map((ch) => {
                      const mine = subs.filter((s) => s.challenge_id === ch.id);
                      const active = mine.filter((s) => !["rejected", "resubmission_required"].includes(s.status));
                      const canSubmit = open && account && active.length < ch.max_submissions;
                      return (
                        <div key={ch.id} className="rounded-xl border p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-display font-semibold">{ACTIVITY_LABELS[ch.activity]}</p>
                              {ch.instructions ? <p className="text-muted-foreground text-sm">{ch.instructions}</p> : null}
                            </div>
                            <Badge variant="highlight">+{ch.points} pts</Badge>
                          </div>
                          {mine.length ? (
                            <ul className="mt-3 grid gap-1 text-sm">
                              {mine.map((s) => (
                                <li key={s.id} className="flex flex-wrap items-center gap-2">
                                  <SubmissionBadge status={s.status} />
                                  <span className="text-muted-foreground text-xs">{formatDate(s.submitted_at)}</span>
                                  {s.review_note ? <span className="text-muted-foreground w-full text-xs">“{s.review_note}”</span> : null}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {canSubmit ? (
                            <div className="mt-4">
                              <UploadEvidence challengeId={ch.id} orgId={ctx.orgId} userId={ctx.userId} />
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
