import { Audiences, BeforeAfter, FaqSection, FeatureBento, FinalCta, Hero, HowItWorks, NumbersBand } from "@/components/marketing/sections";

export default function HomePage() {
  return (
    <>
      <Hero />
      <BeforeAfter />
      <HowItWorks />
      <FeatureBento />
      <NumbersBand />
      <Audiences />
      <FaqSection />
      <FinalCta />
    </>
  );
}
