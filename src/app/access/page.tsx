import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionContext, homeFor } from "@/lib/auth/context";

export const metadata: Metadata = { title: "No workspace access" };

/** Shown to signed-in users who have no usable organisation membership. */
export default async function AccessPage() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  const home = homeFor(ctx);
  if (home !== "/access") redirect(home);

  const suspended = ctx.memberships.find((m) => m.organisation.status === "suspended");
  const deactivated = ctx.memberships.find((m) => m.status === "inactive");

  const { title, body } = suspended
    ? {
        title: `${suspended.organisation.name} is suspended`,
        body: "This workspace has been suspended. Please contact your organisation administrator or EngageCore support.",
      }
    : deactivated
      ? {
          title: "Your account is inactive",
          body: `Your access to ${deactivated.organisation.name} has been deactivated. Ask your organisation administrator to reactivate it.`,
        }
      : {
          title: "You're not part of a workspace yet",
          body: "Employees join EngageCore through an invitation from their organisation. Ask your administrator to invite this email address.",
        };

  return (
    <div className="bg-muted flex min-h-svh flex-col items-center justify-center gap-8 px-4">
      <Logo />
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{body}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="text-muted-foreground text-sm">
            Signed in as <span className="text-foreground font-medium">{ctx.email}</span>
          </p>
          <form action={signOut}>
            <Button type="submit" variant="outline" className="w-full">
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
