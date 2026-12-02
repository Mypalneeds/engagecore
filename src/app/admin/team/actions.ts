"use server";

import { revalidatePath } from "next/cache";

import { parseCsv } from "@/lib/csv";
import { publicEnv } from "@/lib/env";
import { actionContext } from "@/lib/server/org";
import { dbMessage, fail, int, ok, optStr, str, uuid, type ActionState } from "@/lib/server/action";
import type { OrgRole } from "@/types/database";

const ROLES: OrgRole[] = ["owner", "admin", "marketing_manager", "reviewer", "employee"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Ctx = NonNullable<Awaited<ReturnType<typeof actionContext>>>;

/** Links an invitation to a campaign so the join page shows a preview. Revokes the invite if that fails. */
async function attachCampaign(ctx: Ctx, invitationId: string, campaignId: string | null): Promise<string | null> {
  if (!campaignId) return null;
  const { error } = await ctx.supabase.rpc("attach_invitation_campaign", { p_invitation: invitationId, p_campaign: campaignId });
  if (!error) return null;
  await ctx.supabase.rpc("revoke_invitation", { p_invitation: invitationId });
  return dbMessage(error);
}

function inviteUrl(token: string) {
  return `${publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/join/${token}`;
}

export async function inviteMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("members.manage");
  if (!ctx) return fail("You don't have permission to invite people.");
  const email = optStr(formData, "email")?.toLowerCase() ?? null;
  if (email && !EMAIL.test(email)) return fail("Enter a valid email address.");
  const role = (str(formData, "role") || "employee") as OrgRole;
  if (!ROLES.includes(role)) return fail("Choose a role.");
  if (role !== "employee" && !email) return fail("Add their email. Admin and manager invites only work for that email address.");

  const { data, error } = await ctx.supabase.rpc("create_invitations", {
    p_org: ctx.orgId,
    p_invites: [
      {
        email,
        full_name: optStr(formData, "full_name"),
        role,
        department_id: uuid(formData, "department_id"),
        employee_code: optStr(formData, "employee_code"),
        job_title: optStr(formData, "job_title"),
      },
    ],
  });
  if (error) return fail(dbMessage(error));
  const created = (data ?? []) as { id: string; token: string }[];
  if (!created.length) return fail("That person is already a member of your organisation.");
  const attachError = await attachCampaign(ctx, created[0].id, uuid(formData, "campaign_id"));
  if (attachError) return fail(attachError);
  revalidatePath("/admin/team");
  return ok("Invitation created. Copy the link below and send it to them.", { link: inviteUrl(created[0].token) });
}

export async function createPublicInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("members.manage");
  if (!ctx) return fail("You don't have permission to invite people.");
  const days = int(formData, "days", 30);
  const maxUsesRaw = str(formData, "max_uses");
  const maxUses = maxUsesRaw === "" ? null : Number.parseInt(maxUsesRaw, 10);
  if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 10000)) return fail("Use limit must be between 1 and 10,000, or blank for no limit.");
  const { data, error } = await ctx.supabase.rpc("create_public_invite", {
    p_org: ctx.orgId,
    p_department: uuid(formData, "department_id"),
    p_days: days,
    p_max_uses: maxUses,
  });
  if (error) return fail(dbMessage(error));
  const attachError = await attachCampaign(ctx, (data as { id: string }).id, uuid(formData, "campaign_id"));
  if (attachError) return fail(attachError);
  revalidatePath("/admin/team");
  return ok("Public link created. Anyone with it can join as an employee until it expires or you revoke it.", {
    link: inviteUrl((data as { token: string }).token),
  });
}

export async function importMembers(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("members.manage");
  if (!ctx) return fail("You don't have permission to import people.");

  let text = str(formData, "csv");
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > 512 * 1024) return fail("CSV files must be under 512 KB.");
    text = await file.text();
  }
  if (!text) return fail("Choose a CSV file or paste CSV text.");

  const rows = parseCsv(text);
  if (rows.length < 2) return fail("The CSV needs a header row and at least one person.");
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ""));
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const iName = col("fullname", "name"), iEmail = col("email", "workemail"), iDept = col("department", "dept");
  const iCode = col("employeeid", "employeecode", "staffid", "id"), iTitle = col("jobtitle", "title"), iRole = col("role");
  if (iName < 0 && iEmail < 0) return fail("Add a header row with at least full_name or email.");

  const invites = [];
  const problems: string[] = [];
  for (const [n, r] of rows.slice(1).entries()) {
    const get = (i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
    const email = get(iEmail).toLowerCase();
    if (email && !EMAIL.test(email)) {
      problems.push(`row ${n + 2}: invalid email`);
      continue;
    }
    const roleRaw = get(iRole).toLowerCase().replace(/\s+/g, "_");
    const role = (ROLES as string[]).includes(roleRaw) && roleRaw !== "owner" ? roleRaw : "employee";
    if (role !== "employee" && !email) {
      problems.push(`row ${n + 2}: ${role.replace("_", " ")} needs an email`);
      continue;
    }
    invites.push({
      full_name: get(iName) || null,
      email: email || null,
      department: get(iDept) || null,
      employee_code: get(iCode) || null,
      job_title: get(iTitle) || null,
      role,
    });
  }
  if (!invites.length) return fail(`No valid rows found. ${problems.slice(0, 3).join("; ")}`);
  if (invites.length > 500) return fail("Import at most 500 people at a time.");

  const { data, error } = await ctx.supabase.rpc("create_invitations", { p_org: ctx.orgId, p_invites: invites });
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/team");
  const created = (data ?? []).length;
  const skipped = invites.length - created;
  return ok(
    `${created} invitation${created === 1 ? "" : "s"} created.` +
      (skipped ? ` ${skipped} already in your team.` : "") +
      (problems.length ? ` Skipped ${problems.length} invalid row${problems.length === 1 ? "" : "s"}.` : "") +
      " Their links are listed under Pending invitations.",
  );
}

export async function revokeInvitation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("members.manage");
  const id = uuid(formData, "id");
  if (!ctx || !id) return fail("Not allowed.");
  const { error } = await ctx.supabase.rpc("revoke_invitation", { p_invitation: id });
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/team");
  return ok("Invitation revoked.");
}

export async function updateMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("members.manage");
  const id = uuid(formData, "member_id");
  if (!ctx || !id) return fail("Not allowed.");
  const role = str(formData, "role") as OrgRole;
  const status = str(formData, "status");
  const dept = str(formData, "department_id");
  const { error } = await ctx.supabase.rpc("update_member", {
    p_member: id,
    p_role: ROLES.includes(role) ? role : null,
    p_status: status === "active" || status === "inactive" ? status : null,
    p_department: uuid(formData, "department_id"),
    p_clear_department: dept === "",
    p_employee_code: str(formData, "employee_code"),
    p_job_title: str(formData, "job_title"),
  });
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/team");
  return ok("Saved.");
}

export async function addDepartment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("members.manage");
  if (!ctx) return fail("Not allowed.");
  const name = str(formData, "name");
  if (!name || name.length > 80) return fail("Enter a department name (up to 80 characters).");
  const { error } = await ctx.supabase.from("departments").insert({ organisation_id: ctx.orgId, name });
  if (error) return fail(error.code === "23505" ? "That department already exists." : dbMessage(error));
  revalidatePath("/admin/team");
  return ok("Department added.");
}

export async function deleteDepartment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await actionContext("members.manage");
  const id = uuid(formData, "id");
  if (!ctx || !id) return fail("Not allowed.");
  const { error } = await ctx.supabase.from("departments").delete().eq("id", id).eq("organisation_id", ctx.orgId);
  if (error) return fail(dbMessage(error));
  revalidatePath("/admin/team");
  return ok("Department removed. Its members now have no department.");
}
