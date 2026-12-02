import type { Metadata } from "next";
import Link from "next/link";

import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Register your organisation" };

export default function RegisterPage() {
  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <h1 className="text-3xl font-bold">Create your workspace</h1>
        <p className="text-muted-foreground">
          Register your organisation. You&apos;ll be its owner and can invite your team next.
        </p>
      </div>
      <RegisterForm />
      <p className="text-muted-foreground text-center text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-primary font-semibold hover:underline">
          Sign in
        </Link>
      </p>
      <p className="text-muted-foreground text-center text-xs">
        Employees join through an invitation from their organisation.
      </p>
    </div>
  );
}
