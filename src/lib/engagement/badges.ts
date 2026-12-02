import type { Achievements } from "@/types/database";

export type Badge = { key: string; label: string; description: string; earned: boolean; progress?: string };

/** Badges are computed from activity, so they can't be gamed by editing data and never need backfilling. */
export function badgesFor(a: Achievements): Badge[] {
  return [
    { key: "first", label: "First share", description: "Get your first submission approved.", earned: a.approved >= 1 },
    { key: "ten", label: "Regular", description: "10 approved submissions.", earned: a.approved >= 10, progress: `${Math.min(a.approved, 10)}/10` },
    { key: "fifty", label: "Champion", description: "50 approved submissions.", earned: a.approved >= 50, progress: `${Math.min(a.approved, 50)}/50` },
    { key: "streak3", label: "On a roll", description: "Active 3 weeks in a row.", earned: a.best_streak >= 3, progress: `${Math.min(a.best_streak, 3)}/3 weeks` },
    { key: "streak8", label: "Unstoppable", description: "Active 8 weeks in a row.", earned: a.best_streak >= 8, progress: `${Math.min(a.best_streak, 8)}/8 weeks` },
    { key: "platforms", label: "Everywhere", description: "Approved work on all 4 platforms.", earned: a.platforms >= 4, progress: `${a.platforms}/4` },
    { key: "top3", label: "Top 3 this month", description: "Finish the month in the top 3.", earned: a.month_rank != null && a.month_rank <= 3 },
    { key: "winner", label: "Prize winner", description: "Win a campaign reward.", earned: a.wins >= 1 },
    { key: "curious", label: "Curious", description: "Open 10 campaign links.", earned: a.clicks >= 10, progress: `${Math.min(a.clicks, 10)}/10` },
  ];
}

export const EMPTY_ACHIEVEMENTS: Achievements = {
  current_streak: 0,
  best_streak: 0,
  active_this_week: false,
  approved: 0,
  platforms: 0,
  campaigns: 0,
  wins: 0,
  clicks: 0,
  month_rank: null,
};
