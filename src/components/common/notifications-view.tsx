import Link from "next/link";

import { ActionForm, Submit } from "@/components/common/action-form";
import { EmptyState } from "@/components/common/bits";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { Notification } from "@/types/database";

import { markAllRead } from "./notifications-actions";

export async function NotificationsView() {
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  const items = (data ?? []) as Notification[];
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <>
      {unread ? (
        <ActionForm action={markAllRead} className="mb-4">
          <Submit variant="outline" size="sm">Mark all {unread} as read</Submit>
        </ActionForm>
      ) : null}
      {items.length === 0 ? (
        <EmptyState title="No notifications yet" />
      ) : (
        <Card>
          <CardContent>
            <ul className="divide-y">
              {items.map((n) => {
                const body = (
                  <div className="flex gap-3 py-3">
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-highlight")} />
                    <div className="min-w-0">
                      <p className={cn("text-sm", !n.read_at && "font-semibold")}>{n.title}</p>
                      {n.body ? <p className="text-muted-foreground text-sm">{n.body}</p> : null}
                      <p className="text-muted-foreground mt-1 text-xs">{formatDateTime(n.created_at)}</p>
                    </div>
                  </div>
                );
                return <li key={n.id}>{n.link && n.link.startsWith("/") ? <Link href={n.link} className="hover:bg-muted -mx-2 block rounded-lg px-2">{body}</Link> : body}</li>;
              })}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
