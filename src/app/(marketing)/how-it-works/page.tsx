import type { Metadata } from "next";
import Image from "next/image";
import { Check } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { Eyebrow, FinalCta, Accent, HowItWorks, PageHero } from "@/components/marketing/sections";

export const metadata: Metadata = { title: "How it works", description: "From post to podium in five steps." };

const DETAIL = [
  {
    eyebrow: "For admins",
    title: "Set up a campaign in minutes",
    image: "/images/website_campaigns.webp",
    points: [
      "Name it, choose dates and add your rules",
      "Upload featured images or videos so people know what to look for",
      "Paste the Instagram, Facebook, TikTok or LinkedIn post links",
      "Add a challenge per activity with its points, plus rewards for the top spots",
    ],
  },
  {
    eyebrow: "For employees",
    title: "Engage, snap, upload",
    image: "/images/website_hero.webp",
    points: [
      "Open the invite link and preview the campaign before joining",
      "Register your social usernames once",
      "Do the activity on your own phone, then upload a screenshot",
      "Track your status and points as submissions are approved",
    ],
  },
  {
    eyebrow: "For reviewers",
    title: "Verify fast, stay fair",
    image: "/images/website_rewards.webp",
    points: [
      "AI checks platform, username and activity with a confidence score",
      "Duplicates and mismatches are flagged automatically",
      "Approve, reject or request a resubmission with a note",
      "Every point is written to a ledger you can export",
    ],
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHero eyebrow="How it works" title={<>From post to <Accent>podium</Accent></>} body="Here's what happens from the moment you publish a campaign to the moment you announce the winners." />
      <HowItWorks withHeading={false} />
      <section className="mx-auto grid max-w-6xl gap-20 px-4 py-20 sm:px-6 sm:py-28">
        {DETAIL.map((d, i) => (
          <div key={d.title} className="grid items-center gap-10 lg:grid-cols-2">
            <Reveal className={i % 2 ? "lg:order-2" : ""}>
              <div className="relative aspect-[3/2] overflow-hidden rounded-2xl border shadow-[0_24px_60px_-24px_rgba(16,24,40,0.25)]">
                <Image src={d.image} alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
              </div>
            </Reveal>
            <Reveal delay={120}>
              <Eyebrow>{d.eyebrow}</Eyebrow>
              <h2 className="text-brand-navy mt-3 text-3xl font-bold">{d.title}</h2>
              <ul className="mt-6 grid gap-3">
                {d.points.map((p) => (
                  <li key={p} className="flex gap-3">
                    <Check className="text-primary mt-1 size-4 shrink-0" aria-hidden />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        ))}
      </section>
      <FinalCta />
    </>
  );
}
