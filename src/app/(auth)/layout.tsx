import Image from "next/image";

import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-4 py-6 sm:px-8 lg:px-12">
        <Logo priority />
        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">{children}</div>
        </main>
        <p className="text-muted-foreground text-xs">© {new Date().getFullYear()} EngageCore</p>
      </div>
      <aside className="bg-brand-navy relative hidden overflow-hidden lg:block">
        <Image
          src="/images/website_hero.webp"
          alt=""
          fill
          sizes="55vw"
          className="object-cover object-right opacity-90"
          priority
        />
        <div className="from-brand-navy via-brand-navy/70 absolute inset-0 bg-gradient-to-t to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <p className="text-brand-orange font-display text-sm font-bold tracking-widest uppercase">
            Engage. Compete. Get Recognised.
          </p>
          <p className="font-display mt-3 max-w-md text-3xl leading-tight font-bold">
            Turn employee social engagement into something you can measure and reward.
          </p>
        </div>
      </aside>
    </div>
  );
}
