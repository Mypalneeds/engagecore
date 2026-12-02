"use server";

import { redirect } from "next/navigation";

import { publicEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/permissions/routes";
import { createClient } from "@/lib/supabase/server";
import {
  fieldErrors,
  newPasswordSchema,
  organisationRegistrationSchema,
  passwordResetRequestSchema,
  signInSchema,
  type FieldErrors,
} from "@/lib/validation/auth";

export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: FieldErrors;
  values?: Record<string, string>;
};

function formValues(formData: FormData, omit: string[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === "string" && !omit.includes(key) && !key.startsWith("$")) out[key] = value;
  });
  return out;
}

/** Base URL for links in auth emails. Supabase also checks these against its redirect allow-list. */
function siteUrl(): string {
  return publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  const values = formValues(formData, ["password"]);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };

  let error: { code?: string } | null;
  try {
    const supabase = await createClient();
    ({ error } = await supabase.auth.signInWithPassword(parsed.data));
  } catch (err) {
    console.error("signIn failed", err);
    return { status: "error", message: "We couldn't reach the server. Please try again in a moment.", values };
  }
  if (error) {
    const message =
      error.code === "email_not_confirmed"
        ? "Please confirm your email address first. Check your inbox for the confirmation link."
        : "That email and password combination didn't work.";
    return { status: "error", message, values };
  }

  redirect(safeNextPath(formData.get("next")));
}

export async function registerOrganisation(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = organisationRegistrationSchema.safeParse(Object.fromEntries(formData));
  const values = formValues(formData, ["password"]);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };

  const { organisationName, contactPerson, email, industry, companySize, password } = parsed.data;
  let result: Awaited<ReturnType<Awaited<ReturnType<typeof createClient>>["auth"]["signUp"]>>;
  try {
    const supabase = await createClient();
    result = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${siteUrl()}/auth/callback?next=/dashboard`,
        // Read by the database sign-up trigger, which creates the workspace and owner membership.
        data: {
          signup_type: "organisation",
          full_name: contactPerson,
          organisation_name: organisationName,
          industry,
          company_size: companySize,
        },
      },
    });
  } catch (err) {
    console.error("registerOrganisation failed", err);
    return { status: "error", message: "We couldn't reach the server. Please try again in a moment.", values };
  }

  const { data, error } = result;
  if (error) {
    console.error("registerOrganisation signUp error", error.code, error.message);
    const message =
      error.code === "user_already_exists"
        ? "An account with this email already exists. Try signing in instead."
        : error.code === "weak_password"
          ? "Please choose a stronger password."
          : error.code === "over_email_send_rate_limit"
            ? "Too many sign-up emails have been sent in the last hour. Please try again later."
            : "We couldn't create your workspace. Please try again.";
    return { status: "error", message, values };
  }

  // With email confirmation on (recommended), there is no session yet.
  if (!data.session) {
    return {
      status: "success",
      message: `We've sent a confirmation link to ${email}. Open it to activate your ${organisationName} workspace.`,
    };
  }

  redirect("/dashboard");
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = passwordResetRequestSchema.safeParse(Object.fromEntries(formData));
  const values = formValues(formData);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
  });

  // Same answer whether or not the account exists, so emails can't be enumerated.
  return {
    status: "success",
    message: "If an account exists for that email, a password reset link is on its way.",
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Your reset link has expired. Please request a new one." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      status: "error",
      message:
        error.code === "same_password"
          ? "Choose a password that is different from your current one."
          : "We couldn't update your password. Please try again.",
    };
  }

  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
