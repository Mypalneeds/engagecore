import type { Metadata } from "next";

import { ActionForm, Submit } from "@/components/common/action-form";
import { Field } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ACTIVITIES, ACTIVITY_LABELS, DEFAULT_POINTS } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Organisation } from "@/types/database";

import { saveOrganisation, saveVerification } from "./actions";

export const metadata: Metadata = { title: "Settings" };

const SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"].map((s) => ({ value: s, label: `${s} employees` }));
const ZONES = ["Africa/Lagos", "Africa/Accra", "Africa/Nairobi", "Africa/Johannesburg", "Africa/Cairo", "Europe/London", "Europe/Paris", "America/New_York", "America/Chicago", "America/Los_Angeles", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Australia/Sydney", "UTC"];

export default async function SettingsPage() {
  const ctx = await orgContext("admin", "organisation.manage");
  const supabase = await createClient();
  const { data } = await supabase.from("organisations").select("*").eq("id", ctx.orgId).single();
  const org = data as Organisation;
  const zones = ZONES.includes(org.time_zone) ? ZONES : [org.time_zone, ...ZONES];

  return (
    <>
      <PageHeader title="Settings" description="Workspace details and how submissions are verified." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Organisation</CardTitle>
            <CardDescription>Shown to your team across EngageCore.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={saveOrganisation} className="grid gap-4">
              <Field label="Organisation name" name="name" defaultValue={org.name} required maxLength={120} />
              <div className="grid gap-4 @md:grid-cols-2">
                <Field label="Business email" name="business_email" type="email" defaultValue={org.business_email} required />
                <Field label="Contact person" name="contact_person" defaultValue={org.contact_person} required maxLength={120} />
                <Field label="Industry" name="industry" defaultValue={org.industry ?? ""} maxLength={80} />
                <Field label="Company size" name="company_size">
                  <NativeSelect id="company_size" name="company_size" defaultValue={org.company_size ?? ""} options={SIZES} placeholder="Not set" />
                </Field>
                <Field label="Time zone" name="time_zone" hint="Campaign dates and deadlines use this time zone.">
                  <NativeSelect id="time_zone" name="time_zone" defaultValue={org.time_zone} options={zones.map((z) => ({ value: z, label: z.replace("_", " ") }))} />
                </Field>
                <Field label="Reward currency" name="reward_currency" defaultValue={org.reward_currency} required maxLength={3} pattern="[A-Za-z]{3}" hint="Three letters, e.g. NGN, USD, GHS." />
              </div>
              <div><Submit>Save details</Submit></div>
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Verification and points</CardTitle>
            <CardDescription>
              AI checks every screenshot. Anything it isn&apos;t sure about goes to your review queue. Points are only awarded once a submission is approved.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={saveVerification} className="grid gap-5">
              <label className="flex items-start gap-3 rounded-lg border p-4">
                <input type="checkbox" name="auto_approve_ai_matched" defaultChecked={org.auto_approve_ai_matched} className="accent-primary mt-1 size-4" />
                <span>
                  <span className="block text-sm font-medium">Auto-approve AI matches</span>
                  <span className="text-muted-foreground block text-xs">
                    When AI is confident that platform, username and activity all match, approve straight away and award points. Off means a person confirms every submission.
                  </span>
                </span>
              </label>
              <div className="grid gap-4 @md:grid-cols-2">
                <Field label="AI match threshold (%)" name="ai_match_threshold" type="number" min={50} max={100} defaultValue={org.ai_match_threshold} hint="At or above this confidence, a fully matching screenshot is “AI matched”." />
                <Field label="Review threshold (%)" name="ai_review_threshold" type="number" min={0} max={100} defaultValue={org.ai_review_threshold} hint="Below this, the submission is flagged as low confidence for reviewers." />
              </div>
              <Field
                label="Points for opening a post link"
                name="click_points"
                type="number"
                min={0}
                max={100}
                defaultValue={org.click_points ?? 5}
                hint="Awarded automatically the first time an employee opens each campaign post from EngageCore. Set 0 to turn off."
              />
              <div>
                <Label className="mb-2 block">Default points per activity</Label>
                <p className="text-muted-foreground mb-3 text-xs">Pre-filled when you add a challenge. Each challenge can still set its own value.</p>
                <div className="grid grid-cols-2 gap-3 @lg:grid-cols-4">
                  {ACTIVITIES.map((a) => (
                    <Field
                      key={a}
                      label={ACTIVITY_LABELS[a]}
                      name={`points_${a}`}
                      type="number"
                      min={0}
                      max={1000}
                      defaultValue={org.default_points?.[a] ?? DEFAULT_POINTS[a]}
                    />
                  ))}
                </div>
              </div>
              <div><Submit>Save verification settings</Submit></div>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
