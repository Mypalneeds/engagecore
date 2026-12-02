import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck } from "lucide-react";

export const metadata: Metadata = { title: "Check your email" };

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; org?: string }> }) {
  const { email, org } = await searchParams;
  return (
    <div className="grid gap-6 text-center">
      <div className="bg-success-soft text-success mx-auto flex size-14 items-center justify-center rounded-full">
        <MailCheck className="size-7" aria-hidden />
      </div>
      <div className="grid gap-2">
        <h1 className="text-3xl font-bold">Registration successful</h1>
        <p className="text-muted-foreground">
          We&apos;ve sent a confirmation link to{" "}
          <span className="text-foreground font-semibold">{email || "your email address"}</span>.
          {org ? <> Open it to activate your access to <span className="text-foreground font-semibold">{org}</span>.</> : " Open it to activate your account."}
        </p>
      </div>
      <ul className="text-muted-foreground mx-auto grid max-w-sm gap-1 text-left text-sm">
        <li>• The email comes from Supabase Auth and can take a minute.</li>
        <li>• Check your spam or promotions folder.</li>
        <li>• After confirming, you&apos;ll go straight to your dashboard.</li>
      </ul>
      <Link href="/login" className="text-primary text-sm font-semibold hover:underline">
        Already confirmed? Sign in
      </Link>
    </div>
  );
}
