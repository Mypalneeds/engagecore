"use client";

import { useActionState } from "react";

import { requestPasswordReset, type FormState } from "@/app/(auth)/actions";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, { status: "idle" });
  if (state.status === "success") return <FormAlert tone="success">{state.message}</FormAlert>;
  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormField name="email" label="Email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={state.fieldErrors?.email} />
      <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
    </form>
  );
}
