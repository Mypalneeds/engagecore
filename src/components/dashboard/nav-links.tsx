"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BarChart3,
  Bell,
  Building2,
  ClipboardCheck,
  FileText,
  Fingerprint,
  Home,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trophy,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  award: Award,
  chart: BarChart3,
  bell: Bell,
  building: Building2,
  review: ClipboardCheck,
  identity: Fingerprint,
  home: Home,
  dashboard: LayoutDashboard,
  list: ListChecks,
  megaphone: Megaphone,
  settings: Settings,
  store: ShoppingBag,
  wall: Sparkles,
  report: FileText,
  shield: ShieldCheck,
  trophy: Trophy,
  user: UserRound,
  users: Users,
};

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS | string; badge?: number; exact?: boolean };

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function NavLinks({ items, compact }: { items: NavItem[]; compact?: boolean }) {
  const pathname = usePathname();
  return (
    <>
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? LayoutDashboard;
        const active = isActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg text-sm font-medium transition-colors",
              compact ? "shrink-0 px-3 py-1.5" : "px-3 py-2.5",
              active ? "bg-sidebar-primary relative text-white shadow-sm before:bg-highlight before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r-full" : "hover:bg-sidebar-accent text-sidebar-foreground hover:text-white",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
            {item.badge ? (
              <span className="bg-highlight ml-auto rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold text-white">
                {item.badge > 99 ? "99+" : item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </>
  );
}
