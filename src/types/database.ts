/**
 * Row and enum types for the schema in supabase/migrations.
 * Keep in sync with the migrations (or regenerate with `supabase gen types` and adapt).
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type OrgRole = "owner" | "admin" | "marketing_manager" | "reviewer" | "employee" | "participant";
export type OrgStatus = "active" | "suspended";
export type MemberStatus = "active" | "inactive";
export type CompanySize = "1-10" | "11-50" | "51-200" | "201-500" | "501-1000" | "1000+";
export type SocialPlatform = "instagram" | "facebook" | "tiktok" | "linkedin";
export type EngagementActivity = "like" | "comment" | "share" | "repost" | "follow" | "save" | "special";
export type IdentityStatus = "pending" | "verified" | "rejected";
export type InvitationStatus = "pending" | "accepted" | "revoked";
export type CampaignStatus = "draft" | "active" | "paused" | "completed" | "cancelled";
export type CampaignType = "monthly" | "weekly" | "department" | "special" | "anniversary" | "product_launch";
export type SubmissionStatus =
  | "processing"
  | "ai_matched"
  | "pending_review"
  | "approved"
  | "rejected"
  | "resubmission_required";
export type RewardType = "cash" | "gift_voucher" | "shopping_voucher" | "merchandise" | "recognition" | "department_award";
export type WinnerStatus = "announced" | "paid";

export type Organisation = {
  id: string;
  name: string;
  slug: string;
  business_email: string;
  contact_person: string;
  industry: string | null;
  company_size: CompanySize | null;
  status: OrgStatus;
  time_zone: string;
  reward_currency: string;
  auto_approve_ai_matched: boolean;
  ai_match_threshold: number;
  ai_review_threshold: number;
  default_points: Partial<Record<EngagementActivity, number>>;
  click_points: number;
  brand_color: string | null;
  logo_path: string | null;
  avg_audience: number;
  cpm: number;
  cpc: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

export type Department = { id: string; organisation_id: string; name: string; created_at: string };

export type Invitation = {
  id: string;
  organisation_id: string;
  token: string;
  email: string | null;
  full_name: string | null;
  role: OrgRole;
  department_id: string | null;
  employee_code: string | null;
  job_title: string | null;
  status: InvitationStatus;
  is_public: boolean;
  max_uses: number | null;
  uses: number;
  campaign_id: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
};

export type TeamMember = {
  member_id: string;
  user_id: string;
  full_name: string;
  email: string;
  role: OrgRole;
  status: MemberStatus;
  department_id: string | null;
  department: string | null;
  employee_code: string | null;
  job_title: string | null;
  joined_at: string;
  total_points: number;
  identities: number;
};

export type SocialAccount = {
  id: string;
  organisation_id: string;
  user_id: string;
  platform: SocialPlatform;
  username: string;
  status: IdentityStatus;
  verification_code: string;
  is_current: boolean;
  verified_at: string | null;
  created_at: string;
  replaced_at: string | null;
};

export type Campaign = {
  id: string;
  organisation_id: string;
  title: string;
  description: string | null;
  rules: string | null;
  campaign_type: CampaignType;
  status: CampaignStatus;
  starts_at: string;
  ends_at: string;
  department_ids: string[];
  is_public: boolean;
  public_slug: string | null;
  challenge_plan: ChallengePlanItem[];
  published_at: string | null;
  created_at: string;
};

export type CampaignPost = {
  id: string;
  campaign_id: string;
  platform: SocialPlatform;
  url: string;
  title: string | null;
  published_on: string | null;
};

export type Challenge = {
  id: string;
  campaign_id: string;
  post_id: string;
  activity: EngagementActivity;
  points: number;
  instructions: string | null;
  max_submissions: number;
  deadline: string | null;
};

export type Submission = {
  id: string;
  organisation_id: string;
  campaign_id: string;
  challenge_id: string;
  user_id: string;
  platform: SocialPlatform;
  activity: EngagementActivity;
  screenshot_path: string;
  note: string | null;
  status: SubmissionStatus;
  duplicate_of: string | null;
  ai_attempts: number;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  points_awarded: number;
  submitted_at: string;
};

export type AiVerification = {
  id: string;
  submission_id: string;
  model: string | null;
  succeeded: boolean;
  error: string | null;
  detected_platform: string | null;
  detected_username: string | null;
  detected_activity: string | null;
  action_completed: boolean | null;
  confidence: number | null;
  post_context: string | null;
  inconsistencies: string[] | null;
  platform_match: boolean | null;
  username_match: boolean | null;
  activity_match: boolean | null;
  decision: SubmissionStatus | null;
  decision_reasons: string[] | null;
  created_at: string;
};

export type Reward = {
  id: string;
  organisation_id: string;
  campaign_id: string | null;
  name: string;
  description: string | null;
  reward_type: RewardType;
  value: number | null;
  currency: string;
  position: number;
  eligibility: string | null;
};

export type RewardWinner = {
  id: string;
  reward_id: string;
  campaign_id: string | null;
  user_id: string;
  position: number;
  points: number;
  status: WinnerStatus;
  announced_at: string;
  paid_at: string | null;
  payment_note: string | null;
};

export type LeaderboardRow = {
  rank: number;
  user_id: string;
  full_name: string;
  department: string | null;
  points: number;
  verified: number;
  is_me: boolean;
};

export type Notification = {
  id: number;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export type CampaignMedia = {
  id: string;
  organisation_id: string;
  campaign_id: string;
  kind: "image" | "video" | "video_link";
  storage_path: string | null;
  url: string | null;
  caption: string | null;
  position: number;
  created_at: string;
};

export type ChallengePlanItem = { activity: EngagementActivity; points: number };

export type CampaignCaption = {
  id: string;
  organisation_id: string;
  campaign_id: string;
  platform: SocialPlatform | null;
  body: string;
  hashtags: string | null;
  created_at: string;
};

export type StoreItem = {
  id: string;
  organisation_id: string;
  name: string;
  description: string | null;
  cost: number;
  stock: number | null;
  active: boolean;
  created_at: string;
};

export type RedemptionStatus = "pending" | "approved" | "fulfilled" | "rejected";

export type Redemption = {
  id: string;
  organisation_id: string;
  item_id: string;
  user_id: string;
  item_name: string;
  cost: number;
  status: RedemptionStatus;
  note: string | null;
  decided_at: string | null;
  created_at: string;
};

export type Battle = {
  id: string;
  title: string;
  campaign_id: string | null;
  starts_at: string;
  ends_at: string;
  a_id: string;
  a_name: string;
  a_members: number;
  a_points: number;
  b_id: string;
  b_name: string;
  b_members: number;
  b_points: number;
};

export type Achievements = {
  current_streak: number;
  best_streak: number;
  active_this_week: boolean;
  approved: number;
  platforms: number;
  campaigns: number;
  wins: number;
  clicks: number;
  month_rank: number | null;
};

export type WallItem =
  | { kind: "shoutout"; id: string; at: string; pinned: boolean; author_id: string; author: string; recipient: string | null; message: string }
  | { kind: "winner"; id: string; at: string; pinned: boolean; name: string; reward: string; position: number; campaign: string | null; campaign_id: string | null }
  | { kind: "launch"; id: string; at: string; pinned: boolean; campaign: string; campaign_id: string };

export type PeriodReport = {
  from: string;
  to: string;
  organisation: string;
  activities: Partial<Record<EngagementActivity, number>>;
  submissions: number;
  approved: number;
  participants: number;
  points: number;
  clicks: number;
  new_members: number;
  top_members: { name: string; points: number }[];
  top_campaigns: { id: string; title: string; approved: number }[];
};
