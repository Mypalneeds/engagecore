import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { MARKETING_LINKS } from "@/components/marketing/links";
import { SiteHeader } from "@/components/marketing/site-header";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader logo={<Logo priority />} />
      <main className="flex-1">{children}</main>
      <footer className="bg-brand-navy text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo surface="dark" />
            <p className="mt-4 max-w-sm text-sm text-white/65">
              EngageCore turns employee social media engagement into campaigns you can verify, measure and reward.
            </p>
            <p className="font-display text-brand-orange mt-5 text-sm font-bold">Engage. Compete. Get Recognised.</p>
          </div>
          <div>
            <p className="text-sm font-bold tracking-wider text-white/50 uppercase">Product</p>
            <ul className="mt-4 grid gap-2.5 text-sm">
              {MARKETING_LINKS.map((l) => (
                <li key={l.href}><Link href={l.href} className="text-white/80 hover:text-white">{l.label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-bold tracking-wider text-white/50 uppercase">Get started</p>
            <ul className="mt-4 grid gap-2.5 text-sm">
              <li><Link href="/register" className="text-white/80 hover:text-white">Register your organisation</Link></li>
              <li><Link href="/login" className="text-white/80 hover:text-white">Sign in</Link></li>
              <li><Link href="/forgot-password" className="text-white/80 hover:text-white">Reset password</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-white/50 sm:px-6">© {new Date().getFullYear()} EngageCore. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
