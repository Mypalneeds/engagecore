import { Award, Flame, Lock } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { badgesFor } from "@/lib/engagement/badges";
import { cn } from "@/lib/utils";
import type { Achievements } from "@/types/database";

/** Weekly streak and badges, computed from approved work. */
export function AchievementsCard({ a, title = "Your streak and badges" }: { a: Achievements; title?: string }) {
  const badges = badgesFor(a);
  const earned = badges.filter((b) => b.earned).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Flame className="text-brand-orange size-5" aria-hidden /> {title}
        </CardTitle>
        <CardDescription>
          {a.current_streak > 0
            ? `${a.current_streak}-week streak${a.active_this_week ? "" : ". Get something approved this week to keep it going"}.`
            : "Get a submission approved this week to start a streak."}{" "}
          Best: {a.best_streak} week{a.best_streak === 1 ? "" : "s"}. {earned} of {badges.length} badges earned.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-2 gap-2 @md:grid-cols-3 @2xl:grid-cols-5">
          {badges.map((b) => (
            <li
              key={b.key}
              title={b.description}
              className={cn("flex items-start gap-2 rounded-lg border p-2.5 text-sm", b.earned ? "bg-highlight-soft border-highlight/30" : "bg-muted/50 text-muted-foreground")}
            >
              {b.earned ? <Award className="text-brand-orange mt-0.5 size-4 shrink-0" aria-hidden /> : <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />}
              <span className="min-w-0">
                <span className={cn("block font-medium", b.earned && "text-foreground")}>{b.label}</span>
                <span className="block text-xs">{b.earned ? b.description : (b.progress ?? b.description)}</span>
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
