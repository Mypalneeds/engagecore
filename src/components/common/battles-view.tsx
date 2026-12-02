import { Swords } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Battle } from "@/types/database";

function perMember(points: number, members: number) {
  return members > 0 ? Math.round((points / members) * 10) / 10 : 0;
}

/** Head-to-head department battles, scored on points per member so a bigger team doesn't win by size. */
export function BattlesList({ battles, actions }: { battles: Battle[]; actions?: (b: Battle) => React.ReactNode }) {
  if (!battles.length) return <p className="text-muted-foreground text-sm">No department battles yet.</p>;
  const now = Date.now();
  return (
    <ul className="grid gap-3">
      {battles.map((b) => {
        const a = perMember(Number(b.a_points), Number(b.a_members));
        const z = perMember(Number(b.b_points), Number(b.b_members));
        const live = new Date(b.ends_at).getTime() > now;
        const total = a + z || 1;
        const leader = a === z ? null : a > z ? "a" : "b";
        return (
          <li key={b.id} className="rounded-xl border p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 font-semibold">
                <Swords className="text-primary size-4" aria-hidden /> {b.title}
              </p>
              <span className="flex items-center gap-2">
                <Badge variant={live ? "default" : "secondary"}>{live ? `Ends ${formatDate(b.ends_at)}` : "Finished"}</Badge>
                {actions?.(b)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {([
                ["a", b.a_name, a, b.a_points, b.a_members],
                ["b", b.b_name, z, b.b_points, b.b_members],
              ] as const).map(([side, name, score, pts, members]) => (
                <div key={side} className={cn("rounded-lg p-3", leader === side ? "bg-highlight-soft" : "bg-muted")}>
                  <p className="truncate font-medium">
                    {name} {leader === side ? (live ? "· leading" : "· won") : ""}
                  </p>
                  <p className="font-display text-2xl font-bold">{score}</p>
                  <p className="text-muted-foreground text-xs">
                    pts per person · {Number(pts)} pts, {Number(members)} people
                  </p>
                </div>
              ))}
            </div>
            <div className="bg-muted mt-3 flex h-2 overflow-hidden rounded-full" aria-hidden>
              <div className="bg-primary" style={{ width: `${(a / total) * 100}%` }} />
              <div className="bg-brand-orange" style={{ width: `${(z / total) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
