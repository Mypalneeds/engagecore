import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  FileSpreadsheet,
  Link2,
  Lock,
  Minus,
  Plus,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { FAQS } from "./faq-data";
import { Reveal } from "./reveal";

/*
 * Marketing sections. Palette: brand blue, deep navy and neutrals, with core orange as the
 * single accent. Motion is limited to a short fade-in on scroll and quiet hover states.
 */

const container = "mx-auto max-w-6xl px-4 sm:px-6";

export function Eyebrow({ children, className, tone = "accent" }: { children: React.ReactNode; className?: string; tone?: "accent" | "light" }) {
  return (
    <p className={cn("text-xs font-semibold tracking-[0.16em] uppercase", tone === "accent" ? "text-brand-orange" : "text-white/60", className)}>
      {children}
    </p>
  );
}

/** Kept for page titles: highlights a phrase in brand blue (or orange on dark backgrounds). */
export function Accent({ children, onDark }: { children: React.ReactNode; onDark?: boolean }) {
  return <span className={onDark ? "text-brand-orange" : "text-primary"}>{children}</span>;
}

export function SectionHeading({ eyebrow, title, body, center }: { eyebrow: string; title: React.ReactNode; body?: string; center?: boolean }) {
  return (
    <Reveal className={cn("max-w-2xl", center && "mx-auto text-center")}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-brand-navy mt-3 text-3xl leading-tight font-bold sm:text-4xl">{title}</h2>
      {body ? <p className="text-muted-foreground mt-4 text-lg leading-relaxed">{body}</p> : null}
    </Reveal>
  );
}

export function PageHero({ eyebrow, title, body }: { eyebrow: string; title: React.ReactNode; body: string }) {
  return (
    <section className="border-b bg-white">
      <div className={cn(container, "py-16 sm:py-24")}>
        <Reveal className="max-w-3xl">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="text-brand-navy mt-4 text-4xl leading-[1.1] font-bold sm:text-5xl">{title}</h1>
          <p className="text-muted-foreground mt-5 max-w-2xl text-lg leading-relaxed">{body}</p>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* Hero                                                                       */
/* ------------------------------------------------------------------------- */

export function Hero() {
  return (
    <section className="bg-white">
      <div className={cn(container, "grid items-center gap-12 pt-14 pb-16 sm:pt-20 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pt-24 lg:pb-24")}>
        <Reveal>
          <h1 className="text-brand-navy text-4xl leading-[1.08] font-bold sm:text-5xl lg:text-[3.5rem]">
            Get your whole team behind every <Accent>brand post</Accent>.
          </h1>
          <p className="text-muted-foreground mt-6 max-w-xl text-lg leading-relaxed">
            EngageCore runs your social media campaigns from start to finish. Employees engage and upload proof, AI checks every
            screenshot, and points, leaderboards and rewards keep people coming back.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-12 px-6 text-base">
              <Link href="/register">
                Register your organisation <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
              <Link href="/how-it-works">See how it works</Link>
            </Button>
          </div>
          <ul className="text-muted-foreground mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {["No social media passwords needed", "AI and human review", "Works on any phone"].map((t) => (
              <li key={t} className="flex items-center gap-2 whitespace-nowrap">
                <Check className="text-primary size-4" aria-hidden /> {t}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={120}>
          <HeroVisual />
        </Reveal>
      </div>
      <PlatformRow />
    </section>
  );
}

function HeroVisual() {
  return (
    <div className="relative">
      <div className="bg-brand-soft-blue absolute -inset-3 -z-0 rounded-3xl sm:-inset-5" aria-hidden />
      <div className="relative overflow-hidden rounded-2xl border bg-white shadow-[0_24px_60px_-20px_rgba(16,24,40,0.25)]">
        <Image src="/images/website_hero.webp" alt="EngageCore dashboard with campaigns and leaderboard" width={1920} height={1080} sizes="(min-width: 1024px) 560px, 100vw" priority className="h-auto w-full" />
      </div>
      <div className="absolute -bottom-6 left-4 w-[min(19rem,85%)] rounded-xl border bg-white p-4 shadow-lg sm:-left-6" aria-hidden>
        <div className="flex items-center justify-between gap-3">
          <p className="text-brand-navy text-sm font-semibold">Instagram · Comment</p>
          <span className="bg-success-soft text-success shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap">AI matched</span>
        </div>
        <div className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full">
          <div className="bg-primary h-full w-[94%] rounded-full" />
        </div>
        <p className="text-muted-foreground mt-2 text-xs">Confidence 94% · username verified</p>
      </div>
    </div>
  );
}

export function PlatformRow() {
  return (
    <div className="border-y bg-[#f9fafb]">
      <div className={cn(container, "flex flex-col items-center gap-4 py-6 sm:flex-row sm:justify-between")}>
        <p className="text-muted-foreground text-sm">Campaigns across the platforms your audience uses</p>
        <ul className="text-brand-navy/70 flex flex-wrap justify-center gap-x-8 gap-y-2 text-base font-semibold">
          {["Instagram", "Facebook", "TikTok", "LinkedIn"].map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/* Employee advocacy (problem → solution)                                     */
/* ------------------------------------------------------------------------- */

export function BeforeAfter() {
  const rows = [
    ["Requests to like posts scattered across group chats", "One campaign page with every post and challenge"],
    ["Screenshots lost in message threads", "Each screenshot checked by AI and stored securely"],
    ["Points tracked by hand in a spreadsheet", "Points awarded on approval, leaderboards update themselves"],
    ["No view of who actually took part", "Participation by person, department and campaign"],
  ];
  return (
    <section className={cn(container, "py-20 sm:py-28")}>
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <SectionHeading
          eyebrow="Employee advocacy, organised"
          title="Your people are your best reach. Give them a proper way to show up."
          body="Most teams already ask staff to engage with brand posts. EngageCore replaces the manual chasing with a clear, fair and measurable process."
        />
        <Reveal delay={100} className="overflow-hidden rounded-2xl border">
          <div className="text-muted-foreground grid grid-cols-2 border-b bg-[#f9fafb] text-xs font-semibold tracking-wider uppercase">
            <p className="px-5 py-3">Today</p>
            <p className="text-primary border-l px-5 py-3">With EngageCore</p>
          </div>
          {rows.map(([a, b]) => (
            <div key={a} className="grid grid-cols-2 border-b text-sm last:border-b-0">
              <p className="text-muted-foreground px-5 py-4">{a}</p>
              <p className="text-brand-navy flex gap-2 border-l px-5 py-4 font-medium">
                <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden /> {b}
              </p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* How it works                                                               */
/* ------------------------------------------------------------------------- */

export const STEPS = [
  { title: "Create a campaign", body: "Add post links, featured images or videos, the activities that count and their points." },
  { title: "Invite your team", body: "Share one public link with staff, or private links for admins. Invitees preview the campaign first." },
  { title: "Engage and upload", body: "Employees like, comment or share on their own phones, then upload a screenshot." },
  { title: "Verify", body: "AI checks platform, username and activity. Anything unclear goes to a human reviewer." },
  { title: "Rank and reward", body: "Approved activity earns points, leaderboards update and winners are calculated." },
];

export function HowItWorks({ withHeading = true }: { withHeading?: boolean }) {
  return (
    <section className="border-y bg-[#f9fafb]">
      <div className={cn(container, "py-20 sm:py-28")}>
        {withHeading ? <SectionHeading eyebrow="How it works" title="From post to podium in five steps" /> : null}
        <ol className={cn("grid gap-px overflow-hidden rounded-2xl border bg-[var(--border)] sm:grid-cols-2 lg:grid-cols-5", withHeading && "mt-12")}>
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 70} className="bg-white p-6">
              <p className="text-brand-orange font-display text-sm font-bold">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="text-brand-navy mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* Features                                                                   */
/* ------------------------------------------------------------------------- */

function ReviewMock() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-white shadow-[0_24px_60px_-24px_rgba(16,24,40,0.25)]" aria-hidden>
      <div className="flex items-center justify-between border-b px-5 py-3">
        <p className="text-brand-navy text-sm font-semibold">Submission review</p>
        <span className="bg-warning-soft text-warning rounded-md px-2 py-0.5 text-xs font-semibold">Pending review</span>
      </div>
      <div className="grid gap-5 p-5 sm:grid-cols-[0.9fr_1.1fr]">
        <div className="bg-muted rounded-xl border p-3">
          <div className="flex items-center gap-2">
            <div className="bg-brand-navy/15 size-6 rounded-full" />
            <div className="bg-brand-navy/15 h-2 w-20 rounded" />
          </div>
          <div className="bg-brand-soft-blue mt-3 aspect-[4/3] rounded-lg" />
          <div className="mt-3 grid gap-1.5">
            <div className="bg-brand-navy/15 h-2 w-full rounded" />
            <div className="bg-brand-navy/15 h-2 w-2/3 rounded" />
          </div>
        </div>
        <div className="text-sm">
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">AI checks</p>
          <ul className="mt-3 grid gap-2.5">
            {[
              ["Platform", "Instagram", true],
              ["Username", "@ada.okafor", true],
              ["Activity", "Comment", true],
              ["Confidence", "78%", false],
            ].map(([k, v, okay]) => (
              <li key={k as string} className="flex items-center justify-between gap-3 border-b pb-2 last:border-b-0">
                <span className="text-muted-foreground">{k}</span>
                <span className={cn("font-medium", okay ? "text-brand-navy" : "text-warning")}>{v}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <span className="bg-primary rounded-md px-3 py-1.5 text-xs font-semibold text-white">Approve</span>
            <span className="text-brand-navy rounded-md border px-3 py-1.5 text-xs font-semibold">Reject</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureRow({ eyebrow, title, body, points, visual, flip }: { eyebrow: string; title: string; body: string; points: string[]; visual: React.ReactNode; flip?: boolean }) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
      <Reveal className={flip ? "lg:order-2" : ""}>{visual}</Reveal>
      <Reveal delay={100}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h3 className="text-brand-navy mt-3 text-2xl font-bold sm:text-3xl">{title}</h3>
        <p className="text-muted-foreground mt-4 leading-relaxed">{body}</p>
        <ul className="mt-6 grid gap-3">
          {points.map((p) => (
            <li key={p} className="text-brand-navy flex gap-3 text-sm">
              <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden /> {p}
            </li>
          ))}
        </ul>
      </Reveal>
    </div>
  );
}

function PhotoFrame({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border shadow-[0_24px_60px_-24px_rgba(16,24,40,0.25)]">
      <Image src={src} alt={alt} width={1920} height={1280} sizes="(min-width: 1024px) 560px, 100vw" className="h-auto w-full" />
    </div>
  );
}

const SMALL_FEATURES = [
  { icon: Link2, title: "Public and private invites", body: "One link for the whole team, or personal links locked to an email for admins." },
  { icon: Users, title: "Departments and roles", body: "Owners, admins, marketing managers, reviewers and employees, each with the right access." },
  { icon: BarChart3, title: "Analytics and link clicks", body: "Clicks on every post, participation rate, approvals, and points by platform, activity and department." },
  { icon: FileSpreadsheet, title: "CSV import and export", body: "Import your staff list, and export submissions, points and leaderboards." },
  { icon: Bell, title: "Notifications", body: "Employees hear about new campaigns and approvals. Admins hear about new members." },
  { icon: Lock, title: "Private by design", body: "Screenshots stay inside your organisation. No social media passwords, ever." },
];

export function Features() {
  return (
    <section className={cn(container, "py-20 sm:py-28")}>
      <SectionHeading eyebrow="Features" title="Everything a campaign needs, nothing it doesn't" />
      <div className="mt-14 grid gap-20 sm:gap-24">
        <FeatureRow
          eyebrow="Verification"
          title="AI checks the proof. People make the call."
          body="Every screenshot is read by a vision model that confirms the platform, the visible username and the activity, and gives a confidence score. Reviewers see the reasoning and decide."
          points={["Duplicate screenshots are flagged automatically", "Auto-approval is optional and off by default", "Approve, reject or ask for a resubmission with a note"]}
          visual={<ReviewMock />}
        />
        <FeatureRow
          flip
          eyebrow="Campaigns"
          title="Campaigns people understand at a glance"
          body="Add the posts, featured images or videos, the rules and the points for each activity. Employees see exactly what to do and what it's worth."
          points={["Instagram, Facebook, TikTok and LinkedIn", "Likes, comments, shares, reposts, follows and saves", "Limit campaigns to specific departments"]}
          visual={<PhotoFrame src="/images/website_campaigns.webp" alt="Campaign management screen" />}
        />
        <FeatureRow
          eyebrow="Recognition"
          title="Leaderboards and rewards that feel fair"
          body="Points come from approved submissions and tracked post clicks, and are recorded in a ledger that can't be edited. Winners are calculated from the leaderboard, and you track payment when it's done."
          points={["Weekly, monthly, campaign and department rankings", "Cash, vouchers, merchandise or recognition", "Every point traceable to a submission or adjustment"]}
          visual={<PhotoFrame src="/images/website_rewards.webp" alt="Leaderboard and rewards screen" />}
        />
      </div>
      <div className="mt-24 grid gap-px overflow-hidden rounded-2xl border bg-[var(--border)] sm:grid-cols-2 lg:grid-cols-3">
        {SMALL_FEATURES.map((f, i) => (
          <Reveal key={f.title} delay={(i % 3) * 70} className="bg-white p-6 transition-colors hover:bg-[#f9fafb]">
            <f.icon className="text-primary size-5" aria-hidden />
            <h3 className="text-brand-navy mt-4 font-semibold">{f.title}</h3>
            <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{f.body}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** Backwards-compatible name used by the Features page. */
export const FeatureBento = Features;

/* ------------------------------------------------------------------------- */
/* Numbers                                                                    */
/* ------------------------------------------------------------------------- */

export function NumbersBand() {
  const items = [
    ["4", "social platforms supported"],
    ["7", "engagement activities to reward"],
    ["0", "social media passwords needed"],
    ["100%", "of points traceable to a submission"],
  ];
  return (
    <section className="bg-brand-navy text-white">
      <div className={cn(container, "grid grid-cols-2 gap-x-6 gap-y-10 py-16 lg:grid-cols-4")}>
        {items.map(([k, v], i) => (
          <Reveal key={v} delay={i * 70} className="border-l border-white/15 pl-5">
            <p className="font-display text-4xl font-bold">{k}</p>
            <p className="mt-2 text-sm text-white/65">{v}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* Audiences                                                                  */
/* ------------------------------------------------------------------------- */

export function Audiences() {
  const cards = [
    { title: "Marketing teams", body: "Reliable early engagement on every post, and a clear record of which campaigns your team supported." },
    { title: "HR and internal comms", body: "Friendly competition between departments, and recognition that people actually value." },
    { title: "Employees", body: "Know what to engage with, upload proof in seconds, and see your efforts counted and rewarded." },
  ];
  return (
    <section className={cn(container, "py-20 sm:py-28")}>
      <SectionHeading eyebrow="Who it's for" title="Built for the people who run campaigns, and the people who take part" />
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {cards.map((c, i) => (
          <Reveal key={c.title} delay={i * 80} className="border-t-2 border-t-[var(--primary)] pt-6">
            <h3 className="text-brand-navy text-lg font-semibold">{c.title}</h3>
            <p className="text-muted-foreground mt-2 leading-relaxed">{c.body}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* FAQ                                                                        */
/* ------------------------------------------------------------------------- */

export function FaqList({ limit, grouped }: { limit?: number; grouped?: boolean }) {
  const list = limit ? FAQS.slice(0, limit) : FAQS;
  const groups = grouped ? [...new Set(list.map((f) => f.group))] : [null];
  return (
    <div className="grid gap-12">
      {groups.map((g) => (
        <div key={g ?? "all"}>
          {g ? <h2 className="text-brand-navy mb-2 text-lg font-semibold">{g}</h2> : null}
          <div className="divide-y border-y">
            {list.filter((f) => !g || f.group === g).map((f) => (
              <details key={f.q} className="group py-5">
                <summary className="text-brand-navy flex cursor-pointer list-none items-start justify-between gap-6 font-medium [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <Plus className="text-primary mt-0.5 size-5 shrink-0 group-open:hidden" aria-hidden />
                  <Minus className="text-primary mt-0.5 hidden size-5 shrink-0 group-open:block" aria-hidden />
                </summary>
                <p className="text-muted-foreground mt-3 pr-10 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function FaqSection() {
  return (
    <section className="border-t bg-[#f9fafb]">
      <div className={cn(container, "grid gap-10 py-20 sm:py-28 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16")}>
        <div>
          <SectionHeading eyebrow="FAQ" title="Common questions" body="What people usually ask before running their first campaign." />
          <Reveal delay={80}>
            <Link href="/faq" className="text-primary mt-6 inline-flex items-center gap-1 font-semibold hover:underline">
              All questions <ArrowRight className="size-4" />
            </Link>
          </Reveal>
        </div>
        <Reveal delay={100}>
          <FaqList limit={6} />
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* Call to action                                                             */
/* ------------------------------------------------------------------------- */

export function FinalCta() {
  return (
    <section className="bg-brand-navy text-white">
      <div className={cn(container, "flex flex-col gap-8 py-16 sm:py-20 lg:flex-row lg:items-center lg:justify-between")}>
        <Reveal className="max-w-2xl">
          <h2 className="text-3xl font-bold sm:text-4xl">Launch your first campaign this week.</h2>
          <p className="mt-3 text-lg text-white/70">Register your organisation, invite your team with one link, and start counting engagement properly.</p>
        </Reveal>
        <Reveal delay={100} className="flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" variant="highlight" className="h-12 px-6 text-base">
            <Link href="/register">
              Get started <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 border-white/25 bg-transparent px-6 text-base text-white hover:bg-white/10 hover:text-white">
            <Link href="/login">Sign in</Link>
          </Button>
        </Reveal>
      </div>
    </section>
  );
}

