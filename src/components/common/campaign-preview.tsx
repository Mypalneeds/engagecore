import { CalendarDays, Gift, Sparkles } from "lucide-react";

import { CampaignMediaGallery, type MediaItem } from "@/components/common/campaign-media";
import { ACTIVITY_LABELS, PLATFORM_LABELS, formatDate, formatMoney, ordinal } from "@/lib/labels";
import type { EngagementActivity, SocialPlatform } from "@/types/database";

export type InviteCampaign = {
  id: string;
  title: string;
  description: string | null;
  rules: string | null;
  starts_at: string;
  ends_at: string;
  organisation_name: string;
  media: MediaItem[];
  challenges: { platform: SocialPlatform; activity: EngagementActivity; points: number }[];
  rewards: { name: string; position: number; value: number | null; currency: string }[];
};

/** What an invited person sees about the campaign before they create an account. */
export function CampaignPreview({ c }: { c: InviteCampaign }) {
  const total = c.challenges.reduce((a, ch) => a + ch.points, 0);
  const platforms = [...new Set(c.challenges.map((ch) => ch.platform))];
  return (
    <section className="@container overflow-hidden rounded-2xl border bg-white shadow-card" aria-label="Campaign preview">
      {c.media.length ? <CampaignMediaGallery items={c.media.slice(0, 4)} className="p-3 pb-0" /> : null}
      <div className="grid gap-4 p-5">
        <div>
          <p className="text-brand-orange text-xs font-bold tracking-widest uppercase">Campaign</p>
          <h2 className="mt-1 text-xl font-bold">{c.title}</h2>
          <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-sm">
            <CalendarDays className="size-4" aria-hidden /> {formatDate(c.starts_at)} – {formatDate(c.ends_at)}
          </p>
        </div>
        {c.description ? <p className="line-clamp-4 text-sm whitespace-pre-line">{c.description}</p> : null}
        {c.challenges.length ? (
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <Sparkles className="text-brand-orange size-4" aria-hidden /> Earn up to {total} points
              {platforms.length ? <span className="text-muted-foreground font-normal">on {platforms.map((p) => PLATFORM_LABELS[p]).join(", ")}</span> : null}
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {c.challenges.slice(0, 8).map((ch, i) => (
                <li key={i} className="bg-secondary text-secondary-foreground rounded-full px-2.5 py-1 text-xs font-medium">
                  {ACTIVITY_LABELS[ch.activity]} · {ch.points} pts
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {c.rewards.length ? (
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <Gift className="text-brand-orange size-4" aria-hidden /> Rewards
            </p>
            <ul className="text-muted-foreground mt-1 grid gap-0.5 text-sm">
              {c.rewards.slice(0, 5).map((r, i) => (
                <li key={i}>
                  {ordinal(r.position)}: <span className="text-foreground font-medium">{r.name}</span>
                  {r.value != null ? ` · ${formatMoney(r.value, r.currency)}` : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
