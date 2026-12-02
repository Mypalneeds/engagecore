import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CAMPAIGN_STATUS, IDENTITY_STATUS, SUBMISSION_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { CampaignStatus, IdentityStatus, SubmissionStatus } from "@/types/database";

export function SubmissionBadge({ status }: { status: SubmissionStatus }) {
  const s = SUBMISSION_STATUS[status];
  return <Badge variant={s.tone} title={s.hint}>{s.label}</Badge>;
}

export function CampaignBadge({ status }: { status: CampaignStatus }) {
  const s = CAMPAIGN_STATUS[status];
  return <Badge variant={s.tone}>{s.label}</Badge>;
}

export function IdentityBadge({ status }: { status: IdentityStatus }) {
  const s = IDENTITY_STATUS[status];
  return <Badge variant={s.tone}>{s.label}</Badge>;
}

export function StatTile({ label, value, hint, icon: Icon, tone = "default" }: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "blue" | "orange" | "green";
}) {
  const toneClass = {
    default: "bg-brand-navy text-white",
    blue: "bg-primary text-white",
    orange: "bg-highlight text-white",
    green: "bg-success text-white",
  }[tone];
  const surface = {
    default: "border-t-brand-navy",
    blue: "bg-secondary border-blue-100 border-t-primary",
    orange: "bg-highlight-soft border-orange-100 border-t-highlight",
    green: "bg-success-soft border-green-100 border-t-success",
  }[tone];
  return (
    <Card className={cn("gap-0 border-t-4 py-5", surface)}>
      <CardContent className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted-foreground text-sm">{label}</p>
          <p className="font-display mt-1 text-2xl font-bold sm:text-3xl">{value}</p>
          {hint ? <p className="text-muted-foreground mt-1 text-xs">{hint}</p> : null}
        </div>
        {Icon ? (
          <div className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl shadow-sm", toneClass)}>
            <Icon className="size-5" aria-hidden />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="bg-secondary/70 rounded-xl border border-dashed border-blue-200 px-6 py-10 text-center">
      <p className="font-display font-semibold">{title}</p>
      {body ? <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Field({ label, name, hint, className, children, ...props }: {
  label: string;
  name: string;
  hint?: string;
  className?: string;
  children?: React.ReactNode;
} & Omit<React.ComponentProps<"input">, "name">) {
  return (
    <div className={cn("grid gap-2", className)}>
      <Label htmlFor={name}>{label}</Label>
      {children ?? <Input id={name} name={name} {...props} />}
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}

export function Table({ children, minWidth = 640 }: { children: React.ReactNode; minWidth?: number }) {
  return (
    <div className="-mx-6 overflow-x-auto">
      <table className="w-full text-left text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn("bg-secondary text-secondary-foreground border-b px-6 py-3 text-xs font-semibold tracking-wide uppercase", className)}>{children}</th>;
}
export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn("border-b px-6 py-3 align-middle", className)}>{children}</td>;
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto rounded-lg border bg-white p-1" aria-label="Views">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={cn(
            "shrink-0 rounded-md px-3 py-1.5 text-sm font-medium",
            t.key === active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Initials({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";
  return (
    <span className={cn("bg-secondary text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold", className)}>
      {initials}
    </span>
  );
}
