import type { EngagementActivity } from "@/types/database";

/**
 * Share of a person's audience that typically sees each kind of action. Deliberately conservative
 * so the estimate is defensible: a share or repost puts the post in front of followers, a like or
 * comment only surfaces it to some of them.
 */
export const REACH_FACTOR: Record<EngagementActivity, number> = {
  share: 1,
  repost: 1,
  special: 0.5,
  comment: 0.3,
  like: 0.1,
  save: 0.05,
  follow: 0,
};

export type ImpactInput = {
  activities: Partial<Record<EngagementActivity, number>>;
  clicks: number;
  avgAudience: number;
  cpm: number;
  cpc: number;
};

export type Impact = { reach: number; adValue: number; impressionsValue: number; clicksValue: number };

/** Estimated people reached and what buying the same reach and clicks as ads would have cost. */
export function estimateImpact({ activities, clicks, avgAudience, cpm, cpc }: ImpactInput): Impact {
  const reach = Math.round(
    Object.entries(activities).reduce((sum, [activity, n]) => sum + (n ?? 0) * avgAudience * (REACH_FACTOR[activity as EngagementActivity] ?? 0), 0),
  );
  const impressionsValue = (reach / 1000) * Number(cpm);
  const clicksValue = clicks * Number(cpc);
  return { reach, adValue: impressionsValue + clicksValue, impressionsValue, clicksValue };
}

export function formatCompact(n: number): string {
  return new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}
