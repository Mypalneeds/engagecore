"use client";

import { useActionState, useState } from "react";

import { Submit } from "@/components/common/action-form";
import { Field } from "@/components/common/bits";
import { CopyButton } from "@/components/common/copy-button";
import { NativeSelect, type Option } from "@/components/ui/native-select";
import type { ActionState } from "@/lib/server/action";

import { createPublicInvite, inviteMember } from "./actions";

function Result({ state }: { state: ActionState }) {
  const link = state.ok ? (state.data?.link as string | undefined) : undefined;
  return (
    <>
      {state.message ? (
        <p role={state.ok ? "status" : "alert"} className={state.ok ? "text-success text-sm" : "text-destructive text-sm"}>
          {state.message}
        </p>
      ) : null}
      {link ? (
        <div className="bg-secondary flex flex-col gap-2 rounded-lg p-3 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 truncate text-xs">{link}</code>
          <CopyButton value={link} />
        </div>
      ) : null}
    </>
  );
}

function CampaignField({ id, campaigns, className }: { id: string; campaigns: Option[]; className?: string }) {
  if (!campaigns.length) return null;
  return (
    <Field label="Invite to a campaign (optional)" name="campaign_id" className={className} hint="They'll see a preview of the campaign before they join, and land on it afterwards.">
      <NativeSelect id={id} name="campaign_id" options={campaigns} placeholder="No campaign" defaultValue="" />
    </Field>
  );
}

/** Private invite: one person, single use. Admin and manager roles must be locked to an email. */
export function InviteForm({ departments, roles, campaigns }: { departments: Option[]; roles: Option[]; campaigns: Option[] }) {
  const [state, action] = useActionState<ActionState, FormData>(inviteMember, { ok: null });
  const [role, setRole] = useState("employee");
  const elevated = role !== "employee";
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-4 @md:grid-cols-2">
        <Field label="Role" name="role">
          <NativeSelect id="role" name="role" options={roles} value={role} onChange={(e) => setRole(e.target.value)} />
        </Field>
        <Field
          label={elevated ? "Their email" : "Their email (optional)"}
          name="email"
          type="email"
          required={elevated}
          placeholder="name@company.com"
          hint={elevated ? "Required for admin and manager roles: only this email can use the link." : "If set, only this email can use the link."}
        />
        <Field label="Full name" name="full_name" placeholder="Michael Johnson" />
        <Field label="Department" name="department_id">
          <NativeSelect id="department_id" name="department_id" options={departments} placeholder="No department" defaultValue="" />
        </Field>
        {!elevated ? (
          <>
            <CampaignField id="campaign_id_private" campaigns={campaigns} />
            <Field label="Employee ID (optional)" name="employee_code" />
            <Field label="Job title (optional)" name="job_title" />
          </>
        ) : null}
      </div>
      <div>
        <Submit pendingText="Creating…">Create private link</Submit>
      </div>
      <Result state={state} />
    </form>
  );
}

/** Public invite: one link many employees can use, with optional use limit and expiry. */
export function PublicInviteForm({ departments, campaigns }: { departments: Option[]; campaigns: Option[] }) {
  const [state, action] = useActionState<ActionState, FormData>(createPublicInvite, { ok: null });
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-4 @md:grid-cols-2 @2xl:grid-cols-3">
        <Field label="Department (optional)" name="department_id">
          <NativeSelect id="department_id_public" name="department_id" options={departments} placeholder="None" defaultValue="" />
        </Field>
        <Field label="Expires after" name="days">
          <NativeSelect
            id="days"
            name="days"
            defaultValue="30"
            options={[
              { value: "1", label: "1 day" },
              { value: "7", label: "7 days" },
              { value: "30", label: "30 days" },
              { value: "90", label: "90 days" },
              { value: "365", label: "1 year" },
            ]}
          />
        </Field>
        <Field label="Use limit (optional)" name="max_uses" type="number" min={1} max={10000} placeholder="No limit" />
        <CampaignField id="campaign_id_public" campaigns={campaigns} className="@md:col-span-2 @2xl:col-span-3" />
      </div>
      <div>
        <Submit pendingText="Creating…">Create public link</Submit>
      </div>
      <Result state={state} />
    </form>
  );
}
