import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";

import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: "EngageCore — Engage. Compete. Get Recognised.",
    template: "%s · EngageCore",
  },
  description:
    "EngageCore is an AI-powered employee engagement platform that helps organisations organise social media challenges, verify employee participation, track performance and reward employees who contribute to their brand's digital growth.",
  applicationName: "EngageCore",
};

export const viewport: Viewport = {
  themeColor: "#2563EB",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB">
      <body className={`${manrope.variable} ${inter.variable}`}>{children}</body>
    </html>
  );
}
