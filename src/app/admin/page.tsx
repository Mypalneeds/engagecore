import type { Metadata } from "next";

import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireArea } from "@/lib/auth/context";
import { CAPABILITIES, ROLE_LABELS, can, type Capability } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/types/database";

export const metadata: Metadata = { title: "Organisation overview" };

const CAPABILITY_LABELS: Record<Capability, string> = {
  "organisation.manage": "Manage organisation settings",
  "members.manage": "Manage administrators and employees",
  "campaigns.manage": "Create and manage campaigns",
  "submissions.review": "Review and approve evidence",
  "campaigns.participate": "Take part in campaigns",
};

const ACTION_LABELS: Record<string, string> = {
  "organisation.registered": "Organisation registered",
};

export default async function AdminOverviewPage() {
  const ctx = await requireArea("admin");
  const { role, organisation } = ctx.activeMembership!;
  const supabase = await createClient();

  const [orgRes, membersRes, auditRes] = await Promise.all([
    supabase.from("organisations").select("*").eq("id", organisation.id).single(),
    supabase.from("organisation_members").select("role").eq("organisation_id", organisation.id).eq("status", "active"),
    can(role, "organisation.manage")
      ? supabase
          .from("audit_logs")
          .select("id, action, created_at")
          .eq("organisation_id", organisation.id)
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] as { id: number; action: string; created_at: string }[] }),
  ]);

  const org = orgRes.data;
  const counts = (membersRes.data ?? []).reduce<Partial<Record<OrgRole, number>>>((acc, m) => {
    acc[m.role] = (acc[m.role] ?? 0) + 1;
    return acc;
  }, {});
  const totalMembers = membersRes.data?.length ?? 0;
  const firstName = ctx.profile?.full_name?.split(" ")[0];
  const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: org?.time_zone });

  return (
    <>
      <PageHeader
        title={firstName ? `Welcome, ${firstName}` : "Welcome"}
        description={`You're signed in to ${organisation.name} as ${ROLE_LABELS[role]}.`}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Organisation</CardTitle>
            <CardDescription>Your workspace details.</CardDescription>
          </CardHeader>
          <CardContent>
            {org ? (
              <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                <Detail label="Company name" value={org.name} />
                <Detail label="Status" value={<Badge variant={org.status === "active" ? "success" : "destructive"} className="capitalize">{org.status}</Badge>} />
                <Detail label="Business email" value={org.business_email} />
                <Detail label="Contact person" value={org.contact_person} />
                <Detail label="Industry" value={org.industry ?? "Not set"} />
                <Detail label="Company size" value={org.company_size ? `${org.company_size} employees` : "Not set"} />
                <Detail label="Time zone" value={org.time_zone} />
                <Detail label="Reward currency" value={org.reward_currency} />
              </dl>
            ) : (
              <p className="text-muted-foreground text-sm">Organisation details are unavailable.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team</CardTitle>
            <CardDescription>
              {totalMembers} active {totalMembers === 1 ? "member" : "members"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3 text-sm">
              {(Object.keys(ROLE_LABELS) as OrgRole[]).map((r) => (
                <li key={r} className="flex items-center justify-between">
                  <span className="text-muted-foreground">{ROLE_LABELS[r]}</span>
                  <span className="font-semibold">{counts[r] ?? 0}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your permissions</CardTitle>
            <CardDescription>{ROLE_LABELS[role]}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {(Object.keys(CAPABILITIES) as Capability[])
                .filter((c) => can(role, c))
                .map((c) => (
                  <li key={c} className="flex items-center gap-2">
                    <span className="bg-success size-1.5 rounded-full" aria-hidden />
                    {CAPABILITY_LABELS[c]}
                  </li>
                ))}
            </ul>
          </CardContent>
        </Card>

        {can(role, "organisation.manage") ? (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>From your organisation&apos;s audit log.</CardDescription>
            </CardHeader>
            <CardContent>
              {auditRes.data && auditRes.data.length > 0 ? (
                <ul className="divide-y text-sm">
                  {auditRes.data.map((entry) => (
                    <li key={entry.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:justify-between">
                      <span className="font-medium">{ACTION_LABELS[entry.action] ?? entry.action}</span>
                      <span className="text-muted-foreground">{fmt.format(new Date(entry.created_at))}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">No activity yet.</p>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{value}</dd>
    </div>
  );
}
