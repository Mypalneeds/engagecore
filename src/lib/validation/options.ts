import type { CompanySize } from "@/types/database";

// Kept free of zod so client components can import the option lists cheaply.
export const COMPANY_SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"] as const satisfies readonly CompanySize[];

export const INDUSTRIES = [
  "Retail",
  "E-commerce",
  "Marketing & Advertising",
  "Financial Services",
  "Technology",
  "Telecommunications",
  "Hospitality & Food",
  "Healthcare",
  "Education",
  "Manufacturing",
  "Media & Entertainment",
  "Real Estate",
  "Logistics",
  "Non-profit",
  "Other",
] as const;
