import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const TONES = {
  blue: "bg-primary text-white hover:bg-primary/90",
  orange: "bg-highlight text-white hover:bg-highlight/90",
  green: "bg-success text-white hover:bg-success/90",
  navy: "bg-brand-navy text-white hover:bg-brand-navy/90",
} as const;

export type QuickLink = { href: string; label: string; hint: string; icon: LucideIcon; tone: keyof typeof TONES };

/** Big coloured shortcuts to the most common jobs. */
export function QuickLinks({ items }: { items: QuickLink[] }) {
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ href, label, hint, icon: Icon, tone }) => (
        <Link key={href} href={href} className={cn("group flex flex-col gap-3 rounded-xl p-4 shadow-card transition hover:-translate-y-0.5", TONES[tone])}>
          <span className="flex items-center justify-between">
            <span className="flex size-9 items-center justify-center rounded-lg bg-white/15">
              <Icon className="size-5" aria-hidden />
            </span>
            <ArrowRight className="size-4 opacity-70 transition group-hover:translate-x-0.5" aria-hidden />
          </span>
          <span>
            <span className="block font-semibold">{label}</span>
            <span className="block text-xs text-white/80">{hint}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
