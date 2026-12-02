import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, Megaphone, ScanSearch, Trophy } from "lucide-react";

import { Button } from "@/components/ui/button";

const STEPS = [
  {
    icon: Megaphone,
    title: "Launch a campaign",
    body: "Add your Instagram, Facebook, TikTok or LinkedIn post links and set the challenges and points.",
  },
  {
    icon: ScanSearch,
    title: "Employees submit proof",
    body: "Staff engage with the post and upload a screenshot. EngageCore AI checks the platform, activity and username.",
  },
  {
    icon: BadgeCheck,
    title: "You stay in control",
    body: "Clear matches move fast. Anything uncertain goes to a human reviewer, who has the final say.",
  },
  {
    icon: Trophy,
    title: "Rank and reward",
    body: "Approved activity earns points, leaderboards update, and you can recognise top performers.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="bg-brand-navy relative overflow-hidden text-white">
        <Image
          src="/images/website_hero.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[70%_center] opacity-60 lg:opacity-100"
        />
        <div className="from-brand-navy via-brand-navy/85 absolute inset-0 bg-gradient-to-r to-transparent" />
        <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28 lg:py-36">
          <p className="text-brand-orange font-display text-sm font-bold tracking-widest uppercase">
            Engage. Compete. Get Recognised.
          </p>
          <h1 className="mt-4 max-w-2xl text-4xl leading-tight font-extrabold sm:text-5xl">
            Mobilise your team around your brand&apos;s social media.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-white/80">
            Replace WhatsApp screenshots and spreadsheets with structured campaigns, AI-assisted verification,
            live leaderboards and rewards.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" variant="highlight">
              <Link href="/register">Register your organisation</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold">How EngageCore works</h2>
          <p className="text-muted-foreground mt-3">
            One place for campaigns, participation, verification, scoring and rewards.
          </p>
        </div>
        <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="shadow-card rounded-xl border p-6">
              <div className="bg-secondary text-primary flex size-11 items-center justify-center rounded-lg">
                <step.icon className="size-5" aria-hidden />
              </div>
              <p className="text-muted-foreground mt-5 text-xs font-semibold">STEP {i + 1}</p>
              <h3 className="mt-1 text-lg font-bold">{step.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-brand-soft-blue">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2">
          <div className="relative aspect-[3/2] overflow-hidden rounded-2xl">
            <Image src="/images/website_campaigns.webp" alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
          </div>
          <div>
            <h2 className="text-3xl font-bold">Participation you can actually measure</h2>
            <p className="text-muted-foreground mt-4">
              Every employee registers their social usernames once. Each submission is matched to the person who made
              it, duplicates are caught, and every point is backed by a transaction record.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2">
        <div className="lg:order-2">
          <div className="relative aspect-[3/2] overflow-hidden rounded-2xl">
            <Image src="/images/website_rewards.webp" alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
          </div>
        </div>
        <div>
          <h2 className="text-3xl font-bold">Healthy competition, fairly rewarded</h2>
          <p className="text-muted-foreground mt-4">
            Leaderboards by employee, department and campaign keep things transparent. Configure rewards and recognise
            the people who grow your brand.
          </p>
          <Button asChild size="lg" className="mt-8">
            <Link href="/register">Create your workspace</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
