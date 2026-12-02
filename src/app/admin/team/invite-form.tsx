"use client";

import { useActionState } from "react";

import { Submit } from "@/components/common/action-form";
import { Field } from "@/components/common/bits";
import { CopyButton } from "@/components/common/copy-button";
import { NativeSelect, type Option } from "@/components/ui/native-select";
import type { ActionState } from "@/lib/server/action";

import { inviteMember } from "./actions";

export function InviteForm({ departments, roles }: { departments: Option[]; roles: Option[] }) {
  const [state, action] = useActionState<ActionState, FormData>(inviteMember, { ok: null });
  const link = state.ok ? (state.data?.link as string | undefined) : undefined;
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="full_name" placeholder="Michael Johnson" />
        <Field label="Work email (optional)" name="email" type="email" placeholder="michael@company.com" hint="If set, only this email can use the link." />
        <Field label="Role" name="role">
          <NativeSelect id="role" name="role" options={roles} defaultValue="employee" />
        </Field>
        <Field label="Department" name="department_id">
          <NativeSelect id="department_id" name="department_id" options={departments} placeholder="No department" defaultValue="" />
        </Field>
        <Field label="Employee ID (optional)" name="employee_code" />
        <Field label="Job title (optional)" name="job_title" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Submit pendingText="Creating…">Create invite link</Submit>
      </div>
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
    </form>
  );
}
