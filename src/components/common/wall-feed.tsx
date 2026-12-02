import { Megaphone, Pin, PinOff, Sparkles, Trash2, Trophy } from "lucide-react";

import { ActionForm, ConfirmSubmit, Submit } from "@/components/common/action-form";
import { Field } from "@/components/common/bits";
import { Card, CardContent } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, ordinal } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { WallItem } from "@/types/database";

import { moderateShoutout, postShoutout } from "./wall-actions";

/** Company feed: shout-outs, winners and campaign launches. Shared by the employee and admin areas. */
export async function WallFeed({ orgId, userId, canModerate, campaignBase }: { orgId: string; userId: string; canModerate: boolean; campaignBase: string }) {
  const supabase = await createClient();
  const [{ data: wall }, { data: roster }] = await Promise.all([
    supabase.rpc("get_wall", { p_org: orgId, p_limit: 60 }),
    supabase.from("organisation_members").select("user_id").eq("organisation_id", orgId).eq("status", "active").neq("role", "participant").limit(500),
  ]);
  const ids = ((roster ?? []) as { user_id: string }[]).map((r) => r.user_id).filter((id) => id !== userId);
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids).order("full_name") : { data: [] };
  const items = (wall ?? []) as WallItem[];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <ul className="grid gap-3">
        {items.length === 0 ? <li className="text-muted-foreground text-sm">Nothing here yet. Be the first to give someone a shout-out.</li> : null}
        {items.map((item) => (
          <li key={`${item.kind}-${item.id}`}>
            <Card className={cn("gap-0 py-4", item.pinned && "border-highlight/40")}>
              <CardContent className="flex items-start gap-3">
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full",
                    item.kind === "winner" ? "bg-highlight-soft text-brand-orange" : item.kind === "launch" ? "bg-secondary text-primary" : "bg-muted text-foreground",
                  )}
                  aria-hidden
                >
                  {item.kind === "winner" ? <Trophy className="size-4" /> : item.kind === "launch" ? <Megaphone className="size-4" /> : <Sparkles className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  {item.kind === "shoutout" ? (
                    <>
                      <p className="text-sm">
                        <span className="font-semibold">{item.author}</span>
                        {item.recipient ? (
                          <>
                            {" "}gave <span className="font-semibold">{item.recipient}</span> a shout-out
                          </>
                        ) : null}
                      </p>
                      <p className="mt-1 text-sm whitespace-pre-line">{item.message}</p>
                    </>
                  ) : item.kind === "winner" ? (
                    <p className="text-sm">
                      <span className="font-semibold">{item.name}</span> finished {ordinal(item.position)} and won{" "}
                      <span className="font-semibold">{item.reward}</span>
                      {item.campaign ? <> in {item.campaign}</> : null}. Congratulations!
                    </p>
                  ) : (
                    <p className="text-sm">
                      New campaign:{" "}
                      <a href={`${campaignBase}/${item.campaign_id}`} className="text-primary font-semibold hover:underline">
                        {item.campaign}
                      </a>
                    </p>
                  )}
                  <p className="text-muted-foreground mt-1 flex items-center gap-1 text-xs">
                    {item.pinned ? <Pin className="size-3" aria-label="Pinned" /> : null}
                    {formatDate(item.at)}
                  </p>
                </div>
                {item.kind === "shoutout" && (canModerate || item.author_id === userId) ? (
                  <div className="flex shrink-0 gap-1">
                    {canModerate ? (
                      <ActionForm action={moderateShoutout} hidden={{ id: item.id, do: item.pinned ? "unpin" : "pin" }} inlineMessage>
                        <Submit variant="ghost" size="sm" className="size-8 p-0">
                          {item.pinned ? <PinOff className="size-4" aria-label="Unpin" /> : <Pin className="size-4" aria-label="Pin" />}
                        </Submit>
                      </ActionForm>
                    ) : null}
                    <ActionForm action={moderateShoutout} hidden={{ id: item.id, do: "delete" }} inlineMessage>
                      <ConfirmSubmit variant="ghost" size="sm" className="size-8 p-0" confirm="Remove this shout-out?">
                        <Trash2 className="size-4" aria-label="Remove" />
                      </ConfirmSubmit>
                    </ActionForm>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      <Card className="lg:sticky lg:top-6">
        <CardContent>
          <ActionForm action={postShoutout} className="grid gap-4" resetOnSuccess>
            <p className="font-semibold">Give a shout-out</p>
            <Field label="Who for? (optional)" name="recipient">
              <NativeSelect
                id="recipient"
                name="recipient"
                options={[{ value: "", label: "The whole team" }, ...((people ?? []) as { id: string; full_name: string }[]).map((p) => ({ value: p.id, label: p.full_name || "Unnamed colleague" }))]}
              />
            </Field>
            <Field label="Message" name="message">
              <Textarea id="message" name="message" rows={3} maxLength={500} required placeholder="Thanks for sharing the launch post, it got us three leads!" />
            </Field>
            <div><Submit pendingText="Posting…">Post</Submit></div>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
