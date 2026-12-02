import type { CSSProperties } from "react";

import { mediaUrl } from "@/lib/media";

export type Branding = { color: string | null; logoUrl: string | null };

export function brandingFrom(org: { brand_color?: string | null; logo_path?: string | null } | null | undefined): Branding {
  return {
    color: org?.brand_color && /^#[0-9a-f]{6}$/i.test(org.brand_color) ? org.brand_color : null,
    logoUrl: org?.logo_path ? mediaUrl(org.logo_path) : null,
  };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Text colour that stays readable on the brand colour. */
export function readableOn(hex: string): string {
  return luminance(hex) > 0.4 ? "#0b1b33" : "#ffffff";
}

/** CSS variables that swap the primary colour for the organisation's own. */
export function brandStyle(color: string | null): CSSProperties | undefined {
  if (!color) return undefined;
  const fg = readableOn(color);
  return {
    "--primary": color,
    "--primary-foreground": fg,
    "--sidebar-primary": color,
    "--sidebar-primary-foreground": fg,
    "--ring": color,
  } as CSSProperties;
}
