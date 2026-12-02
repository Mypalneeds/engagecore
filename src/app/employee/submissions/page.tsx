import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState, SubmissionBadge, Table, Td, Th } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ACTIVITY_LABELS, PLATFORM_LABELS, formatDateTime } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Submission } from "@/types/database";

export const metadata: Metadata = { title: "My submissions" };

export default async function MySubmissionsPage() {
  const ctx = await orgContext("employee");
  const supabase = await createClient();
  const { data } = await supabase
    .from("submissions")
    .select("*, campaigns(title)")
    .eq("organisation_id", ctx.orgId)
    .eq("user_id", ctx.userId)
    .order("submitted_at", { ascending: false })
    .limit(200);
  const subs = (data ?? []) as (Submission & { campaigns: { title: string } | null })[];

  return (
    <>
      <PageHeader title="My submissions" description="Track every piece of evidence you've submitted." />
      {subs.length === 0 ? (
        <EmptyState title="No submissions yet" body="Open a campaign and upload a screenshot to get started." />
      ) : (
        <Card>
          <CardContent>
            <Table>
              <thead>
                <tr>
                  <Th>Campaign</Th>
                  <Th>Challenge</Th>
                  <Th>Submitted</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Points</Th>
                </tr>
              </thead>
              <tbody>
                {subs.map((s) => (
                  <tr key={s.id}>
                    <Td>
                      <Link href={`/employee/campaigns/${s.campaign_id}`} className="font-medium hover:underline">
                        {s.campaigns?.title ?? "Campaign"}
                      </Link>
                    </Td>
                    <Td>
                      {PLATFORM_LABELS[s.platform]} {ACTIVITY_LABELS[s.activity].toLowerCase()}
                    </Td>
                    <Td className="text-muted-foreground">{formatDateTime(s.submitted_at)}</Td>
                    <Td>
                      <SubmissionBadge status={s.status} />
                      {s.review_note ? <p className="text-muted-foreground mt-1 max-w-xs text-xs">“{s.review_note}”</p> : null}
                    </Td>
                    <Td className="text-right font-semibold">{s.points_awarded || "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
