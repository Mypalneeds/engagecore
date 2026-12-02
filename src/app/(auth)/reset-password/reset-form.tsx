"use client";

import { useActionState } from "react";

import { updatePassword, type FormState } from "@/app/(auth)/actions";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";

export function ResetPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(updatePassword, { status: "idle" });
  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.message ? <FormAlert tone="error">{state.message}</FormAlert> : null}
      <FormField name="password" label="New password" type="password" autoComplete="new-password" required error={state.fieldErrors?.password} hint="At least 8 characters, with a letter and a number." />
      <FormField name="confirmPassword" label="Confirm new password" type="password" autoComplete="new-password" required error={state.fieldErrors?.confirmPassword} />
      <SubmitButton pendingText="Saving…">Save new password</SubmitButton>
    </form>
  );
}
