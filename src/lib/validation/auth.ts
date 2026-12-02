import { z } from "zod";

import { COMPANY_SIZES, INDUSTRIES } from "@/lib/validation/options";

export { COMPANY_SIZES, INDUSTRIES };

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

const password = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});

// PRD §6.1: company name, business email, contact person, password, industry, company size.
export const organisationRegistrationSchema = z.object({
  organisationName: z.string().trim().min(2, "Enter your company name").max(120),
  contactPerson: z.string().trim().min(2, "Enter the contact person's name").max(120),
  email,
  industry: z.enum(INDUSTRIES, { message: "Choose an industry" }),
  companySize: z.enum(COMPANY_SIZES, { message: "Choose a company size" }),
  password,
});

export const passwordResetRequestSchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
