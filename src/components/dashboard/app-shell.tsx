import Link from "next/link";
import { LogOut, type LucideIcon } from "lucide-react";

import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type NavItem = { href: string; label: string; icon: LucideIcon };

type AppShellProps = {
  nav: NavItem[];
  activeHref: string;
  user: { name: string; email: string; roleLabel: string };
  workspaceName: string;
  children: React.ReactNode;
};

/** Shared layout for the organisation, employee and super-admin areas. Mobile-first. */
export function AppShell({ nav, activeHref, user, workspaceName, children }: AppShellProps) {
  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || user.email[0]?.toUpperCase();

  return (
    <div className="bg-muted min-h-svh lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="bg-sidebar text-sidebar-foreground hidden flex-col lg:sticky lg:top-0 lg:flex lg:h-svh">
        <div className="px-5 py-6">
          <Logo surface="dark" href={activeHref} />
          <p className="mt-6 truncate text-xs font-semibold tracking-wider text-white/50 uppercase">{workspaceName}</p>
        </div>
        <nav className="flex-1 space-y-1 px-3" aria-label="Main">
          {nav.map((item) => (
            <NavLink key={item.href} item={item} active={item.href === activeHref} />
          ))}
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
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="bg-sidebar sticky top-0 z-30 lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Logo surface="dark" href={activeHref} />
            <form action={signOut}>
              <Button type="submit" variant="ghost" size="sm" className="hover:bg-sidebar-accent text-white/80 hover:text-white">
                <LogOut /> Sign out
              </Button>
            </form>
          </div>
          {nav.length > 1 ? (
            <nav className="flex gap-1 overflow-x-auto px-3 pb-2" aria-label="Main">
              {nav.map((item) => (
                <NavLink key={item.href} item={item} active={item.href === activeHref} compact />
              ))}
            </nav>
          ) : null}
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}

function NavLink({ item, active, compact }: { item: NavItem; active: boolean; compact?: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg text-sm font-medium transition-colors",
        compact ? "shrink-0 px-3 py-1.5" : "px-3 py-2.5",
        active ? "bg-sidebar-primary text-white" : "hover:bg-sidebar-accent text-sidebar-foreground hover:text-white",
      )}
    >
      <item.icon className="size-4" aria-hidden />
      {item.label}
    </Link>
  );
}

export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
      {description ? <p className="text-muted-foreground mt-2">{description}</p> : null}
    </div>
  );
}
