import type { CampaignType, ChallengePlanItem, SocialPlatform } from "@/types/database";

export type CampaignTemplate = {
  key: string;
  name: string;
  summary: string;
  type: CampaignType;
  days: number;
  title: string;
  description: string;
  rules: string;
  plan: ChallengePlanItem[];
  captions: { platform: SocialPlatform | null; body: string; hashtags: string }[];
  rewards: { position: number; name: string }[];
};

/** Starting points for common campaigns. Everything stays editable after the draft is created. */
export const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    key: "product-launch",
    name: "Product launch",
    summary: "Get the whole team amplifying a new product in its first two weeks.",
    type: "product_launch",
    days: 14,
    title: "Launch week: help us spread the word",
    description: "We're launching something new. Share our launch posts with your network and help us reach people we couldn't reach alone.",
    rules: "Use your own words where you can. One submission per challenge. Screenshots must show your account name.",
    plan: [
      { activity: "like", points: 5 },
      { activity: "comment", points: 15 },
      { activity: "share", points: 25 },
    ],
    captions: [
      { platform: "linkedin", body: "Proud to share what my team has been building. Take a look and tell me what you think!", hashtags: "#ProductLaunch #ProudToWorkHere" },
      { platform: "instagram", body: "It's here! So proud of the team behind this launch.", hashtags: "#NewLaunch #TeamWork" },
    ],
    rewards: [
      { position: 1, name: "Launch champion" },
      { position: 2, name: "Runner-up" },
    ],
  },
  {
    key: "hiring",
    name: "Hiring push",
    summary: "Turn your team into recruiters by sharing open roles.",
    type: "special",
    days: 30,
    title: "We're hiring: share our open roles",
    description: "Great people know great people. Share our job posts so the right candidates see them.",
    rules: "Share the original job post, don't copy it. Comments should add something about why you like working here.",
    plan: [
      { activity: "share", points: 25 },
      { activity: "comment", points: 15 },
    ],
    captions: [
      { platform: "linkedin", body: "We're hiring! I love working here because of the people. If this role sounds like you, apply or message me.", hashtags: "#Hiring #JoinOurTeam" },
    ],
    rewards: [{ position: 1, name: "Top recruiter" }],
  },
  {
    key: "event",
    name: "Event promotion",
    summary: "Fill the room for a webinar, conference or launch event.",
    type: "special",
    days: 10,
    title: "Event countdown: invite your network",
    description: "Our event is coming up. Help us fill the room by sharing the event posts and inviting people you know.",
    rules: "Share before the event date. Tag people who would enjoy it.",
    plan: [
      { activity: "like", points: 5 },
      { activity: "share", points: 20 },
      { activity: "comment", points: 10 },
    ],
    captions: [
      { platform: null, body: "Join us! We're hosting an event you won't want to miss. Save the date and bring a friend.", hashtags: "#Event #SaveTheDate" },
    ],
    rewards: [{ position: 1, name: "Event ambassador" }],
  },
  {
    key: "csr",
    name: "Community and CSR",
    summary: "Celebrate volunteering and community work your company does.",
    type: "special",
    days: 21,
    title: "Giving back: share our community story",
    description: "We're proud of the work we do in our community. Help us tell that story.",
    rules: "Keep it positive and personal. Photos from the day are welcome in comments.",
    plan: [
      { activity: "like", points: 5 },
      { activity: "comment", points: 15 },
      { activity: "share", points: 20 },
    ],
    captions: [
      { platform: null, body: "Proud of my colleagues for giving back to our community this month.", hashtags: "#GivingBack #Community" },
    ],
    rewards: [{ position: 1, name: "Community champion" }],
  },
  {
    key: "monthly",
    name: "Monthly brand challenge",
    summary: "A steady monthly rhythm of engagement on everything you post.",
    type: "monthly",
    days: 30,
    title: "This month's brand challenge",
    description: "Engage with our posts this month and climb the leaderboard. Top performers win.",
    rules: "Comments must be at least 5 words. One submission per challenge.",
    plan: [
      { activity: "like", points: 5 },
      { activity: "comment", points: 15 },
      { activity: "share", points: 20 },
    ],
    captions: [],
    rewards: [
      { position: 1, name: "First prize" },
      { position: 2, name: "Second prize" },
      { position: 3, name: "Third prize" },
    ],
  },
];

export function templateByKey(key: string | undefined | null): CampaignTemplate | undefined {
  return CAMPAIGN_TEMPLATES.find((t) => t.key === key);
}
