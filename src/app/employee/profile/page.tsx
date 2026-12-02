import type { Metadata } from "next";

import { ActionForm, Submit } from "@/components/common/action-form";
import { IdentityBadge } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PLATFORMS, PLATFORM_LABELS, PLATFORM_USERNAME_HINT, formatDate } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { SocialAccount } from "@/types/database";

import { saveSocialAccount } from "./actions";

export const metadata: Metadata = { title: "Social accounts" };

export default async function ProfilePage() {
  const ctx = await orgContext("employee");
  const supabase = await createClient();
  const { data } = await supabase
    .from("social_accounts")
    .select("*")
    .eq("organisation_id", ctx.orgId)
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false });
  const accounts = (data ?? []) as SocialAccount[];
  const current = new Map(accounts.filter((a) => a.is_current).map((a) => [a.platform, a]));
  const history = accounts.filter((a) => !a.is_current);

  return (
    <>
      <PageHeader
        title="Social accounts"
        description="Register the usernames you'll engage with. Screenshots are matched against them, so they must be exactly right."
      />
      <div className="grid gap-6 md:grid-cols-2">
        {PLATFORMS.map((p) => {
          const acc = current.get(p);
          return (
            <Card key={p}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                  {PLATFORM_LABELS[p]}
                  {acc ? <IdentityBadge status={acc.status} /> : null}
                </CardTitle>
                <CardDescription>
                  {acc ? (
                    <>
                      Registered as <span className="text-foreground font-semibold">{acc.username}</span>
                    </>
                  ) : (
                    "Not registered yet"
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                {acc && acc.status === "pending" ? (
                  <div className="bg-highlight-soft rounded-lg p-3 text-sm">
                    <p className="font-semibold">Prove it&apos;s you</p>
                    <p className="text-muted-foreground mt-1">
                      Temporarily add <code className="text-foreground bg-white px-1 font-bold">{acc.verification_code}</code> to your{" "}
                      {PLATFORM_LABELS[p]} bio so a reviewer can verify this account. You can remove it once verified.
                    </p>
                  </div>
                ) : null}
                <ActionForm action={saveSocialAccount} hidden={{ platform: p }} className="flex gap-2">
                  <Input name="username" placeholder={PLATFORM_USERNAME_HINT[p]} aria-label={`${PLATFORM_LABELS[p]} username`} defaultValue="" />
                  <Submit variant={acc ? "outline" : "default"}>{acc ? "Change" : "Save"}</Submit>
                </ActionForm>
                {acc?.status === "verified" ? (
                  <p className="text-muted-foreground text-xs">Changing a verified username needs verifying again.</p>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
      {history.length ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Previous usernames</CardTitle>
            <CardDescription>Kept for auditing.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {PLATFORM_LABELS[h.platform]}: <span className="font-medium">{h.username}</span>
                  </span>
                  <span className="text-muted-foreground">replaced {formatDate(h.replaced_at)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
