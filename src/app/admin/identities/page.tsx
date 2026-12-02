import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";

import { ActionForm, Submit } from "@/components/common/action-form";
import { EmptyState, IdentityBadge, Tabs } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { PLATFORM_LABELS, formatDate } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { SocialAccount, SocialPlatform, TeamMember } from "@/types/database";

import { reviewIdentity } from "./actions";

export const metadata: Metadata = { title: "Social identities" };

function profileUrl(platform: SocialPlatform, username: string): string | null {
  const u = encodeURIComponent(username.replace(/^@/, ""));
  switch (platform) {
    case "instagram":
      return `https://www.instagram.com/${u}/`;
    case "tiktok":
      return `https://www.tiktok.com/@${u}`;
    case "linkedin":
      return /\s/.test(username) ? null : `https://www.linkedin.com/in/${u}/`;
    default:
      return null;
  }
}

export default async function IdentitiesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const ctx = await orgContext("admin", "submissions.review");
  const { view = "pending" } = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("social_accounts").select("*").eq("organisation_id", ctx.orgId).eq("is_current", true);
  if (view !== "all") q = q.eq("status", "pending");
  const [{ data }, { data: team }] = await Promise.all([
    q.order("created_at", { ascending: true }),
    supabase.rpc("get_team", { p_org: ctx.orgId }),
  ]);
  const accounts = (data ?? []) as SocialAccount[];
  const people = new Map(((team ?? []) as TeamMember[]).map((m) => [m.user_id, m]));

  return (
    <>
      <PageHeader
        title="Social identities"
        description="Check that each employee owns the account they registered: open the profile and look for their verification code in the bio."
      />
      <Tabs
        active={view === "all" ? "all" : "pending"}
        items={[
          { key: "pending", label: "Awaiting verification", href: "/admin/identities" },
          { key: "all", label: "All identities", href: "/admin/identities?view=all" },
        ]}
      />
      {accounts.length === 0 ? (
        <EmptyState title={view === "all" ? "No identities registered yet" : "Nothing to verify"} body="Employees register their usernames under Social accounts." />
      ) : (
        <Card>
          <CardContent>
            <ul className="divide-y">
              {accounts.map((a) => {
                const person = people.get(a.user_id);
                const url = profileUrl(a.platform, a.username);
                return (
                  <li key={a.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 md:flex-row md:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {person?.full_name || person?.email || "Member"}{" "}
                        <span className="text-muted-foreground font-normal">· {PLATFORM_LABELS[a.platform]}</span>
                      </p>
                      <p className="text-sm">
                        <span className="font-semibold">{a.username}</span>
                        <span className="text-muted-foreground"> · code </span>
                        <code className="font-bold">{a.verification_code}</code>
                        <span className="text-muted-foreground"> · {formatDate(a.created_at)}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <IdentityBadge status={a.status} />
                      {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className="text-primary inline-flex items-center gap-1 text-sm font-medium hover:underline">
                          Open profile <ExternalLink className="size-3.5" />
                        </a>
                      ) : null}
                      {a.status === "pending" && a.user_id !== ctx.userId ? (
                        <>
                          <ActionForm action={reviewIdentity} hidden={{ id: a.id, decision: "verify" }} inlineMessage>
                            <Submit size="sm">Verify</Submit>
                          </ActionForm>
                          <ActionForm action={reviewIdentity} hidden={{ id: a.id, decision: "reject" }} inlineMessage>
                            <Submit size="sm" variant="outline">Reject</Submit>
                          </ActionForm>
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
