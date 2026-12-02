import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";

import { EmptyState, SubmissionBadge, Table, Tabs, Td, Th } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ACTIVITY_LABELS, PLATFORM_LABELS, formatDateTime } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Submission, SubmissionStatus, TeamMember } from "@/types/database";

export const metadata: Metadata = { title: "Submissions" };

const VIEWS: Record<string, { label: string; statuses: SubmissionStatus[] | null }> = {
  queue: { label: "Needs review", statuses: ["ai_matched", "pending_review", "processing"] },
  approved: { label: "Approved", statuses: ["approved"] },
  rejected: { label: "Rejected", statuses: ["rejected", "resubmission_required"] },
  all: { label: "All", statuses: null },
};

export default async function SubmissionsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const ctx = await orgContext("admin", "submissions.review");
  const { view: v } = await searchParams;
  const view = v && v in VIEWS ? v : "queue";
  const supabase = await createClient();
  let q = supabase
    .from("submissions")
    .select("*, campaigns(title)")
    .eq("organisation_id", ctx.orgId)
    .order("submitted_at", { ascending: view !== "queue" ? false : true })
    .limit(200);
  const statuses = VIEWS[view].statuses;
  if (statuses) q = q.in("status", statuses);
  const [{ data }, { data: team }] = await Promise.all([q, supabase.rpc("get_team", { p_org: ctx.orgId })]);
  const subs = (data ?? []) as (Submission & { campaigns: { title: string } | null })[];
  const people = new Map(((team ?? []) as TeamMember[]).map((m) => [m.user_id, m]));

  return (
    <>
      <PageHeader
        title="Submissions"
        description="AI checks every screenshot first. You make the final call: only approved submissions earn points."
        actions={
          <Button asChild variant="outline" size="sm">
            <a download href="/admin/export/submissions">
              <Download /> Export CSV
            </a>
          </Button>
        }
      />
      <Tabs active={view} items={Object.entries(VIEWS).map(([key, x]) => ({ key, label: x.label, href: key === "queue" ? "/admin/submissions" : `/admin/submissions?view=${key}` }))} />
      {subs.length === 0 ? (
        <EmptyState title={view === "queue" ? "All caught up" : "Nothing here yet"} body={view === "queue" ? "New submissions will appear here." : undefined} />
      ) : (
        <Card>
          <CardContent>
            <Table minWidth={720}>
              <thead>
                <tr>
                  <Th>Employee</Th>
                  <Th>Campaign</Th>
                  <Th>Challenge</Th>
                  <Th>Submitted</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {subs.map((s) => {
                  const p = people.get(s.user_id);
                  return (
                    <tr key={s.id}>
                      <Td>
                        <p className="font-medium">{p?.full_name || p?.email || "Member"}</p>
                        <p className="text-muted-foreground text-xs">{p?.department ?? ""}</p>
                      </Td>
                      <Td>{s.campaigns?.title}</Td>
                      <Td>
                        {PLATFORM_LABELS[s.platform]} · {ACTIVITY_LABELS[s.activity]}
                      </Td>
                      <Td className="text-muted-foreground">{formatDateTime(s.submitted_at)}</Td>
                      <Td>
                        <SubmissionBadge status={s.status} />
                        {s.duplicate_of ? <p className="text-destructive mt-1 text-xs font-medium">Duplicate image</p> : null}
                      </Td>
                      <Td className="text-right">
                        <Button asChild size="sm" variant={statuses?.includes("pending_review") ? "default" : "outline"}>
                          <Link href={`/admin/submissions/${s.id}`}>{["approved", "rejected", "resubmission_required"].includes(s.status) ? "View" : "Review"}</Link>
                        </Button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
