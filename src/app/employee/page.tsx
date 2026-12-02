import type { Metadata } from "next";
import { Trophy } from "lucide-react";

import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireArea } from "@/lib/auth/context";

export const metadata: Metadata = { title: "My dashboard" };

export default async function EmployeeHomePage() {
  const ctx = await requireArea("employee");
  const { organisation } = ctx.activeMembership!;
  const firstName = ctx.profile?.full_name?.split(" ")[0];

  return (
    <>
      <PageHeader
        title={firstName ? `Hi ${firstName}` : "Welcome"}
        description={`You're part of ${organisation.name} on EngageCore.`}
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="bg-brand-navy border-0 text-white">
          <CardHeader>
            <div className="bg-brand-orange/15 text-brand-orange flex size-11 items-center justify-center rounded-lg">
              <Trophy className="size-5" aria-hidden />
            </div>
            <CardTitle className="mt-3 text-xl">Engage. Compete. Get Recognised.</CardTitle>
            <CardDescription className="text-white/70">
              When {organisation.name} publishes a campaign, its challenges will appear here for you to take part in.
            </CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your account</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              <div className="grid gap-1">
                <dt className="text-muted-foreground">Name</dt>
                <dd className="font-medium">{ctx.profile?.full_name || "Not set"}</dd>
              </div>
              <div className="grid gap-1">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium break-words">{ctx.email}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
