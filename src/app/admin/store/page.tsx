import type { Metadata } from "next";

import { ActionForm, ConfirmSubmit, Submit } from "@/components/common/action-form";
import { EmptyState, Field, Table, Td, Th } from "@/components/common/bits";
import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { REDEMPTION_LABELS } from "@/lib/engagement/store";
import { formatDate } from "@/lib/labels";
import { orgContext } from "@/lib/server/org";
import { createClient } from "@/lib/supabase/server";
import type { Redemption, StoreItem } from "@/types/database";

import { addStoreItem, decideRedemption, updateStoreItem } from "./actions";

export const metadata: Metadata = { title: "Points store" };

export default async function AdminStorePage() {
  const ctx = await orgContext("admin", "organisation.manage");
  const supabase = await createClient();
  const [{ data: itemData }, { data: reqData }] = await Promise.all([
    supabase.from("store_items").select("*").eq("organisation_id", ctx.orgId).order("active", { ascending: false }).order("cost"),
    supabase.from("redemptions").select("*").eq("organisation_id", ctx.orgId).order("created_at", { ascending: false }).limit(100),
  ]);
  const items = (itemData ?? []) as StoreItem[];
  const requests = (reqData ?? []) as Redemption[];
  const ids = [...new Set(requests.map((r) => r.user_id))];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name, email").in("id", ids) : { data: [] };
  const names = new Map(((people ?? []) as { id: string; full_name: string; email: string }[]).map((p) => [p.id, p.full_name || p.email]));
  const open = requests.filter((r) => r.status === "pending" || r.status === "approved");

  return (
    <>
      <PageHeader title="Points store" description="Let people spend points on prizes you choose. Spending doesn't change the leaderboard." />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Requests to handle</CardTitle>
          <CardDescription>Approve, then mark as delivered once they have it. Declining returns the points.</CardDescription>
        </CardHeader>
        <CardContent>
          {open.length === 0 ? (
            <p className="text-muted-foreground text-sm">No open requests.</p>
          ) : (
            <ul className="divide-y">
              {open.map((r) => (
                <li key={r.id} className="flex flex-col gap-3 py-3 text-sm @2xl:flex-row @2xl:items-center @2xl:justify-between">
                  <span>
                    <span className="font-semibold">{names.get(r.user_id) ?? "Someone"}</span> wants <span className="font-semibold">{r.item_name}</span> · {r.cost} pts ·{" "}
                    {formatDate(r.created_at)} <Badge variant="outline" className="ml-1">{REDEMPTION_LABELS[r.status]}</Badge>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {r.status === "pending" ? (
                      <ActionForm action={decideRedemption} hidden={{ id: r.id, status: "approved" }} inlineMessage>
                        <Submit size="sm">Approve</Submit>
                      </ActionForm>
                    ) : null}
                    <ActionForm action={decideRedemption} hidden={{ id: r.id, status: "fulfilled" }} inlineMessage>
                      <Submit size="sm" variant="outline">Mark delivered</Submit>
                    </ActionForm>
                    <ActionForm action={decideRedemption} hidden={{ id: r.id, status: "rejected" }} inlineMessage>
                      <ConfirmSubmit size="sm" variant="ghost" confirm="Decline this request and return the points?">Decline</ConfirmSubmit>
                    </ActionForm>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Prizes</CardTitle>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <EmptyState title="No prizes yet" body="Add vouchers, merch, a day off or lunch with the CEO." />
            ) : (
              <Table minWidth={560}>
                <thead>
                  <tr>
                    <Th>Prize</Th>
                    <Th>Cost</Th>
                    <Th>Stock</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.id} className={i.active ? "" : "opacity-60"}>
                      <Td>
                        <span className="font-medium">{i.name}</span>
                        {i.description ? <span className="text-muted-foreground block text-xs">{i.description}</span> : null}
                      </Td>
                      <Td>
                        <ActionForm action={updateStoreItem} hidden={{ id: i.id }} className="flex items-center gap-2" inlineMessage>
                          <Input aria-label="Cost" name="cost" type="number" min={1} defaultValue={i.cost} className="h-8 w-24" />
                          <Submit size="sm" variant="ghost">Save</Submit>
                        </ActionForm>
                      </Td>
                      <Td>
                        <ActionForm action={updateStoreItem} hidden={{ id: i.id }} className="flex items-center gap-2" inlineMessage>
                          <Input aria-label="Stock" name="stock" type="number" min={0} defaultValue={i.stock ?? ""} placeholder="∞" className="h-8 w-20" />
                          <Submit size="sm" variant="ghost">Save</Submit>
                        </ActionForm>
                      </Td>
                      <Td>
                        <ActionForm action={updateStoreItem} hidden={{ id: i.id, active: i.active ? "false" : "true" }} inlineMessage>
                          <Submit size="sm" variant="outline">{i.active ? "Hide" : "Show"}</Submit>
                        </ActionForm>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add a prize</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={addStoreItem} className="grid gap-4" resetOnSuccess>
              <Field label="Name" name="name" placeholder="Branded hoodie" required />
              <Field label="Description (optional)" name="description" placeholder="Pick your size when we contact you." />
              <div className="grid grid-cols-2 gap-4">
                <Field label="Cost in points" name="cost" type="number" min={1} required />
                <Field label="Stock" name="stock" type="number" min={0} hint="Blank for unlimited." />
              </div>
              <div><Submit>Add prize</Submit></div>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
