"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

import { cn } from "@/lib/utils";

/** Mobile navigation: a hamburger in the top bar opens the full sidebar as a slide-out drawer. */
export function MobileSidebar({ brand, actions, children }: { brand: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <header className="bg-sidebar sticky top-0 z-30 lg:hidden">
        <div className="flex h-14 items-center gap-2 px-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="hover:bg-sidebar-accent flex size-10 items-center justify-center rounded-lg text-white"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="mobile-sidebar"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1">{brand}</div>
          {actions}
        </div>
      </header>

      <div
        className={cn("fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")}
        onClick={() => setOpen(false)}
        aria-hidden
      />
      <aside
        id="mobile-sidebar"
        className={cn(
          "bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-50 flex w-[82%] max-w-[300px] flex-col shadow-2xl transition-transform duration-300 ease-out lg:hidden",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Menu"
        inert={!open}
      >
        <div className="flex items-center justify-between px-5 py-5">
          {brand}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="hover:bg-sidebar-accent flex size-9 items-center justify-center rounded-lg text-white/80"
            aria-label="Close menu"
          >
            <X className="size-5" />
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}
