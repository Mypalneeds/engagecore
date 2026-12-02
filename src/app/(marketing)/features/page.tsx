import type { Metadata } from "next";

import { FeatureBento, FinalCta, GradientText, NumbersBand, PageHero } from "@/components/marketing/sections";

export const metadata: Metadata = { title: "Features", description: "AI screenshot verification, live leaderboards, rewards, invites, analytics and more." };

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        eyebrow="Features"
        title={<>Built to make every post <GradientText>buzz</GradientText></>}
        body="Campaigns, AI verification, human review, points, leaderboards, rewards and analytics, all in one place."
      />
      <FeatureBento />
      <NumbersBand />
      <FinalCta />
    </>
  );
}
