import { Crown, Medal } from "lucide-react";

import { EmptyState, Initials, Tabs } from "@/components/common/bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { LeaderboardRow } from "@/types/database";

type Search = { period?: string; campaign?: string; view?: string };
const UUID = /^[0-9a-f-]{36}$/i;

/** Employee, department and campaign leaderboards, computed from the points ledger (PRD §12). */
export async function LeaderboardView({ orgId, basePath, search }: { orgId: string; basePath: string; search: Search }) {
  const supabase = await createClient();
  const view = search.view === "departments" ? "departments" : "people";
  const period = ["week", "month"].includes(search.period ?? "") ? search.period! : "all";
  const campaign = search.campaign && UUID.test(search.campaign) ? search.campaign : null;

  const [{ data: campaigns }, lbRes, deptRes] = await Promise.all([
    supabase.from("campaigns").select("id, title").eq("organisation_id", orgId).neq("status", "draft").order("created_at", { ascending: false }),
    view === "people"
      ? supabase.rpc("get_leaderboard", { p_org: orgId, p_period: campaign ? "all" : period, p_campaign: campaign, p_limit: 100 })
      : Promise.resolve({ data: [] }),
    view === "departments" ? supabase.rpc("get_department_leaderboard", { p_org: orgId, p_campaign: campaign }) : Promise.resolve({ data: [] }),
  ]);
  const rows = (lbRes.data ?? []) as LeaderboardRow[];
  type DeptRow = { department_id: string; department: string; members: number; participants: number; points: number; verified: number };
  const depts = (deptRes.data ?? []) as DeptRow[];
  const q = (o: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const merged = { view, period, campaign, ...o };
    Object.entries(merged).forEach(([k, v]) => v && !(k === "period" && v === "all") && !(k === "view" && v === "people") && p.set(k, v));
    const s = p.toString();
    return s ? `${basePath}?${s}` : basePath;
  };

  const podium = rows.filter((r) => r.rank <= 3).slice(0, 3);
  const podiumStyle = [
    "bg-highlight-soft border-highlight/30 text-highlight",
    "bg-secondary border-primary/20 text-primary",
    "bg-muted border-border text-muted-foreground",
  ];

  return (
    <>
      <Tabs
        active={view === "departments" ? "departments" : campaign ? "campaign" : period}
        items={[
          { key: "all", label: "All time", href: q({ view: "people", period: "all", campaign: null }) },
          { key: "month", label: "This month", href: q({ view: "people", period: "month", campaign: null }) },
          { key: "week", label: "This week", href: q({ view: "people", period: "week", campaign: null }) },
          { key: "departments", label: "Departments", href: q({ view: "departments", period: null }) },
        ]}
      />
      {(campaigns ?? []).length ? (
        <form action={basePath} className="mb-6 flex max-w-md gap-2">
          <input type="hidden" name="view" value={view} />
          <NativeSelect
            name="campaign"
            aria-label="Campaign"
            placeholder="All campaigns"
            options={((campaigns ?? []) as { id: string; title: string }[]).map((c) => ({ value: c.id, label: c.title }))}
            defaultValue={campaign ?? ""}
          />
          <Button type="submit" variant="outline">Show</Button>
        </form>
      ) : null}

      {view === "departments" ? (
        depts.length === 0 ? (
          <EmptyState title="No departments yet" body="Administrators can add departments on the Team page." />
        ) : (
          <Card>
            <CardContent>
              <ol className="divide-y">
                {depts.map((d, i) => (
                  <li key={d.department_id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                    <span className="text-muted-foreground w-6 text-right font-bold">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{d.department}</p>
                      <p className="text-muted-foreground text-xs">
                        {d.participants}/{d.members} participating ({d.members ? Math.round((d.participants / d.members) * 100) : 0}%) ·{" "}
                        {d.verified} verified activities
                      </p>
                    </div>
                    <p className="font-display text-lg font-bold">{d.points}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        )
      ) : rows.length === 0 ? (
        <EmptyState title="No points yet" body="Points appear here once submissions are approved." />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            {podium.map((r, i) => (
              <Card key={r.user_id} className={cn("items-center gap-2 border-2 py-6 text-center", podiumStyle[i])}>
                {i === 0 ? <Crown className="size-6" /> : <Medal className="size-6" />}
                <Initials name={r.full_name} className="size-12 text-base" />
                <p className="text-foreground font-display font-bold">{r.full_name}</p>
                <p className="text-muted-foreground text-xs">{r.department ?? "—"}</p>
                <p className="font-display text-foreground text-2xl font-extrabold">{r.points} pts</p>
              </Card>
            ))}
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Rankings</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="divide-y">
                {rows.map((r) => (
                  <li key={r.user_id} className={cn("flex items-center gap-3 py-3 first:pt-0 last:pb-0", r.is_me && "bg-secondary -mx-3 rounded-lg px-3")}>
                    <span className="text-muted-foreground w-6 text-right font-bold">{r.rank}</span>
                    <Initials name={r.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {r.full_name} {r.is_me ? <span className="text-primary text-xs">(you)</span> : null}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {r.department ?? "No department"} · {r.verified} verified
                      </p>
                    </div>
                    <p className="font-display font-bold">{r.points}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
