import type { Metadata } from "next";
import { Gift, Heart, Smartphone, Trophy } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { FinalCta, GradientText, PageHero, SectionHeading } from "@/components/marketing/sections";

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
      <PageHero eyebrow="For employees" title={<>Get <GradientText>recognised</GradientText> for showing up</>} body="Your company invited you to EngageCore. Here's what it's about and how you earn points." />
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <SectionHeading center eyebrow="Why join" title="Small taps, big recognition" />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PERKS.map((p, i) => (
            <Reveal key={p.title} delay={i * 90} className="rounded-3xl border bg-white p-6 transition-all hover:-translate-y-1 hover:shadow-xl">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-pink-500 text-white shadow-lg">
                <p.icon className="size-5" />
              </span>
              <h3 className="mt-5 text-lg font-bold">{p.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm">{p.body}</p>
            </Reveal>
          ))}
        </div>
        <Reveal className="bg-muted mt-12 rounded-3xl p-8">
          <h3 className="text-xl font-bold">Tips for a fast approval</h3>
          <ul className="text-muted-foreground mt-4 grid gap-2 sm:grid-cols-2">
            <li>• Make sure your username is visible in the screenshot</li>
            <li>• Show the like, comment or share clearly</li>
            <li>• Use the account you registered on your profile</li>
            <li>• Upload a fresh screenshot for each challenge</li>
          </ul>
        </Reveal>
      </section>
      <FinalCta />
    </>
  );
}
