import type { Metadata } from "next";
import { Gift, Wallet } from "lucide-react";

import { ActionForm, ConfirmSubmit } from "@/components/common/action-form";
import { EmptyState, StatTile } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { REDEMPTION_LABELS } from "@/lib/engagement/store";
import { formatDate } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Redemption, StoreItem } from "@/types/database";

import { redeem } from "./actions";

export const metadata: Metadata = { title: "Points store" };

export default async function StorePage() {
  const ctx = await orgContext("employee");
  const supabase = await createClient();
  const [{ data: bal }, { data: itemData }, { data: mine }] = await Promise.all([
    supabase.rpc("get_my_balance", { p_org: ctx.orgId }),
    supabase.from("store_items").select("*").eq("organisation_id", ctx.orgId).eq("active", true).order("cost"),
    supabase.from("redemptions").select("*").eq("organisation_id", ctx.orgId).eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(20),
  ]);
  const b = (bal ?? { earned: 0, spent: 0, balance: 0 }) as { earned: number; spent: number; balance: number };
  const items = (itemData ?? []) as StoreItem[];
  const requests = (mine ?? []) as Redemption[];

  return (
    <>
      <PageHeader title="Points store" description="Spend points on prizes. Spending never lowers your leaderboard position." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatTile label="Points to spend" value={b.balance} icon={Wallet} tone="orange" />
        <StatTile label="Earned in total" value={b.earned} icon={Gift} tone="blue" />
      </div>

      {items.length === 0 ? (
        <EmptyState title="The store is empty for now" body="Your organisation hasn't added prizes yet. Keep earning points: they'll be waiting." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => {
            const short = b.balance < i.cost;
            const out = i.stock !== null && i.stock < 1;
            return (
              <Card key={i.id} className="gap-3">
                <CardHeader>
                  <CardTitle>{i.name}</CardTitle>
                  {i.description ? <CardDescription>{i.description}</CardDescription> : null}
                </CardHeader>
                <CardContent className="mt-auto flex items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-xl font-bold">{i.cost} pts</p>
                    {i.stock !== null ? <p className="text-muted-foreground text-xs">{out ? "Out of stock" : `${i.stock} left`}</p> : null}
                  </div>
                  <ActionForm action={redeem} hidden={{ item_id: i.id }} inlineMessage className="grid justify-items-end gap-1">
                    <ConfirmSubmit size="sm" disabled={short || out} confirm={`Spend ${i.cost} points on ${i.name}?`}>
                      {out ? "Sold out" : short ? `${i.cost - b.balance} more pts` : "Redeem"}
                    </ConfirmSubmit>
                  </ActionForm>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {requests.length ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>My requests</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span>
                    <span className="font-medium">{r.item_name}</span> · {r.cost} pts · {formatDate(r.created_at)}
                    {r.note ? <span className="text-muted-foreground block text-xs">{r.note}</span> : null}
                  </span>
                  <Badge variant={r.status === "rejected" ? "destructive" : r.status === "pending" ? "outline" : "secondary"}>{REDEMPTION_LABELS[r.status]}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
