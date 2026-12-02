import type { Metadata } from "next";

import { FaqList, FinalCta, PageHero } from "@/components/marketing/sections";

export const metadata: Metadata = { title: "FAQ", description: "Answers about campaigns, AI verification, points, rewards and privacy." };

export default function FaqPage() {
  return (
    <>
      <PageHero eyebrow="FAQ" title="Frequently asked questions" body="Campaigns, invites, AI verification, points, rewards and privacy." />
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
        <FaqList grouped />
      </section>
      <FinalCta />
    </>
  );
}
