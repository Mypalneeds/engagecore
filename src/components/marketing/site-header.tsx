"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { MARKETING_LINKS } from "./links";


export function SiteHeader({ logo }: { logo: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={cn("sticky top-0 z-40 transition-all", scrolled || open ? "border-b bg-white/90 shadow-sm backdrop-blur-md" : "bg-white/70 backdrop-blur")}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        {logo}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {MARKETING_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                pathname === l.href ? "bg-secondary text-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm" className="rounded-full">
            <Link href="/register">Get started</Link>
          </Button>
          <button
            type="button"
            className="hover:bg-muted flex size-9 items-center justify-center rounded-lg md:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open ? (
        <nav className="border-t bg-white px-4 pb-4 md:hidden" aria-label="Mobile">
          {MARKETING_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="block border-b py-3 text-base font-medium">
              {l.label}
            </Link>
          ))}
          <Link href="/login" className="block py-3 text-base font-medium">Sign in</Link>
        </nav>
      ) : null}
    </header>
  );
}
