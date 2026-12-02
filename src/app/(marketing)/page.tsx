import { Audiences, BeforeAfter, FaqSection, Features, FinalCta, Hero, HowItWorks, NumbersBand } from "@/components/marketing/sections";

export default function HomePage() {
  return (
    <>
      <Hero />
      <BeforeAfter />
      <HowItWorks />
      <Features />
      <NumbersBand />
      <Audiences />
      <FaqSection />
      <FinalCta />
    </>
  );
}
