import type { Metadata } from "next";
import { Activity, Building2, Megaphone, ScanSearch, Upload, Users } from "lucide-react";

import { ActionForm, ConfirmSubmit, Submit } from "@/components/common/action-form";
import { StatTile, Table, Td, Th } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireArea } from "@/lib/auth/context";
import { formatDate } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import type { OrgStatus } from "@/types/database";

import { setOrganisationStatus } from "./actions";

export const metadata: Metadata = { title: "Platform overview" };

type OrgRow = {
  organisation_id: string; name: string; status: OrgStatus; industry: string | null; company_size: string | null;
  owner_email: string; members: number; employees: number; admins: number; campaigns: number; active_campaigns: number;
  submissions: number; ai_checks: number; last_activity: string | null; created_at: string;
};
type UsageRow = { day: string; checks: number; failures: number; avg_latency_ms: number | null };

const sum = (rows: OrgRow[], k: keyof OrgRow) => rows.reduce((t, r) => t + Number(r[k] ?? 0), 0);

export default async function SuperAdminPage() {
  await requireArea("super-admin");
  const supabase = await createClient();
  // Aggregates only: platform admins see counts per workspace, never employee evidence (PRD §5.4).
  const [{ data, error }, { data: usage }] = await Promise.all([
    supabase.rpc("platform_overview"),
    supabase.rpc("platform_ai_usage", { p_days: 30 }),
  ]);
  const orgs = (data ?? []) as OrgRow[];
  const days = (usage ?? []) as UsageRow[];
  const active = orgs.filter((o) => o.status === "active").length;
  const checks30 = days.reduce((t, d) => t + Number(d.checks), 0);
  const failures30 = days.reduce((t, d) => t + Number(d.failures), 0);
  const maxDay = Math.max(1, ...days.map((d) => Number(d.checks) + Number(d.failures)));
  const latency = days.filter((d) => d.avg_latency_ms != null);
  const avgLatency = latency.length ? Math.round(latency.reduce((t, d) => t + Number(d.avg_latency_ms), 0) / latency.length) : null;

  return (
    <>
      <PageHeader title="Platform overview" description="Every workspace on EngageCore, with team sizes and activity." />
      {error ? (
        <Card className="mb-6 border-destructive/40">
          <CardContent className="text-destructive text-sm">
            Couldn&apos;t load platform data. If you just deployed, make sure the latest database migration has been run.
          </CardContent>
        </Card>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Organisations" value={orgs.length} hint={`${active} active · ${orgs.length - active} suspended`} icon={Building2} tone="blue" />
        <StatTile label="Staff on the platform" value={sum(orgs, "members")} hint={`${sum(orgs, "employees")} employees · ${sum(orgs, "admins")} admins & managers`} icon={Users} tone="green" />
        <StatTile label="Campaigns" value={sum(orgs, "campaigns")} hint={`${sum(orgs, "active_campaigns")} live right now`} icon={Megaphone} tone="orange" />
        <StatTile label="Submissions" value={sum(orgs, "submissions")} hint={`${sum(orgs, "ai_checks")} AI checks completed`} icon={Upload} />
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Organisations</CardTitle>
          <CardDescription>Newest first. Suspending a workspace blocks its members from signing in to it until you reactivate it.</CardDescription>
        </CardHeader>
        <CardContent>
          {orgs.length === 0 ? (
            <p className="text-muted-foreground text-sm">No organisations have registered yet.</p>
          ) : (
            <Table minWidth={980}>
              <thead>
                <tr>
                  <Th>Organisation</Th><Th>Staff</Th><Th>Employees</Th><Th>Admins</Th><Th>Campaigns</Th><Th>Submissions</Th>
                  <Th>Last activity</Th><Th>Status</Th><Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {orgs.map((o) => (
                  <tr key={o.organisation_id}>
                    <Td>
                      <p className="font-medium">{o.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {[o.industry, o.company_size ? `${o.company_size} staff` : null, `joined ${formatDate(o.created_at)}`].filter(Boolean).join(" · ")}
                      </p>
                      <p className="text-muted-foreground text-xs">{o.owner_email}</p>
                    </Td>
                    <Td className="font-semibold">{o.members}</Td>
                    <Td>{o.employees}</Td>
                    <Td>{o.admins}</Td>
                    <Td>{o.campaigns} <span className="text-muted-foreground text-xs">({o.active_campaigns} live)</span></Td>
                    <Td>{o.submissions}</Td>
                    <Td className="text-muted-foreground">{formatDate(o.last_activity)}</Td>
                    <Td>
                      <Badge variant={o.status === "active" ? "success" : "destructive"} className="capitalize">{o.status}</Badge>
                    </Td>
                    <Td className="text-right">
                      <ActionForm action={setOrganisationStatus} hidden={{ org: o.organisation_id, status: o.status === "active" ? "suspended" : "active" }} inlineMessage>
                        {o.status === "active" ? (
                          <ConfirmSubmit size="sm" variant="outline" confirm={`Suspend ${o.name}? Its members lose access until you reactivate it.`}>
                            Suspend
                          </ConfirmSubmit>
                        ) : (
                          <Submit size="sm">Reactivate</Submit>
                        )}
                      </ActionForm>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>AI verification, last 30 days</CardTitle>
          <CardDescription>Screenshot checks across all workspaces, to keep an eye on the free Groq quota.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-5 grid gap-4 sm:grid-cols-3">
            <StatTile label="Checks" value={checks30} icon={ScanSearch} tone="blue" />
            <StatTile label="Failed calls" value={failures30} hint="These went to human review" icon={Activity} tone={failures30 ? "orange" : "default"} />
            <StatTile label="Average time" value={avgLatency != null ? `${(avgLatency / 1000).toFixed(1)}s` : "—"} />
          </div>
          {days.length === 0 ? (
            <p className="text-muted-foreground text-sm">No AI checks yet.</p>
          ) : (
            <div className="flex h-32 items-end gap-1" role="img" aria-label="AI checks per day">
              {days.map((d) => {
                const total = Number(d.checks) + Number(d.failures);
                return (
                  <div key={d.day} className="flex h-full flex-1 flex-col justify-end" title={`${formatDate(d.day)}: ${d.checks} checks, ${d.failures} failed`}>
                    {Number(d.failures) > 0 ? <div className="bg-highlight rounded-t-sm" style={{ height: `${(Number(d.failures) / maxDay) * 100}%` }} /> : null}
                    <div className={`bg-primary ${Number(d.failures) > 0 ? "" : "rounded-t-sm"}`} style={{ height: `${(Number(d.checks) / maxDay) * 100}%`, minHeight: total ? 2 : 0 }} />
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
