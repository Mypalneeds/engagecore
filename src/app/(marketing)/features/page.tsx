import type { Metadata } from "next";

import { Features, FinalCta, Accent, NumbersBand, PageHero } from "@/components/marketing/sections";

export const metadata: Metadata = { title: "Features", description: "AI screenshot verification, live leaderboards, rewards, invites, analytics and more." };

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        eyebrow="Features"
        title={<>Everything you need to run <Accent>employee social campaigns</Accent></>}
        body="Campaigns, AI verification, human review, points, leaderboards, rewards and analytics, all in one place."
      />
      <Features />
      <NumbersBand />
      <FinalCta />
    </>
  );
}
