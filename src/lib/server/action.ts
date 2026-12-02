import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

export type ActionState = { ok: boolean | null; message?: string; data?: Record<string, unknown> };
export const initialActionState: ActionState = { ok: null };

/** Our database functions raise readable messages with these SQLSTATEs; anything else stays generic. */
const USER_FACING_CODES = new Set(["42501", "22023", "23505", "P0001", "22P02", "23514"]);

export function dbMessage(error: Pick<PostgrestError, "code" | "message"> | null | undefined, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  if (error.code === "23505" && /duplicate key/.test(error.message)) return "That already exists.";
  if (error.code === "23514") return "Some values are out of range. Please check the form.";
  if (error.code === "22P02") return "Some values are not valid. Please check the form.";
  if (error.code && USER_FACING_CODES.has(error.code)) return error.message;
  console.error("database error", error);
  return fallback;
}

export function fail(message: string): ActionState {
  return { ok: false, message };
}

export function ok(message?: string, data?: Record<string, unknown>): ActionState {
  return { ok: true, message, data };
}

export function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function optStr(formData: FormData, key: string): string | null {
  const v = str(formData, key);
  return v === "" ? null : v;
}

export function int(formData: FormData, key: string, fallback = 0): number {
  const n = Number.parseInt(str(formData, key), 10);
  return Number.isFinite(n) ? n : fallback;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(formData: FormData, key: string): string | null {
  const v = str(formData, key);
  return UUID.test(v) ? v : null;
}
export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}
