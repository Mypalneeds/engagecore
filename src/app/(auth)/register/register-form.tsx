"use client";

import { useActionState } from "react";

import { registerOrganisation, type FormState } from "@/app/(auth)/actions";
import { FormAlert, FormField, SelectField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { COMPANY_SIZES, INDUSTRIES } from "@/lib/validation/options";

export function RegisterForm() {
  const [state, action] = useActionState<FormState, FormData>(registerOrganisation, { status: "idle" });

  if (state.status === "success") {
    return (
      <div className="grid gap-4">
        <FormAlert tone="success">{state.message}</FormAlert>
        <p className="text-muted-foreground text-sm">
          Didn&apos;t get it? Check your spam folder, or wait a minute and register again with the same email.
        </p>
      </div>
    );
  }

  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.message ? <FormAlert tone="error">{state.message}</FormAlert> : null}
      <FormField name="organisationName" label="Company name" autoComplete="organization" required defaultValue={v.organisationName} error={e.organisationName} />
      <FormField name="contactPerson" label="Contact person" autoComplete="name" required defaultValue={v.contactPerson} error={e.contactPerson} />
      <FormField name="email" label="Business email" type="email" autoComplete="email" required defaultValue={v.email} error={e.email} hint="You'll sign in with this email." />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField name="industry" label="Industry" options={INDUSTRIES} placeholder="Select industry" defaultValue={v.industry ?? ""} error={e.industry} />
        <SelectField name="companySize" label="Company size" options={COMPANY_SIZES} placeholder="Employees" defaultValue={v.companySize ?? ""} error={e.companySize} />
      </div>
      <FormField name="password" label="Password" type="password" autoComplete="new-password" required error={e.password} hint="At least 8 characters, with a letter and a number." />
      <SubmitButton pendingText="Creating workspace…">Create workspace</SubmitButton>
    </form>
  );
}
