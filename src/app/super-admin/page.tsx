import type { Metadata } from "next";

import { PageHeader } from "@/components/dashboard/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireArea } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Organisations" };

export default async function SuperAdminPage() {
  await requireArea("super-admin");
  const supabase = await createClient();
  // RLS limits super admins to the organisation directory; employee evidence stays private (PRD §5.4).
  const { data: orgs, error } = await supabase
    .from("organisations")
    .select("id, name, industry, company_size, status, created_at")
    .order("created_at", { ascending: false });

  const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
  const active = orgs?.filter((o) => o.status === "active").length ?? 0;

  return (
    <>
      <PageHeader title="Organisations" description="Every workspace registered on EngageCore." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Registered organisations" value={orgs?.length ?? 0} />
        <Stat label="Active" value={active} />
        <Stat label="Suspended" value={(orgs?.length ?? 0) - active} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Directory</CardTitle>
          <CardDescription>Newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          {error ? (
            <p className="text-destructive text-sm">Couldn&apos;t load organisations.</p>
          ) : !orgs || orgs.length === 0 ? (
            <p className="text-muted-foreground text-sm">No organisations have registered yet.</p>
          ) : (
            <div className="-mx-6 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-muted-foreground border-b">
                  <tr>
                    <th className="px-6 py-3 font-medium">Organisation</th>
                    <th className="px-6 py-3 font-medium">Industry</th>
                    <th className="px-6 py-3 font-medium">Size</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {orgs.map((o) => (
                    <tr key={o.id}>
                      <td className="px-6 py-3 font-medium">{o.name}</td>
                      <td className="text-muted-foreground px-6 py-3">{o.industry ?? "—"}</td>
                      <td className="text-muted-foreground px-6 py-3">{o.company_size ?? "—"}</td>
                      <td className="px-6 py-3">
                        <Badge variant={o.status === "active" ? "success" : "destructive"} className="capitalize">
                          {o.status}
                        </Badge>
                      </td>
                      <td className="text-muted-foreground px-6 py-3">{fmt.format(new Date(o.created_at))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="gap-2 py-5">
      <CardContent>
        <p className="text-muted-foreground text-sm">{label}</p>
        <p className="font-display mt-1 text-3xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}
