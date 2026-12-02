import type { Metadata } from "next";
import Link from "next/link";

import { FormAlert } from "@/components/forms/form-field";
import { createClient } from "@/lib/supabase/server";

import { ResetPasswordForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <h1 className="text-3xl font-bold">Choose a new password</h1>
        {user ? <p className="text-muted-foreground">For {user.email}</p> : null}
      </div>
      {user ? (
        <ResetPasswordForm />
      ) : (
        <>
          <FormAlert tone="error">This reset link is invalid or has expired.</FormAlert>
          <Link href="/forgot-password" className="text-primary text-center text-sm font-semibold hover:underline">
            Request a new link
          </Link>
        </>
      )}
    </div>
  );
}
