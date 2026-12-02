import type { Metadata } from "next";
import { Gift, Heart, Smartphone, Trophy } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { FinalCta, Accent, PageHero, SectionHeading } from "@/components/marketing/sections";

export const metadata: Metadata = { title: "For employees", description: "Engage with your company's posts, earn points and win rewards." };

const PERKS = [
  { icon: Smartphone, title: "Takes seconds", body: "Like or comment on your own phone, then upload one screenshot. That's it." },
  { icon: Trophy, title: "Climb the leaderboard", body: "See where you rank this week, this month and across your department." },
  { icon: Gift, title: "Win real rewards", body: "Top performers in each campaign win the prizes your company sets: cash, vouchers, merch or recognition." },
  { icon: Heart, title: "Be the face of the brand", body: "Help your company's posts reach more people, and get recognised for it." },
];

export default function ForEmployeesPage() {
  return (
    <>
      <PageHero eyebrow="For employees" title={<>Get <Accent>recognised</Accent> for supporting your brand</>} body="Your company invited you to EngageCore. Here's what it's about and how you earn points." />
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <SectionHeading center eyebrow="Why join" title="Small taps, big recognition" />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PERKS.map((p, i) => (
            <Reveal key={p.title} delay={i * 80} className="border-t-2 border-t-[var(--primary)] pt-6">
              <p.icon className="text-primary size-5" aria-hidden />
              <h3 className="text-brand-navy mt-4 text-lg font-semibold">{p.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm">{p.body}</p>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-16 rounded-2xl border bg-[#f9fafb] p-8">
          <h3 className="text-brand-navy text-xl font-bold">Tips for a fast approval</h3>
          <ul className="text-muted-foreground mt-4 grid list-disc gap-2 pl-5 sm:grid-cols-2">
            <li>Make sure your username is visible in the screenshot</li>
            <li>Show the like, comment or share clearly</li>
            <li>Use the account you registered on your profile</li>
            <li>Upload a fresh screenshot for each challenge</li>
          </ul>
        </Reveal>
      </section>
      <FinalCta />
    </>
  );
}
