import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Bell,
  Building2,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Gift,
  Heart,
  Link2,
  Lock,
  Megaphone,
  MessageCircle,
  Repeat2,
  ScanSearch,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  ThumbsUp,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { FAQS } from "./faq-data";
import { Reveal } from "./reveal";

/* ------------------------------------------------------------------------- */
/* Small building blocks                                                      */
/* ------------------------------------------------------------------------- */

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("text-brand-orange inline-flex items-center gap-2 text-xs font-bold tracking-[0.2em] uppercase", className)}>
      <span className="bg-brand-orange inline-block h-1.5 w-1.5 rounded-full" /> {children}
    </p>
  );
}

export function GradientText({ children }: { children: React.ReactNode }) {
  return (
    <span className="animate-ec-gradient bg-gradient-to-r from-[#60a5fa] via-[#f97316] to-[#f472b6] bg-clip-text text-transparent">{children}</span>
  );
}

export function SectionHeading({ eyebrow, title, body, center }: { eyebrow: string; title: React.ReactNode; body?: string; center?: boolean }) {
  return (
    <Reveal className={cn("max-w-2xl", center && "mx-auto text-center")}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">{title}</h2>
      {body ? <p className="text-muted-foreground mt-4 text-lg">{body}</p> : null}
    </Reveal>
  );
}

export function PageHero({ eyebrow, title, body }: { eyebrow: string; title: React.ReactNode; body: string }) {
  return (
    <section className="bg-brand-navy relative overflow-hidden text-white">
      <Blobs />
      <div className="relative mx-auto max-w-6xl px-4 py-20 text-center sm:px-6 sm:py-24">
        <Eyebrow className="justify-center">{eyebrow}</Eyebrow>
        <h1 className="mx-auto mt-4 max-w-3xl text-4xl leading-tight font-extrabold sm:text-5xl">{title}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-white/75">{body}</p>
      </div>
    </section>
  );
}

function Blobs() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="animate-ec-blob absolute -top-24 -left-20 size-80 rounded-full bg-[#2563eb] opacity-40 blur-3xl" />
      <div className="animate-ec-blob absolute top-1/3 -right-24 size-96 rounded-full bg-[#f97316] opacity-25 blur-3xl [animation-delay:-5s]" />
      <div className="animate-ec-blob absolute -bottom-32 left-1/3 size-80 rounded-full bg-[#db2777] opacity-20 blur-3xl [animation-delay:-9s]" />
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:22px_22px]" />
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/* Hero                                                                       */
/* ------------------------------------------------------------------------- */

const REACTIONS = [
  { icon: Heart, cls: "bg-pink-500", left: "12%", delay: "0s" },
  { icon: ThumbsUp, cls: "bg-blue-500", left: "30%", delay: "1.2s" },
  { icon: MessageCircle, cls: "bg-emerald-500", left: "55%", delay: "2.1s" },
  { icon: Repeat2, cls: "bg-orange-500", left: "75%", delay: "0.6s" },
  { icon: Heart, cls: "bg-rose-500", left: "88%", delay: "3s" },
  { icon: Send, cls: "bg-violet-500", left: "42%", delay: "3.6s" },
];

export function Hero() {
  return (
    <section className="bg-brand-navy relative overflow-hidden text-white">
      <Blobs />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:pt-24 lg:pb-28">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold backdrop-blur">
            <span className="relative flex size-2">
              <span className="animate-ec-ping absolute inline-flex size-full rounded-full bg-emerald-400" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
            </span>
            Employee advocacy, gamified
          </p>
          <h1 className="mt-6 text-4xl leading-[1.05] font-extrabold sm:text-6xl">
            Turn your team into your brand&apos;s <GradientText>loudest fans</GradientText>.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-white/75">
            Launch social media campaigns, let employees like, comment and share, verify every screenshot with AI, and
            reward the people who make your posts buzz.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" variant="highlight" className="h-12 rounded-full px-7 text-base shadow-lg shadow-orange-500/30">
              <Link href="/register">
                Start free <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-white/25 bg-white/5 px-7 text-base text-white hover:bg-white/10 hover:text-white">
              <Link href="/how-it-works">See how it works</Link>
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/70">
            {["No social logins needed", "AI + human review", "Works on any phone"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="size-4 text-emerald-400" aria-hidden /> {t}
              </li>
            ))}
          </ul>
        </div>
        <PhoneMock />
      </div>
      <PlatformMarquee />
    </section>
  );
}

function PhoneMock() {
  return (
    <div className="relative mx-auto w-full max-w-[340px]" aria-hidden>
      {/* floating reactions */}
      <div className="pointer-events-none absolute inset-x-0 bottom-24 h-0">
        {REACTIONS.map((r, i) => (
          <span
            key={i}
            className={cn("animate-ec-rise absolute flex size-9 items-center justify-center rounded-full text-white shadow-lg", r.cls)}
            style={{ left: r.left, animationDelay: r.delay }}
          >
            <r.icon className="size-4 fill-current" />
          </span>
        ))}
      </div>

      {/* phone */}
      <div className="animate-ec-float relative rounded-[2.5rem] border border-white/15 bg-white/10 p-3 shadow-2xl backdrop-blur [--ec-rot:-2deg]">
        <div className="overflow-hidden rounded-[2rem] bg-white text-[#101828]">
          <div className="flex items-center gap-2 px-4 py-3">
            <div className="size-8 rounded-full bg-gradient-to-br from-[#f97316] to-[#db2777] p-[2px]">
              <div className="flex size-full items-center justify-center rounded-full bg-white">
                <Image src="/brand/logo_symbol.svg" alt="" width={20} height={20} />
              </div>
            </div>
            <div className="text-xs leading-tight">
              <p className="font-bold">yourbrand</p>
              <p className="text-[#667085]">Sponsored · Lagos</p>
            </div>
          </div>
          <div className="relative aspect-square overflow-hidden">
            <Image src="/images/website_campaigns.webp" alt="" fill sizes="340px" className="object-cover" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 text-sm font-bold text-white">
              New collection drops Friday ✨
            </div>
          </div>
          <div className="flex items-center gap-4 px-4 pt-3">
            <Heart className="size-5 fill-rose-500 text-rose-500" />
            <MessageCircle className="size-5" />
            <Send className="size-5" />
          </div>
          <p className="px-4 pt-2 text-xs font-bold">2,481 likes</p>
          <p className="px-4 pt-1 pb-4 text-xs text-[#667085]">
            <span className="font-bold text-[#101828]">ada.okafor</span> Can&apos;t wait for this one! 🔥
          </p>
        </div>
      </div>

      {/* toasts */}
      <div className="animate-ec-toast absolute left-0 top-10 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[#101828] shadow-xl sm:-left-14">
        <span className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <BadgeCheck className="size-4" />
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-bold">AI matched · 96%</span>
          <span className="text-[#667085]">Comment on Instagram</span>
        </span>
      </div>
      <div className="animate-ec-toast absolute right-0 top-1/2 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[#101828] shadow-xl [animation-delay:3s] sm:-right-12">
        <span className="flex size-8 items-center justify-center rounded-full bg-orange-100 text-orange-600">
          <Sparkles className="size-4" />
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-bold">+20 points</span>
          <span className="text-[#667085]">Share approved</span>
        </span>
      </div>
      <div className="animate-ec-toast absolute -bottom-4 left-4 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[#101828] shadow-xl [animation-delay:6s]">
        <span className="flex size-8 items-center justify-center rounded-full bg-blue-100 text-blue-600">
          <Trophy className="size-4" />
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-bold">You moved up to #2</span>
          <span className="text-[#667085]">Sales department</span>
        </span>
      </div>
    </div>
  );
}

const TICKER = ["Instagram", "❤️ Likes", "Facebook", "💬 Comments", "TikTok", "🔁 Shares", "LinkedIn", "➕ Follows", "🔖 Saves", "🏆 Leaderboards", "🎁 Rewards"];

export function PlatformMarquee() {
  const items = [...TICKER, ...TICKER];
  return (
    <div className="relative border-y border-white/10 bg-white/[0.03] py-4" aria-label="Supported platforms and activities">
      <div className="flex w-max animate-ec-marquee gap-10 pr-10 whitespace-nowrap">
        {items.map((t, i) => (
          <span key={i} className="font-display text-lg font-bold text-white/60">
            {t}
          </span>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#101828] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#101828] to-transparent" />
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/* Problem → solution                                                         */
/* ------------------------------------------------------------------------- */

export function BeforeAfter() {
  const before = ["“Please like our post” in 12 WhatsApp groups", "Screenshots lost in chat threads", "Points tallied in a spreadsheet", "No idea who actually took part"];
  const after = ["One campaign link everyone can open", "Every screenshot checked by AI", "Points and leaderboards update automatically", "Clear analytics per person and department"];
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading center eyebrow="Why EngageCore" title={<>From chaotic group chats to <GradientText>measurable buzz</GradientText></>} />
      <div className="mt-12 grid gap-6 md:grid-cols-2">
        <Reveal className="rounded-3xl border bg-white p-8">
          <p className="text-muted-foreground text-sm font-bold tracking-wider uppercase">Before</p>
          <ul className="mt-5 grid gap-4">
            {before.map((t) => (
              <li key={t} className="text-muted-foreground flex gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-sm text-red-500">✕</span>
                {t}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={120} className="from-primary relative overflow-hidden rounded-3xl bg-gradient-to-br to-[#1e3a8a] p-8 text-white shadow-xl shadow-blue-600/20">
          <p className="text-sm font-bold tracking-wider text-white/70 uppercase">With EngageCore</p>
          <ul className="mt-5 grid gap-4">
            {after.map((t) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <Check className="size-4" />
                </span>
                {t}
              </li>
            ))}
          </ul>
          <Sparkles className="absolute -right-4 -bottom-4 size-32 text-white/10" aria-hidden />
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* How it works                                                               */
/* ------------------------------------------------------------------------- */

export const STEPS = [
  { icon: Megaphone, title: "Launch a campaign", body: "Add your post links, featured images or videos, the activities that count and the points for each.", color: "bg-blue-500" },
  { icon: UserPlus, title: "Invite your team", body: "Share one public link in your staff group, or private links for admins. People see the campaign before they join.", color: "bg-violet-500" },
  { icon: Smartphone, title: "Engage and upload", body: "Employees like, comment or share on their own phones, then upload a screenshot in a couple of taps.", color: "bg-pink-500" },
  { icon: ScanSearch, title: "AI checks the proof", body: "Platform, username and activity are verified in seconds. Unclear cases go to a human reviewer.", color: "bg-orange-500" },
  { icon: Trophy, title: "Rank and reward", body: "Approved activity earns points, leaderboards update live, and winners are announced automatically.", color: "bg-emerald-500" },
];

export function HowItWorks({ withHeading = true }: { withHeading?: boolean }) {
  return (
    <section className="bg-muted/60">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        {withHeading ? <SectionHeading eyebrow="How it works" title="Five steps from post to podium" body="Set up a campaign in minutes. Everything after that runs itself." /> : null}
        <ol className="relative mt-12 grid gap-5 md:grid-cols-5">
          <div className="absolute top-7 right-[10%] left-[10%] hidden h-0.5 bg-gradient-to-r from-blue-500 via-orange-500 to-emerald-500 md:block" aria-hidden />
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 90} className="relative">
              <div className={cn("relative z-10 flex size-14 items-center justify-center rounded-2xl text-white shadow-lg", s.color)}>
                <s.icon className="size-6" aria-hidden />
              </div>
              <p className="text-muted-foreground mt-5 text-xs font-bold tracking-wider">STEP {i + 1}</p>
              <h3 className="mt-1 text-lg font-bold">{s.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* Feature bento                                                              */
/* ------------------------------------------------------------------------- */

const DEMO_BOARD = [
  { name: "Ada O.", dept: "Sales", pts: 340, w: "100%" },
  { name: "Tunde B.", dept: "Marketing", pts: 295, w: "86%" },
  { name: "Chiamaka E.", dept: "Support", pts: 260, w: "76%" },
  { name: "Musa K.", dept: "Operations", pts: 210, w: "62%" },
];

export function FeatureBento() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading eyebrow="Features" title={<>Everything you need to make posts <GradientText>go further</GradientText></>} />
      <div className="mt-12 grid gap-5 md:grid-cols-6">
        {/* AI verification */}
        <Reveal className="bg-brand-navy relative overflow-hidden rounded-3xl p-7 text-white md:col-span-4">
          <div className="grid gap-6 sm:grid-cols-2 sm:items-center">
            <div>
              <span className="flex size-11 items-center justify-center rounded-xl bg-white/10"><ScanSearch className="size-5" /></span>
              <h3 className="mt-5 text-2xl font-bold">AI screenshot verification</h3>
              <p className="mt-2 text-white/70">
                Every upload is read by a vision model that checks the platform, the username and the action, and gives a
                confidence score. Duplicates are caught automatically.
              </p>
            </div>
            <div className="relative mx-auto w-full max-w-[260px] overflow-hidden rounded-2xl bg-white p-3 text-[#101828]" aria-hidden>
              <div className="rounded-xl bg-[#f2f4f7] p-3">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-full bg-gradient-to-br from-pink-500 to-orange-400" />
                  <div className="h-2 w-20 rounded bg-[#d0d5dd]" />
                </div>
                <div className="mt-3 h-20 rounded-lg bg-gradient-to-br from-blue-200 to-violet-200" />
                <div className="mt-3 flex gap-2">
                  <Heart className="size-4 fill-rose-500 text-rose-500" />
                  <div className="h-2 w-24 self-center rounded bg-[#d0d5dd]" />
                </div>
              </div>
              <div className="animate-ec-scan absolute inset-x-3 h-[3px] rounded bg-emerald-400 shadow-[0_0_14px_3px_rgba(52,211,153,0.7)]" />
              <ul className="mt-3 grid gap-1 text-xs">
                {["Platform: Instagram", "Username matches", "Like completed"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5"><BadgeCheck className="size-3.5 text-emerald-500" /> {t}</li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>

        {/* Human review */}
        <Reveal delay={100} className="rounded-3xl border bg-white p-7 md:col-span-2">
          <span className="bg-secondary text-primary flex size-11 items-center justify-center rounded-xl"><ShieldCheck className="size-5" /></span>
          <h3 className="mt-5 text-xl font-bold">Humans have the final say</h3>
          <p className="text-muted-foreground mt-2 text-sm">
            Reviewers see the screenshot, the AI&apos;s reasoning and any warnings, then approve, reject or ask for a resubmission.
            Auto-approval is optional.
          </p>
        </Reveal>

        {/* Leaderboard */}
        <Reveal className="rounded-3xl border bg-white p-7 md:col-span-3">
          <div className="flex items-center justify-between">
            <span className="flex size-11 items-center justify-center rounded-xl bg-orange-50 text-orange-500"><Trophy className="size-5" /></span>
            <span className="text-muted-foreground rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase">Demo</span>
          </div>
          <h3 className="mt-5 text-xl font-bold">Live leaderboards</h3>
          <p className="text-muted-foreground mt-2 text-sm">Weekly, monthly, per campaign and per department.</p>
          <ol className="mt-5 grid gap-3" aria-hidden>
            {DEMO_BOARD.map((r, i) => (
              <li key={r.name} className="grid grid-cols-[1.5rem_1fr_3rem] items-center gap-3 text-sm">
                <span className={cn("font-display font-bold", i === 0 ? "text-orange-500" : "text-muted-foreground")}>{i + 1}</span>
                <span className="min-w-0">
                  <span className="flex justify-between gap-2"><span className="truncate font-medium">{r.name}</span><span className="text-muted-foreground truncate text-xs">{r.dept}</span></span>
                  <span className="bg-muted mt-1 block h-2 overflow-hidden rounded-full">
                    <span className="animate-ec-grow block h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500" style={{ width: r.w, animationDelay: `${i * 150}ms` }} />
                  </span>
                </span>
                <span className="text-right font-bold tabular-nums">{r.pts}</span>
              </li>
            ))}
          </ol>
        </Reveal>

        {/* Rewards */}
        <Reveal delay={100} className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-500 to-pink-500 p-7 text-white md:col-span-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-white/20"><Gift className="size-5" /></span>
          <h3 className="mt-5 text-xl font-bold">Rewards that motivate</h3>
          <p className="mt-2 text-sm text-white/85">
            Cash, vouchers, merchandise or recognition for the top performers in each campaign. Winners are calculated for you and
            payments are tracked.
          </p>
          <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold">
            {["🥇 ₦50,000", "🥈 Gift voucher", "🥉 Team lunch", "⭐ Spotlight"].map((t) => (
              <span key={t} className="rounded-full bg-white/20 px-3 py-1 backdrop-blur">{t}</span>
            ))}
          </div>
          <Image src="/images/website_rewards.webp" alt="" width={260} height={180} className="pointer-events-none absolute -right-10 -bottom-10 rotate-6 rounded-2xl opacity-30" />
        </Reveal>

        {[
          { icon: Link2, title: "Public & private invites", body: "One link for the whole team, or personal links locked to an email for admins." },
          { icon: Users, title: "Departments & roles", body: "Owners, admins, marketing managers, reviewers and employees, each with the right access." },
          { icon: BarChart3, title: "Analytics", body: "Participation rate, approvals, points by platform and activity, and department comparisons." },
          { icon: FileSpreadsheet, title: "CSV import & export", body: "Bring your staff list in from a spreadsheet and export submissions, points and leaderboards." },
          { icon: Bell, title: "Notifications", body: "Employees hear about new campaigns, approvals and wins. Admins hear about new members." },
          { icon: Lock, title: "Private by design", body: "Screenshots stay inside your organisation. No social media passwords, ever." },
        ].map((f, i) => (
          <Reveal key={f.title} delay={(i % 3) * 80} className="group rounded-3xl border bg-white p-6 transition-all hover:-translate-y-1 hover:shadow-xl md:col-span-2">
            <span className="bg-secondary text-primary group-hover:bg-primary flex size-10 items-center justify-center rounded-xl transition-colors group-hover:text-white">
              <f.icon className="size-5" />
            </span>
            <h3 className="mt-4 font-bold">{f.title}</h3>
            <p className="text-muted-foreground mt-1.5 text-sm">{f.body}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* Numbers band                                                               */
/* ------------------------------------------------------------------------- */

export function NumbersBand() {
  const items = [
    { k: "4", v: "social platforms" },
    { k: "7", v: "engagement activities" },
    { k: "Seconds", v: "to verify a screenshot" },
    { k: "100%", v: "of points traceable" },
  ];
  return (
    <section className="bg-brand-navy relative overflow-hidden text-white">
      <Blobs />
      <div className="relative mx-auto grid max-w-6xl grid-cols-2 gap-8 px-4 py-14 sm:px-6 lg:grid-cols-4">
        {items.map((it, i) => (
          <Reveal key={it.v} delay={i * 80} className="text-center">
            <p className="font-display text-4xl font-extrabold sm:text-5xl"><GradientText>{it.k}</GradientText></p>
            <p className="mt-2 text-sm text-white/70">{it.v}</p>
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
    { icon: Megaphone, title: "Marketing teams", body: "Get guaranteed early engagement on every post, and know exactly which campaigns your team showed up for.", tone: "from-blue-500 to-indigo-500" },
    { icon: Building2, title: "HR & internal comms", body: "Build culture with friendly competition, department challenges and recognition people actually care about.", tone: "from-violet-500 to-fuchsia-500" },
    { icon: Smartphone, title: "Employees", body: "See what to engage with, upload proof in seconds, climb the leaderboard and win rewards.", tone: "from-orange-500 to-pink-500" },
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading center eyebrow="Built for" title="One platform, three happy audiences" />
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {cards.map((c, i) => (
          <Reveal key={c.title} delay={i * 100} className="group relative overflow-hidden rounded-3xl border bg-white p-7 transition-all hover:-translate-y-1 hover:shadow-xl">
            <div className={cn("absolute -top-16 -right-16 size-40 rounded-full bg-gradient-to-br opacity-15 blur-2xl transition-opacity group-hover:opacity-30", c.tone)} />
            <span className={cn("flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg", c.tone)}>
              <c.icon className="size-5" />
            </span>
            <h3 className="mt-5 text-xl font-bold">{c.title}</h3>
            <p className="text-muted-foreground mt-2">{c.body}</p>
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
    <div className="grid gap-10">
      {groups.map((g) => (
        <div key={g ?? "all"}>
          {g ? <h2 className="mb-4 text-xl font-bold">{g}</h2> : null}
          <div className="grid gap-3">
            {list.filter((f) => !g || f.group === g).map((f) => (
              <details key={f.q} className="group rounded-2xl border bg-white px-5 py-4 transition-shadow open:shadow-lg">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="bg-secondary text-primary flex size-8 shrink-0 items-center justify-center rounded-full transition-transform group-open:rotate-180">
                    <ChevronDown className="size-4" />
                  </span>
                </summary>
                <p className="text-muted-foreground mt-3 leading-relaxed">{f.a}</p>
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
    <section className="bg-muted/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionHeading eyebrow="FAQ" title="Questions, answered" body="Everything people usually ask before their first campaign." />
          <Reveal delay={100}>
            <Button asChild variant="outline" className="mt-6 rounded-full">
              <Link href="/faq">See all questions <ArrowRight /></Link>
            </Button>
          </Reveal>
        </div>
        <FaqList limit={6} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/* Final call to action                                                       */
/* ------------------------------------------------------------------------- */

export function FinalCta() {
  return (
    <section className="px-4 py-20 sm:px-6">
      <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#2563eb] via-[#7c3aed] to-[#f97316] px-6 py-16 text-center text-white shadow-2xl sm:px-12">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.18)_1px,transparent_1px)] [background-size:18px_18px]" aria-hidden />
        {[Heart, ThumbsUp, MessageCircle, Repeat2].map((I, i) => (
          <I
            key={i}
            aria-hidden
            className="animate-ec-float absolute hidden size-10 text-white/25 sm:block"
            style={{ left: `${[6, 88, 12, 82][i]}%`, top: `${[18, 22, 70, 68][i]}%`, animationDelay: `${i * -1.5}s` }}
          />
        ))}
        <h2 className="relative mx-auto max-w-2xl text-3xl font-extrabold sm:text-5xl">Ready to make your next post buzz?</h2>
        <p className="relative mx-auto mt-4 max-w-xl text-lg text-white/85">
          Create your workspace, invite your team with one link and launch your first campaign today.
        </p>
        <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 rounded-full bg-white px-7 text-base text-[#101828] hover:bg-white/90">
            <Link href="/register">Register your organisation <ArrowRight /></Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-white/40 bg-transparent px-7 text-base text-white hover:bg-white/10 hover:text-white">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
      </Reveal>
    </section>
  );
}
