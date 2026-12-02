import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

type LogoProps = {
  /** "light" for white/soft surfaces, "dark" for navy surfaces. */
  surface?: "light" | "dark";
  href?: string;
  className?: string;
  priority?: boolean;
};

/** Horizontal EngageCore logo, from the supplied brand assets (public/brand). */
export function Logo({ surface = "light", href = "/", className, priority }: LogoProps) {
  const src = surface === "dark" ? "/brand/logo_horizontal_dark_bg.png" : "/brand/logo_horizontal.svg";
  return (
    <Link href={href} className={cn("inline-flex shrink-0 items-center", className)} aria-label="EngageCore home">
      <Image src={src} alt="EngageCore" width={769} height={180} priority={priority} className="h-9 w-auto" />
    </Link>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return <Image src="/brand/logo_symbol.svg" alt="" width={512} height={512} className={cn("size-8", className)} />;
}
