import type { Metadata } from "next";
import Link from "next/link";

import { ForgotPasswordForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <h1 className="text-3xl font-bold">Reset your password</h1>
        <p className="text-muted-foreground">Enter your email and we&apos;ll send you a link to choose a new password.</p>
      </div>
      <ForgotPasswordForm />
      <Link href="/login" className="text-primary text-center text-sm font-semibold hover:underline">
        Back to sign in
      </Link>
    </div>
  );
}
