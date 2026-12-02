import type {
  CampaignStatus,
  CampaignType,
  EngagementActivity,
  IdentityStatus,
  RewardType,
  SocialPlatform,
  SubmissionStatus,
} from "@/types/database";

export const PLATFORMS: SocialPlatform[] = ["instagram", "facebook", "tiktok", "linkedin"];
export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
};
export const PLATFORM_USERNAME_HINT: Record<SocialPlatform, string> = {
  instagram: "@yourhandle",
  facebook: "Name exactly as shown on Facebook",
  tiktok: "@yourhandle",
  linkedin: "Name or profile URL slug",
};

export const ACTIVITIES: EngagementActivity[] = ["like", "comment", "share", "repost", "follow", "save", "special"];
export const ACTIVITY_LABELS: Record<EngagementActivity, string> = {
  like: "Like",
  comment: "Comment",
  share: "Share",
  repost: "Repost",
  follow: "Follow",
  save: "Save",
  special: "Special challenge",
};
export const DEFAULT_POINTS: Record<EngagementActivity, number> = {
  like: 5,
  comment: 15,
  share: 20,
  repost: 20,
  follow: 10,
  save: 5,
  special: 25,
};

export const CAMPAIGN_TYPES: CampaignType[] = ["monthly", "weekly", "department", "special", "anniversary", "product_launch"];
export const CAMPAIGN_TYPE_LABELS: Record<CampaignType, string> = {
  monthly: "Monthly engagement challenge",
  weekly: "Weekly engagement challenge",
  department: "Department competition",
  special: "Special campaign",
  anniversary: "Company anniversary challenge",
  product_launch: "Product launch challenge",
};

type BadgeTone = "default" | "secondary" | "highlight" | "outline" | "success" | "warning" | "destructive";

export const CAMPAIGN_STATUS: Record<CampaignStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: "Draft", tone: "outline" },
  active: { label: "Active", tone: "success" },
  paused: { label: "Paused", tone: "warning" },
  completed: { label: "Completed", tone: "secondary" },
  cancelled: { label: "Cancelled", tone: "destructive" },
};

// PRD §10.5 — "AI Matched" and "Approved" are deliberately different.
export const SUBMISSION_STATUS: Record<SubmissionStatus, { label: string; tone: BadgeTone; hint: string }> = {
  processing: { label: "Processing", tone: "secondary", hint: "Waiting for the AI check" },
  ai_matched: { label: "AI matched", tone: "highlight", hint: "Automated checks passed; awaiting approval" },
  pending_review: { label: "Pending review", tone: "warning", hint: "A reviewer will check it" },
  approved: { label: "Approved", tone: "success", hint: "Points awarded" },
  rejected: { label: "Rejected", tone: "destructive", hint: "Evidence failed validation" },
  resubmission_required: { label: "Resubmit", tone: "destructive", hint: "Upload clearer evidence" },
};

export const IDENTITY_STATUS: Record<IdentityStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: "Awaiting verification", tone: "warning" },
  verified: { label: "Verified", tone: "success" },
  rejected: { label: "Rejected", tone: "destructive" },
};

export const REWARD_TYPES: RewardType[] = ["cash", "gift_voucher", "shopping_voucher", "merchandise", "recognition", "department_award"];
export const REWARD_TYPE_LABELS: Record<RewardType, string> = {
  cash: "Cash",
  gift_voucher: "Gift voucher",
  shopping_voucher: "Shopping voucher",
  merchandise: "Company merchandise",
  recognition: "Special recognition",
  department_award: "Department award",
};

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function formatMoney(value: number | null, currency: string): string {
  if (value == null) return "";
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString("en-GB")}`;
  }
}

export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", ...opts }).format(new Date(iso));
}

export function formatDateTime(iso: string | null | undefined) {
  return formatDate(iso, { dateStyle: "medium", timeStyle: "short" });
}

/** Money with cents, for small unit prices such as cost per click. */
export function formatMoneyExact(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${currency} ${value}`;
  }
}
