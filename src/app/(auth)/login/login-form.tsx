"use client";

import Link from "next/link";
import { useActionState } from "react";

import { signIn, type FormState } from "@/app/(auth)/actions";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signIn, { status: "idle" });
  return (
    <form action={action} className="grid gap-5" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {state.message ? <FormAlert tone="error">{state.message}</FormAlert> : notice ? <FormAlert tone="error">{notice}</FormAlert> : null}
      <FormField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <div className="grid gap-2">
        <FormField
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          error={state.fieldErrors?.password}
        />
        <Link href="/forgot-password" className="text-primary justify-self-end text-sm font-medium hover:underline">
          Forgot password?
        </Link>
      </div>
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
