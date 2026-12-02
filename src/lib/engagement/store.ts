import type { RedemptionStatus } from "@/types/database";

export const REDEMPTION_LABELS: Record<RedemptionStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  fulfilled: "Delivered",
  rejected: "Declined",
};
