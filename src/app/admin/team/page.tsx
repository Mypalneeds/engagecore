import type { Metadata } from "next";
import { FileUp, Globe, Lock, Trash2 } from "lucide-react";

import { ActionForm, Submit } from "@/components/common/action-form";
import { EmptyState, Field, Initials } from "@/components/common/bits";
import { CopyButton } from "@/components/common/copy-button";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { publicEnv } from "@/lib/env";
import { formatDate } from "@/lib/labels";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Department, Invitation, OrgRole, TeamMember } from "@/types/database";

import { addDepartment, deleteDepartment, importMembers, revokeInvitation, updateMember } from "./actions";
import { InviteForm, PublicInviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const ctx = await orgContext("admin", "members.manage");
  const supabase = await createClient();
  const [teamRes, invRes, deptRes, campRes] = await Promise.all([
    supabase.rpc("get_team", { p_org: ctx.orgId }),
    supabase
      .from("invitations")
      .select("*")
      .eq("organisation_id", ctx.orgId)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    supabase.from("departments").select("*").eq("organisation_id", ctx.orgId).order("name"),
    supabase.from("campaigns").select("id, title, status").eq("organisation_id", ctx.orgId).in("status", ["draft", "active", "paused"]).order("starts_at", { ascending: false }),
  ]);
  const campaignRows = (campRes.data ?? []) as { id: string; title: string; status: string }[];
  const campaignOptions = campaignRows.map((c) => ({ value: c.id, label: c.status === "active" ? c.title : `${c.title} (${c.status})` }));
  const campaignTitle = new Map(campaignRows.map((c) => [c.id, c.title]));
  const team = (teamRes.data ?? []) as TeamMember[];
  const allInvites = (invRes.data ?? []) as Invitation[];
  const now = Date.now();
  const publicLinks = allInvites.filter((i) => i.is_public && new Date(i.expires_at).getTime() > now);
  const invitations = allInvites.filter((i) => !i.is_public);
  const departments = (deptRes.data ?? []) as Department[];
  const deptOptions = departments.map((d) => ({ value: d.id, label: d.name }));
  const roleOptions = (Object.keys(ROLE_LABELS) as OrgRole[])
    .filter((r) => r !== "participant" && (ctx.role === "owner" || r !== "owner"))
    .map((r) => ({ value: r, label: ROLE_LABELS[r] }));
  const base = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const memberCount = (id: string) => team.filter((m) => m.department_id === id).length;

  return (
    <>
      <PageHeader
        title="Team"
        description={`${team.filter((m) => m.status === "active" && m.role !== "participant").length} active staff · ${team.filter((m) => m.role === "participant").length} public participants · ${invitations.length} pending invitations · ${publicLinks.length} public links`}
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="text-primary size-4" /> Public invite link
            </CardTitle>
            <CardDescription>
              One link for many people. Post it in your staff WhatsApp group or intranet: anyone who opens it can sign up and
              join as an <strong>Employee</strong>. Revoke it any time.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <PublicInviteForm departments={deptOptions} campaigns={campaignOptions} />
            {publicLinks.length ? (
              <ul className="divide-y border-t pt-2">
                {publicLinks.map((inv) => (
                  <li key={inv.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {inv.uses} joined{inv.max_uses ? ` of ${inv.max_uses}` : ""}
                        {inv.max_uses && inv.uses >= inv.max_uses ? <Badge variant="warning" className="ml-2">Full</Badge> : null}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {[inv.campaign_id ? `Campaign: ${campaignTitle.get(inv.campaign_id) ?? "ended"}` : null, inv.department_id ? deptName.get(inv.department_id) : null, `expires ${formatDate(inv.expires_at)}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <CopyButton value={`${base}/join/${inv.token}`} />
                      <ActionForm action={revokeInvitation} hidden={{ id: inv.id }} inlineMessage>
                        <Submit variant="ghost" size="sm">Revoke</Submit>
                      </ActionForm>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="text-primary size-4" /> Private invite
            </CardTitle>
            <CardDescription>
              A personal link for one person that works once. Use this to add <strong>admins</strong>, marketing managers and
              reviewers: those links only work for the email you enter.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <InviteForm departments={deptOptions} roles={roleOptions} campaigns={campaignOptions} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileUp className="text-primary size-4" /> Import from CSV
            </CardTitle>
            <CardDescription>
              Columns: <code>full_name, email, department, employee_id, job_title, role</code>. Only a name or email is
              required. New departments are created automatically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={importMembers} className="grid gap-4" resetOnSuccess>
              <Field label="CSV file" name="file">
                <Input id="file" name="file" type="file" accept=".csv,text/csv" />
              </Field>
              <Field label="…or paste CSV" name="csv">
                <Textarea
                  id="csv"
                  name="csv"
                  rows={4}
                  placeholder={"full_name,email,department\nMichael Johnson,michael@company.com,Sales"}
                />
              </Field>
              <div>
                <Submit pendingText="Importing…">Import people</Submit>
              </div>
            </ActionForm>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Pending private invitations</CardTitle>
          <CardDescription>Each link works once and stays valid for 30 days.</CardDescription>
        </CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <p className="text-muted-foreground text-sm">No pending invitations.</p>
          ) : (
            <ul className="divide-y">
              {invitations.map((inv) => (
                <li key={inv.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{inv.full_name || inv.email || "Open invitation"}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[inv.email, ROLE_LABELS[inv.role], inv.campaign_id ? `Campaign: ${campaignTitle.get(inv.campaign_id) ?? "ended"}` : null, inv.department_id ? deptName.get(inv.department_id) : null, `expires ${formatDate(inv.expires_at)}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <CopyButton value={`${base}/join/${inv.token}`} />
                    <ActionForm action={revokeInvitation} hidden={{ id: inv.id }} inlineMessage>
                      <Submit variant="ghost" size="sm">Revoke</Submit>
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>Change roles, departments and access. Deactivated members can&apos;t sign in to the workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          {team.length === 0 ? (
            <EmptyState title="No members yet" />
          ) : (
            <ul className="divide-y">
              {team.map((m) => {
                const self = m.user_id === ctx.userId;
                return (
                  <li key={m.member_id} className="py-4 first:pt-0 last:pb-0">
                    <ActionForm action={updateMember} hidden={{ member_id: m.member_id }}>
                      <div className="grid gap-3 @4xl:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_auto] @4xl:items-end">
                        <div className="flex min-w-0 items-center gap-3">
                          <Initials name={m.full_name || m.email} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {m.full_name || "—"} {self ? <span className="text-muted-foreground text-xs">(you)</span> : null}
                            </p>
                            <p className="text-muted-foreground truncate text-xs">
                              {m.email} · {m.total_points} pts · {m.identities} social
                            </p>
                          </div>
                          {m.status === "inactive" ? <Badge variant="destructive">Inactive</Badge> : null}
                        </div>
                        <label className="grid gap-1 text-xs">
                          <span className="text-muted-foreground">Role</span>
                          <NativeSelect name="role" options={roleOptions.some((o) => o.value === m.role) ? roleOptions : [...roleOptions, { value: m.role, label: ROLE_LABELS[m.role] }]} defaultValue={m.role} disabled={self} />
                        </label>
                        <label className="grid gap-1 text-xs">
                          <span className="text-muted-foreground">Department</span>
                          <NativeSelect name="department_id" options={deptOptions} placeholder="None" defaultValue={m.department_id ?? ""} />
                        </label>
                        <label className="grid gap-1 text-xs">
                          <span className="text-muted-foreground">Employee ID</span>
                          <Input name="employee_code" defaultValue={m.employee_code ?? ""} />
                        </label>
                        <label className="grid gap-1 text-xs">
                          <span className="text-muted-foreground">Access</span>
                          <NativeSelect
                            name="status"
                            options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }]}
                            defaultValue={m.status}
                            disabled={self}
                          />
                        </label>
                        <input type="hidden" name="job_title" value={m.job_title ?? ""} />
                        <Submit variant="outline">Save</Submit>
                      </div>
                    </ActionForm>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Departments</CardTitle>
          <CardDescription>Used for campaign targeting and department leaderboards.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ActionForm action={addDepartment} className="flex max-w-md gap-2" resetOnSuccess>
            <Input name="name" placeholder="e.g. Sales" aria-label="Department name" />
            <Submit>Add</Submit>
          </ActionForm>
          {departments.length ? (
            <ul className="flex flex-wrap gap-2">
              {departments.map((d) => (
                <li key={d.id} className="flex items-center gap-1 rounded-full border bg-white py-1 pr-1 pl-3 text-sm">
                  {d.name}
                  <span className="text-muted-foreground text-xs">({memberCount(d.id)})</span>
                  <ActionForm action={deleteDepartment} hidden={{ id: d.id }} inlineMessage>
                    <Submit variant="ghost" size="sm" className="size-7 p-0">
                      <Trash2 className="size-3.5" aria-label={`Delete ${d.name}`} />
                    </Submit>
                  </ActionForm>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
