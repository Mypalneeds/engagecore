import Link from "next/link";
import { Bell, LogOut } from "lucide-react";

import { signOut } from "@/app/(auth)/actions";
import { switchWorkspace } from "@/lib/auth/workspace-actions";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { brandStyle, type Branding } from "@/lib/engagement/branding";

import { MobileSidebar } from "./mobile-sidebar";
import { NavLinks, type NavItem } from "./nav-links";

export type { NavItem };

type AppShellProps = {
  nav: NavItem[];
  homeHref: string;
  notificationsHref?: string;
  unread?: number;
  user: { name: string; email: string; roleLabel: string };
  workspaceName: string;
  /** Other organisations the user belongs to, for switching. */
  workspaces?: { id: string; name: string; roleLabel: string }[];
  /** The organisation's own logo and colour, when set. */
  brand?: Branding;
  children: React.ReactNode;
};

/** Shared layout for the organisation, employee and super-admin areas. Mobile-first. */
export function AppShell({ nav, homeHref, notificationsHref, unread = 0, user, workspaceName, workspaces = [], brand, children }: AppShellProps) {
  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || user.email[0]?.toUpperCase();

  const bell = notificationsHref ? (
    <Link
      href={notificationsHref}
      className="hover:bg-sidebar-accent relative flex size-9 items-center justify-center rounded-lg text-white/80 hover:text-white"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
    >
      <Bell className="size-4" />
      {unread ? <span className="bg-highlight absolute top-1.5 right-1.5 size-2 rounded-full" /> : null}
    </Link>
  ) : null;

  const orgLogo = brand?.logoUrl ? (
    <div className="mx-3 mb-3 flex h-14 items-center justify-center rounded-lg bg-white px-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={brand.logoUrl} alt={workspaceName} className="max-h-10 max-w-full object-contain" />
    </div>
  ) : null;

  const body = (
    <>
      {orgLogo}
      {workspaces.length ? (
        <details className="group mx-3 mb-3 rounded-lg">
          <summary className="hover:bg-sidebar-accent flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold tracking-wider text-white/60 uppercase [&::-webkit-details-marker]:hidden">
            <span className="truncate">{workspaceName}</span>
            <span className="text-[10px] normal-case group-open:hidden">Switch</span>
          </summary>
          <div className="mt-1 grid gap-1">
            {workspaces.map((w) => (
              <form key={w.id} action={switchWorkspace}>
                <input type="hidden" name="org" value={w.id} />
                <button type="submit" className="hover:bg-sidebar-accent w-full rounded-lg px-2 py-1.5 text-left text-sm text-white/85">
                  <span className="block truncate">{w.name}</span>
                  <span className="block truncate text-xs text-white/50">{w.roleLabel}</span>
                </button>
              </form>
            ))}
          </div>
        </details>
      ) : (
        <p className="truncate px-5 pb-3 text-xs font-semibold tracking-wider text-white/50 uppercase">{workspaceName}</p>
      )}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main">
        <NavLinks items={nav} />
      </nav>
      <div className="border-sidebar-border flex items-center gap-3 border-t px-4 py-4">
        <div className="bg-sidebar-primary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{user.name || user.email}</p>
          <p className="truncate text-xs">{user.roleLabel}</p>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="icon" className="hover:bg-sidebar-accent text-white/70 hover:text-white" aria-label="Sign out">
            <LogOut />
          </Button>
        </form>
      </div>
    </>
  );

  return (
    <div className="bg-canvas min-h-svh lg:grid lg:grid-cols-[260px_minmax(0,1fr)]" style={brandStyle(brand?.color ?? null)}>
      <aside className="bg-sidebar text-sidebar-foreground hidden flex-col lg:sticky lg:top-0 lg:flex lg:h-svh">
        <div className="flex items-center justify-between px-5 py-6">
          <Logo surface="dark" href={homeHref} />
          {bell}
        </div>
        {body}
      </aside>

      <div className="flex min-w-0 flex-col">
        <MobileSidebar brand={<Logo surface="dark" href={homeHref} />} actions={bell}>
          {body}
        </MobileSidebar>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions, back }: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="bg-brand-navy relative mb-8 overflow-hidden rounded-2xl px-5 py-6 text-white shadow-card sm:px-7 sm:py-7 print:bg-white print:text-black">
      {/* Quiet brand shapes: a blue disc and an orange edge, no gradients */}
      <span aria-hidden className="bg-primary/35 pointer-events-none absolute -top-16 -right-10 size-48 rounded-full print:hidden" />
      <span aria-hidden className="bg-brand-orange absolute top-0 left-0 h-1 w-24 print:hidden" />
      <div className="relative">
        {back ? (
          <Link href={back.href} className="mb-3 inline-block text-sm text-white/70 hover:text-white">
            ← {back.label}
          </Link>
        ) : null}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold break-words text-white sm:text-3xl print:text-black">{title}</h1>
            {description ? <div className="mt-2 max-w-3xl text-white/75 print:text-black">{description}</div> : null}
          </div>
          {actions ? <div className="text-foreground flex shrink-0 flex-wrap gap-2 [&_[role=alert]]:text-red-200 [&_[role=status]]:text-white">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}
