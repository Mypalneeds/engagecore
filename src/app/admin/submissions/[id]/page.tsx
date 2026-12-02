import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, Check, X } from "lucide-react";

import { ActionForm, Submit } from "@/components/common/action-form";
import { SubmissionBadge } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ACTIVITY_LABELS, PLATFORM_LABELS, formatDateTime } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { AiVerification, Challenge, SocialAccount, Submission, TeamMember } from "@/types/database";

import { rerunAi, reviewSubmission } from "../actions";

export const metadata: Metadata = { title: "Review submission" };

function Check3({ ok, label }: { ok: boolean | null; label: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {ok === null ? (
        <span className="bg-muted size-4 rounded-full" />
      ) : ok ? (
        <Check className="text-success size-4" />
      ) : (
        <X className="text-destructive size-4" />
      )}
      {label}
    </li>
  );
}

export default async function SubmissionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await orgContext("admin", "submissions.review");
  const supabase = await createClient();
  const { data } = await supabase.from("submissions").select("*, campaigns(title, status)").eq("id", id).eq("organisation_id", ctx.orgId).maybeSingle();
  if (!data) notFound();
  const s = data as Submission & { campaigns: { title: string; status: string } | null };

  const [aiRes, chRes, accRes, teamRes, urlRes, dupRes] = await Promise.all([
    supabase.from("ai_verifications").select("*").eq("submission_id", id).order("created_at", { ascending: false }).limit(1),
    supabase.from("challenges").select("*").eq("id", s.challenge_id).single(),
    supabase.from("social_accounts").select("*").eq("organisation_id", ctx.orgId).eq("user_id", s.user_id).eq("platform", s.platform).eq("is_current", true).maybeSingle(),
    supabase.rpc("get_team", { p_org: ctx.orgId }),
    supabase.storage.from("evidence").createSignedUrl(s.screenshot_path, 600),
    s.duplicate_of ? supabase.from("submissions").select("id, user_id, submitted_at").eq("id", s.duplicate_of).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const ai = ((aiRes.data ?? [])[0] ?? null) as AiVerification | null;
  const ch = chRes.data as Challenge | null;
  const account = accRes.data as SocialAccount | null;
  const people = new Map(((teamRes.data ?? []) as TeamMember[]).map((m) => [m.user_id, m]));
  const person = people.get(s.user_id);
  const dup = dupRes.data as { id: string; user_id: string; submitted_at: string } | null;
  const decided = ["approved", "rejected"].includes(s.status);
  const own = s.user_id === ctx.userId;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/submissions", label: "Submissions" }}
        title={`${person?.full_name || "Member"} · ${ACTIVITY_LABELS[s.activity]} on ${PLATFORM_LABELS[s.platform]}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <SubmissionBadge status={s.status} /> {s.campaigns?.title} · {formatDateTime(s.submitted_at)}
            {ch ? <Badge variant="secondary">{ch.points} pts</Badge> : null}
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Screenshot</CardTitle>
            <CardDescription>Private link, valid for 10 minutes.</CardDescription>
          </CardHeader>
          <CardContent>
            {urlRes.data?.signedUrl ? (
              <a href={urlRes.data.signedUrl} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={urlRes.data.signedUrl} alt="Submitted evidence" className="bg-muted max-h-[70vh] w-full rounded-lg object-contain" />
              </a>
            ) : (
              <p className="text-muted-foreground text-sm">The screenshot couldn&apos;t be loaded.</p>
            )}
            {s.note ? <p className="bg-muted mt-4 rounded-lg p-3 text-sm">Employee note: “{s.note}”</p> : null}
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          {dup ? (
            <div className="border-destructive/30 bg-danger-soft text-destructive flex gap-3 rounded-xl border p-4 text-sm">
              <AlertTriangle className="size-5 shrink-0" />
              <p>
                This exact image was already submitted by{" "}
                <span className="font-semibold">{dup.user_id === s.user_id ? "the same employee" : people.get(dup.user_id)?.full_name || "another member"}</span> on{" "}
                {formatDateTime(dup.submitted_at)}.
              </p>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>EngageCore AI</CardTitle>
              <CardDescription>
                {ai?.succeeded
                  ? `${ai.model ?? "AI"} · ${ai.confidence ?? 0}% confidence`
                  : ai?.error && ai.error !== "skipped"
                    ? ai.error
                    : s.status === "processing"
                      ? "Waiting for the AI check."
                      : "No AI result."}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Registered {PLATFORM_LABELS[s.platform]}</dt>
                  <dd className="font-semibold">{account?.username ?? "None"}</dd>
                  {account ? <dd className="text-muted-foreground text-xs">{account.status}</dd> : null}
                </div>
                <div>
                  <dt className="text-muted-foreground">Username in screenshot</dt>
                  <dd className="font-semibold">{ai?.detected_username ?? "—"}</dd>
                </div>
              </dl>
              {ai?.succeeded ? (
                <ul className="grid gap-2">
                  <Check3 ok={ai.platform_match} label={`Platform: ${ai.detected_platform ?? "unknown"}`} />
                  <Check3 ok={ai.username_match} label="Username matches registered identity" />
                  <Check3 ok={ai.activity_match} label={`Activity: ${ai.detected_activity ?? "unknown"}`} />
                  <Check3 ok={ai.action_completed} label="Action appears completed" />
                </ul>
              ) : null}
              {ai?.post_context ? <p className="text-muted-foreground text-sm">Post: {ai.post_context}</p> : null}
              {ai?.decision_reasons?.length ? (
                <ul className="text-warning list-disc pl-5 text-sm">
                  {ai.decision_reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              ) : null}
              {ai?.inconsistencies?.length ? (
                <ul className="text-destructive list-disc pl-5 text-sm">
                  {ai.inconsistencies.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              ) : null}
              <p className="text-muted-foreground text-xs">An AI result is not proof the screenshot is authentic.</p>
              {s.status === "processing" ? (
                <ActionForm action={rerunAi} hidden={{ id: s.id }}>
                  <Submit variant="outline" size="sm" pendingText="Checking…">Run AI check now</Submit>
                </ActionForm>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Decision</CardTitle>
              {decided ? (
                <CardDescription>
                  {s.status === "approved" ? `Approved · ${s.points_awarded} points awarded` : "Rejected"} · {formatDateTime(s.reviewed_at)}
                  {s.review_note ? ` · “${s.review_note}”` : ""}
                </CardDescription>
              ) : own ? (
                <CardDescription>You can&apos;t review your own submission.</CardDescription>
              ) : null}
            </CardHeader>
            {!decided && !own ? (
              <CardContent>
                <ActionForm action={reviewSubmission} hidden={{ id: s.id }} className="grid gap-3">
                  <Textarea name="note" rows={2} placeholder="Note for the employee (required to reject or request resubmission)" />
                  <div className="flex flex-wrap gap-2">
                    <Submit name="decision" value="approved" pendingText="Saving…">
                      <Check /> Approve
                    </Submit>
                    <Submit name="decision" value="resubmission_required" variant="outline">Request resubmission</Submit>
                    <Submit name="decision" value="rejected" variant="destructive">Reject</Submit>
                  </div>
                </ActionForm>
              </CardContent>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}
