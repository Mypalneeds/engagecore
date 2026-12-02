import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ExternalLink, Globe, MessageSquareQuote, Sparkles, Star, Trash2 } from "lucide-react";

import { ActionForm, ConfirmSubmit, Submit } from "@/components/common/action-form";
import { CampaignBadge, EmptyState, Field, StatTile } from "@/components/common/bits";
import { MediaTile } from "@/components/common/campaign-media";
import { CopyButton } from "@/components/common/copy-button";
import { publicEnv } from "@/lib/env";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { isoToZonedDay } from "@/lib/dates";
import {
  ACTIVITIES,
  ACTIVITY_LABELS,
  DEFAULT_POINTS,
  PLATFORMS,
  PLATFORM_LABELS,
  REWARD_TYPES,
  REWARD_TYPE_LABELS,
  formatDate,
  formatMoney,
  ordinal,
} from "@/lib/labels";
import { can } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type {
  Campaign,
  CampaignCaption,
  CampaignMedia,
  CampaignPost,
  Challenge,
  Department,
  EngagementActivity,
  LeaderboardRow,
  Organisation,
  Reward,
  RewardWinner,
} from "@/types/database";

import {
  addCaption,
  addChallenge,
  addPost,
  deleteCaption,
  addVideoLink,
  deleteMedia,
  makeCover,
  setCampaignPublic,
  addReward,
  announceWinners,
  deleteChallenge,
  deleteDraftCampaign,
  deletePost,
  deleteReward,
  setCampaignStatus,
  updateCampaign,
} from "../actions";
import { CampaignFields } from "../campaign-fields";
import { suggestCaptionsWithAI } from "../ai-actions";
import { MediaUploader } from "./media-uploader";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await orgContext("admin");
  const supabase = await createClient();

  const { data: campaignData } = await supabase.from("campaigns").select("*").eq("id", id).eq("organisation_id", ctx.orgId).maybeSingle();
  if (!campaignData) notFound();
  const campaign = campaignData as Campaign;

  const [postsRes, chRes, deptRes, orgRes, rewardsRes, winnersRes, statsRes, lbRes, mediaRes, clickRes] = await Promise.all([
    supabase.from("campaign_posts").select("*").eq("campaign_id", id).order("created_at"),
    supabase.from("challenges").select("*").eq("campaign_id", id).order("created_at"),
    supabase.from("departments").select("*").eq("organisation_id", ctx.orgId).order("name"),
    supabase.from("organisations").select("*").eq("id", ctx.orgId).single(),
    supabase.from("rewards").select("*").eq("campaign_id", id).order("position"),
    supabase.from("reward_winners").select("*").eq("campaign_id", id),
    can(ctx.role, "submissions.review") ? supabase.rpc("get_org_analytics", { p_org: ctx.orgId, p_campaign: id }) : Promise.resolve({ data: null }),
    supabase.rpc("get_leaderboard", { p_org: ctx.orgId, p_period: "all", p_campaign: id, p_limit: 10 }),
    supabase.from("campaign_media").select("*").eq("campaign_id", id).order("position").order("created_at"),
    supabase.rpc("get_click_stats", { p_org: ctx.orgId, p_campaign: id }),
  ]);
  const { data: captionData } = await supabase.from("campaign_captions").select("*").eq("campaign_id", id).order("created_at");
  const captions = (captionData ?? []) as CampaignCaption[];
  const plan = campaign.challenge_plan ?? [];
  const posts = (postsRes.data ?? []) as CampaignPost[];
  const challenges = (chRes.data ?? []) as Challenge[];
  const departments = (deptRes.data ?? []) as Department[];
  const org = orgRes.data as Organisation;
  const rewards = (rewardsRes.data ?? []) as Reward[];
  const winners = (winnersRes.data ?? []) as RewardWinner[];
  const stats = (statsRes.data ?? {}) as Record<string, number>;
  const leaderboard = (lbRes.data ?? []) as LeaderboardRow[];
  const names = new Map(leaderboard.map((r) => [r.user_id, r.full_name]));

  const manage = can(ctx.role, "campaigns.manage");
  const closed = campaign.status === "completed" || campaign.status === "cancelled";
  const editable = manage && !closed;
  const tz = org?.time_zone || "Africa/Lagos";
  const points = { ...DEFAULT_POINTS, ...(org?.default_points ?? {}) };
  const hidden = { campaign_id: campaign.id };
  const media = (mediaRes.data ?? []) as CampaignMedia[];
  const publicUrl = campaign.public_slug ? `${publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/c/${campaign.public_slug}` : null;
  const closedForEdits = campaign.status === "completed" || campaign.status === "cancelled";
  const clickRows = (clickRes.data ?? []) as { post_id: string; clicks: number; clickers: number }[];
  const clicksByPost = new Map(clickRows.map((r) => [r.post_id, r]));
  const totalClicks = clickRows.reduce((a, r) => a + Number(r.clicks), 0);
  const winnerByReward = new Map(winners.map((w) => [w.reward_id, w]));

  const statusActions: { status: string; label: string; variant?: "default" | "outline" | "destructive" | "highlight" }[] =
    campaign.status === "draft"
      ? [{ status: "active", label: "Publish campaign", variant: "highlight" }]
      : campaign.status === "active"
        ? [
            { status: "paused", label: "Pause", variant: "outline" },
            { status: "completed", label: "Mark completed", variant: "outline" },
            { status: "cancelled", label: "Cancel campaign", variant: "destructive" },
          ]
        : campaign.status === "paused"
          ? [
              { status: "active", label: "Resume" },
              { status: "completed", label: "Mark completed", variant: "outline" },
              { status: "cancelled", label: "Cancel campaign", variant: "destructive" },
            ]
          : [];

  return (
    <>
      <PageHeader
        back={{ href: "/admin/campaigns", label: "Campaigns" }}
        title={campaign.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <CampaignBadge status={campaign.status} />
            {formatDate(campaign.starts_at)} – {formatDate(campaign.ends_at)}
            {campaign.department_ids.length
              ? ` · ${departments.filter((d) => campaign.department_ids.includes(d.id)).map((d) => d.name).join(", ")}`
              : " · Everyone"}
          </span>
        }
        actions={
          <>
            {can(ctx.role, "submissions.review") ? (
              <Button asChild variant="outline" size="sm">
                <a download href={`/admin/export/submissions?campaign=${campaign.id}`}>
                  <Download /> Export CSV
                </a>
              </Button>
            ) : null}
            {manage && campaign.status === "draft" ? (
              <ActionForm action={deleteDraftCampaign} hidden={hidden} inlineMessage>
                <Submit variant="outline" size="sm">Delete draft</Submit>
              </ActionForm>
            ) : null}
          </>
        }
      />

      {manage && statusActions.length ? (
        <Card className="mb-6 gap-3 py-4">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground text-sm">
              {campaign.status === "draft"
                ? challenges.length
                  ? "Ready when you are. Publishing notifies eligible employees."
                  : "Add at least one post and challenge, then publish."
                : campaign.status === "paused"
                  ? "Paused: employees can see it but can't submit."
                  : "Live: employees can submit evidence until the end date."}
            </p>
            <div className="flex flex-wrap gap-2">
              {statusActions.map((a) => (
                <ActionForm key={a.status} action={setCampaignStatus} hidden={{ ...hidden, status: a.status }} inlineMessage>
                  {a.status === "cancelled" || a.status === "completed" ? (
                    <ConfirmSubmit
                      size="sm"
                      variant={a.variant}
                      confirm={a.status === "cancelled" ? "Cancel this campaign? It becomes read-only and its points won't count on leaderboards." : "Mark this campaign completed? It becomes read-only."}
                    >
                      {a.label}
                    </ConfirmSubmit>
                  ) : (
                    <Submit size="sm" variant={a.variant}>{a.label}</Submit>
                  )}
                </ActionForm>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {manage ? (
        <Card className="mb-6 gap-3 py-5">
          <CardContent className="grid gap-3">
            <div className="flex flex-col gap-3 @lg:flex-row @lg:items-center @lg:justify-between">
              <div className="flex items-start gap-3">
                <Globe className={campaign.is_public ? "text-primary mt-0.5 size-5 shrink-0" : "text-muted-foreground mt-0.5 size-5 shrink-0"} aria-hidden />
                <div>
                  <p className="font-semibold">{campaign.is_public ? "Open to the public" : "Staff only"}</p>
                  <p className="text-muted-foreground text-sm">
                    {campaign.is_public
                      ? "Anyone with the link can see this campaign, sign up and take part. Public participants only see your public campaigns."
                      : "Only your team can see this campaign. Open it to the public to share it with customers, fans or ambassadors."}
                  </p>
                </div>
              </div>
              {!closedForEdits ? (
                <ActionForm action={setCampaignPublic} hidden={{ ...hidden, public: campaign.is_public ? "false" : "true" }} inlineMessage className="shrink-0">
                  {campaign.is_public ? (
                    <ConfirmSubmit size="sm" variant="outline" confirm="Make this campaign staff only? The public page stops working; people who already joined keep their points.">
                      Make staff only
                    </ConfirmSubmit>
                  ) : (
                    <Submit size="sm">Open to the public</Submit>
                  )}
                </ActionForm>
              ) : null}
            </div>
            {campaign.is_public && publicUrl ? (
              <div className="bg-secondary flex flex-col gap-2 rounded-lg p-3 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 truncate text-xs">{publicUrl}</code>
                <CopyButton value={publicUrl} />
                <Button asChild variant="ghost" size="sm">
                  <a href={publicUrl} target="_blank" rel="noopener noreferrer">Preview <ExternalLink /></a>
                </Button>
              </div>
            ) : null}
            {campaign.is_public && campaign.status === "draft" ? (
              <p className="text-warning text-sm">The public page goes live when you publish the campaign.</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {campaign.status !== "draft" && stats.submissions !== undefined ? (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <StatTile label="Link clicks" value={totalClicks} hint="Across all posts" />
          <StatTile label="Participants" value={stats.participants ?? 0} />
          <StatTile label="Submissions" value={stats.submissions ?? 0} />
          <StatTile label="Approved" value={stats.approved ?? 0} />
          <StatTile label="Points awarded" value={stats.points ?? 0} />
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Featured images and videos</CardTitle>
              <CardDescription>
                Show employees what they&apos;ll see on social media. The first item is the cover, used on the campaign card and invite preview.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              {media.length ? (
                <div className="grid grid-cols-2 gap-3 @xl:grid-cols-3">
                  {media.map((m, i) => (
                    <div key={m.id} className="relative">
                      <MediaTile item={m} />
                      {i === 0 ? <Badge className="absolute top-2 left-2">Cover</Badge> : null}
                      {editable ? (
                        <div className="mt-1.5 flex gap-1">
                          {i > 0 ? (
                            <ActionForm action={makeCover} hidden={{ ...hidden, id: m.id }} inlineMessage>
                              <Submit variant="ghost" size="sm" className="h-8 px-2 text-xs"><Star className="size-3.5" /> Cover</Submit>
                            </ActionForm>
                          ) : null}
                          <ActionForm action={deleteMedia} hidden={{ ...hidden, id: m.id }} inlineMessage>
                            <Submit variant="ghost" size="sm" className="h-8 px-2 text-xs"><Trash2 className="size-3.5" /> Remove</Submit>
                          </ActionForm>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">No media yet. Campaigns with a cover image get far more attention.</p>
              )}
              {editable ? (
                <div className="grid gap-4 border-t pt-5 @2xl:grid-cols-2">
                  <MediaUploader campaignId={campaign.id} orgId={ctx.orgId} />
                  <ActionForm action={addVideoLink} hidden={hidden} resetOnSuccess className="grid content-start gap-3">
                    <Field label="Or add a video link" name="url" type="url" placeholder="https://youtube.com/watch?v=…" required hint="YouTube and Vimeo play inline; Instagram or TikTok links open in the app." />
                    <Field label="Caption (optional)" name="caption" maxLength={200} />
                    <div><Submit variant="outline">Add video link</Submit></div>
                  </ActionForm>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquareQuote className="text-primary size-5" aria-hidden /> Ready-to-post captions
              </CardTitle>
              <CardDescription>Suggested words employees can copy in one tap when they share. The easier it is, the more people post.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {captions.length === 0 ? <p className="text-muted-foreground text-sm">No captions yet.</p> : null}
              {captions.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                  <p className="min-w-0 text-sm whitespace-pre-line">
                    {c.platform ? <span className="text-muted-foreground mr-1 text-xs font-semibold">{PLATFORM_LABELS[c.platform]}:</span> : null}
                    {c.body}
                    {c.hashtags ? <span className="text-primary"> {c.hashtags}</span> : null}
                  </p>
                  {editable ? (
                    <ActionForm action={deleteCaption} hidden={{ ...hidden, id: c.id }} inlineMessage>
                      <Submit variant="ghost" size="sm" className="size-8 p-0">
                        <Trash2 className="size-4" aria-label="Remove caption" />
                      </Submit>
                    </ActionForm>
                  ) : null}
                </div>
              ))}
              {editable ? (
                <div className="grid gap-4 border-t pt-4">
                  <ActionForm action={suggestCaptionsWithAI} hidden={hidden} className="flex flex-wrap items-end gap-3">
                    <Field label="Write 3 with AI for" name="ai_platform" className="min-w-40 flex-1">
                      <NativeSelect id="ai_platform" name="platform" options={[{ value: "", label: "Mixed platforms" }, ...PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABELS[p] }))]} />
                    </Field>
                    <Submit variant="outline" pendingText="Writing…">
                      <Sparkles aria-hidden /> Suggest captions
                    </Submit>
                  </ActionForm>
                  <ActionForm action={addCaption} hidden={hidden} className="grid gap-3">
                    <Field label="Or write your own" name="body">
                      <Textarea id="body" name="body" rows={2} maxLength={2200} required placeholder="Proud to share what my team has been working on…" />
                    </Field>
                    <div className="grid gap-3 @md:grid-cols-2">
                      <Field label="Hashtags" name="hashtags" placeholder="#Launch #ProudToWorkHere" maxLength={500} />
                      <Field label="Platform" name="caption_platform">
                        <NativeSelect id="caption_platform" name="platform" options={[{ value: "", label: "Any platform" }, ...PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABELS[p] }))]} />
                      </Field>
                    </div>
                    <div><Submit variant="outline">Add caption</Submit></div>
                  </ActionForm>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Posts and challenges</CardTitle>
              <CardDescription>Employees open each post, do the activity, then upload a screenshot.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              {plan.length && editable ? (
                <p className="bg-secondary/60 rounded-lg px-3 py-2 text-sm">
                  Template plan: each new post gets {plan.map((p) => `${ACTIVITY_LABELS[p.activity]} (${p.points} pts)`).join(", ")} automatically.
                </p>
              ) : null}
              {posts.length === 0 ? <p className="text-muted-foreground text-sm">No posts yet.</p> : null}
              {posts.map((post) => {
                const postChallenges = challenges.filter((c) => c.post_id === post.id);
                return (
                  <div key={post.id} className="rounded-xl border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {PLATFORM_LABELS[post.platform]}
                          {post.title ? ` · ${post.title}` : ""}
                        </p>
                        <a href={post.url} target="_blank" rel="noopener noreferrer" className="text-primary inline-flex max-w-full items-center gap-1 truncate text-sm hover:underline">
                          <span className="truncate">{post.url}</span> <ExternalLink className="size-3 shrink-0" />
                        </a>
                        <p className="text-muted-foreground mt-1 text-xs">
                          {Number(clicksByPost.get(post.id)?.clicks ?? 0)} clicks · {Number(clicksByPost.get(post.id)?.clickers ?? 0)} people opened it
                        </p>
                      </div>
                      {editable ? (
                        <ActionForm action={deletePost} hidden={{ ...hidden, id: post.id }} inlineMessage>
                          <Submit variant="ghost" size="sm" className="size-8 p-0">
                            <Trash2 className="size-4" aria-label="Remove post" />
                          </Submit>
                        </ActionForm>
                      ) : null}
                    </div>
                    <ul className="mt-3 grid gap-2">
                      {postChallenges.map((ch) => (
                        <li key={ch.id} className="bg-muted flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm">
                          <span>
                            <span className="font-medium">{ACTIVITY_LABELS[ch.activity]}</span>
                            {ch.instructions ? <span className="text-muted-foreground"> · {ch.instructions}</span> : null}
                            {ch.max_submissions > 1 ? <span className="text-muted-foreground"> · up to {ch.max_submissions}×</span> : null}
                          </span>
                          <span className="flex items-center gap-2">
                            <Badge variant="secondary">{ch.points} pts</Badge>
                            {editable ? (
                              <ActionForm action={deleteChallenge} hidden={{ ...hidden, id: ch.id }} inlineMessage>
                                <Submit variant="ghost" size="sm" className="size-7 p-0">
                                  <Trash2 className="size-3.5" aria-label="Remove challenge" />
                                </Submit>
                              </ActionForm>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {editable ? (
                      <ActionForm action={addChallenge} hidden={{ ...hidden, post_id: post.id }} className="mt-3 grid gap-2 @xl:grid-cols-[1fr_90px_1.4fr_auto] @xl:items-end" resetOnSuccess>
                        <label className="grid gap-1 text-xs">
                          <span className="text-muted-foreground">Activity</span>
                          <NativeSelect name="activity" options={ACTIVITIES.map((a) => ({ value: a, label: `${ACTIVITY_LABELS[a]} (${points[a as EngagementActivity]})` }))} defaultValue="like" />
                        </label>
                        <label className="grid gap-1 text-xs">
                          <span className="text-muted-foreground">Points</span>
                          <Input name="points" type="number" min={0} max={1000} defaultValue={points.like} />
                        </label>
                        <label className="grid gap-1 text-xs">
                          <span className="text-muted-foreground">Instructions (optional)</span>
                          <Input name="instructions" placeholder="e.g. Comment with a product you love" />
                        </label>
                        <Submit variant="outline">Add challenge</Submit>
                      </ActionForm>
                    ) : null}
                  </div>
                );
              })}
              {editable ? (
                <ActionForm action={addPost} hidden={hidden} className="grid gap-3 rounded-xl border border-dashed p-4" resetOnSuccess>
                  <p className="font-semibold">Add a social media post</p>
                  <div className="grid gap-3 @md:grid-cols-[150px_1fr]">
                    <NativeSelect name="platform" aria-label="Platform" options={PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABELS[p] }))} defaultValue="instagram" />
                    <Input name="url" type="url" placeholder="https://www.instagram.com/p/…" aria-label="Post link" required />
                  </div>
                  <div className="grid gap-3 @lg:grid-cols-[1fr_170px_auto]">
                    <Input name="title" placeholder="Post title (optional)" aria-label="Post title" />
                    <Input name="published_on" type="date" aria-label="Publication date" />
                    <Submit>Add post</Submit>
                  </div>
                </ActionForm>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Campaign details</CardTitle>
              {closed ? <CardDescription>This campaign is closed and read-only.</CardDescription> : null}
            </CardHeader>
            <CardContent>
              <ActionForm action={updateCampaign} hidden={hidden} className="grid gap-4">
                <CampaignFields
                  departments={departments}
                  campaign={campaign}
                  startsOn={isoToZonedDay(campaign.starts_at, tz)}
                  endsOn={isoToZonedDay(campaign.ends_at, tz)}
                  disabled={!editable}
                />
                {editable ? (
                  <div>
                    <Submit variant="outline">Save details</Submit>
                  </div>
                ) : null}
              </ActionForm>
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Rewards</CardTitle>
              <CardDescription>Prizes by finishing position. Payment happens outside EngageCore.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {rewards.length === 0 ? <p className="text-muted-foreground text-sm">No rewards yet.</p> : null}
              <ul className="grid gap-2">
                {rewards.map((r) => {
                  const w = winnerByReward.get(r.id);
                  return (
                    <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {ordinal(r.position)} · {r.name}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {[REWARD_TYPE_LABELS[r.reward_type], formatMoney(r.value, r.currency)].filter(Boolean).join(" · ")}
                          {w ? ` · Winner: ${names.get(w.user_id) ?? "member"} (${w.status})` : ""}
                        </p>
                      </div>
                      {manage && !w ? (
                        <ActionForm action={deleteReward} hidden={{ ...hidden, id: r.id }} inlineMessage>
                          <Submit variant="ghost" size="sm" className="size-7 p-0">
                            <Trash2 className="size-3.5" aria-label="Remove reward" />
                          </Submit>
                        </ActionForm>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {manage && campaign.status !== "cancelled" ? (
                <>
                  <ActionForm action={addReward} hidden={hidden} className="grid gap-3 rounded-lg border border-dashed p-3" resetOnSuccess>
                    <div className="grid grid-cols-[80px_1fr] gap-3">
                      <Field label="Position" name="position" type="number" min={1} max={100} defaultValue={rewards.length + 1} />
                      <Field label="Reward name" name="name" placeholder="First prize" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Type" name="reward_type">
                        <NativeSelect id="reward_type" name="reward_type" options={REWARD_TYPES.map((t) => ({ value: t, label: REWARD_TYPE_LABELS[t] }))} defaultValue="cash" />
                      </Field>
                      <Field label={`Value (${org?.reward_currency ?? "NGN"})`} name="value" inputMode="decimal" placeholder="50000" />
                    </div>
                    <div>
                      <Submit variant="outline" size="sm">Add reward</Submit>
                    </div>
                  </ActionForm>
                  {rewards.length ? (
                    <ActionForm action={announceWinners} hidden={hidden}>
                      <Submit variant="highlight" className="w-full">Calculate and announce winners</Submit>
                      <p className="text-muted-foreground mt-2 text-xs">Uses this campaign&apos;s points ledger. Winners are notified in the app.</p>
                    </ActionForm>
                  ) : null}
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Campaign leaderboard</CardTitle>
            </CardHeader>
            <CardContent>
              {leaderboard.length === 0 ? (
                <EmptyState title="No points yet" body="Approved submissions will rank here." />
              ) : (
                <ol className="grid gap-2 text-sm">
                  {leaderboard.map((r) => (
                    <li key={r.user_id} className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="text-muted-foreground w-6 text-right font-semibold">{r.rank}</span>
                        <span className="truncate">{r.full_name}</span>
                      </span>
                      <span className="font-semibold">{r.points} pts</span>
                    </li>
                  ))}
                </ol>
              )}
              <Link href={`/admin/leaderboard?campaign=${campaign.id}`} className="text-primary mt-4 inline-block text-sm font-medium hover:underline">
                Full leaderboard →
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
