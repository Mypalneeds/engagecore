import type { Metadata } from "next";
import Link from "next/link";

import { OAuthButtons } from "@/components/forms/oauth-buttons";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <h1 className="text-3xl font-bold">Welcome back</h1>
        <p className="text-muted-foreground">Sign in to your EngageCore workspace.</p>
      </div>
      <OAuthButtons next={next} />
      <LoginForm
        next={next}
        notice={
          error === "link"
            ? "That link is invalid or has expired. Please sign in or request a new one."
            : error === "provider"
              ? "That sign-in option isn't available right now. Use your email and password."
              : undefined
        }
      />
      <p className="text-muted-foreground text-center text-sm">
        New to EngageCore?{" "}
        <Link href="/register" className="text-primary font-semibold hover:underline">
          Register your organisation
        </Link>
      </p>
    </div>
  );
}
