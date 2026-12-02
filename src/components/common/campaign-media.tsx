import { ExternalLink, PlayCircle } from "lucide-react";

import { mediaUrl, videoEmbed } from "@/lib/media";
import { cn } from "@/lib/utils";

export type MediaItem = { kind: "image" | "video" | "video_link"; storage_path: string | null; url: string | null; caption: string | null };

/** Featured images and videos for a campaign: the first item is shown large, the rest in a grid. */
export function CampaignMediaGallery({ items, className }: { items: MediaItem[]; className?: string }) {
  if (!items.length) return null;
  const [first, ...rest] = items;
  return (
    <div className={cn("grid gap-3", className)}>
      <MediaTile item={first} large />
      {rest.length ? (
        <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3">
          {rest.map((m, i) => (
            <MediaTile key={i} item={m} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function MediaTile({ item, large }: { item: MediaItem; large?: boolean }) {
  const frame = cn("bg-muted w-full overflow-hidden rounded-xl", large ? "aspect-video" : "aspect-square");
  let body: React.ReactNode;
  if (item.kind === "image" && item.storage_path) {
    // eslint-disable-next-line @next/next/no-img-element
    body = <img src={mediaUrl(item.storage_path)} alt={item.caption ?? "Campaign image"} loading="lazy" className={cn(frame, "object-cover")} />;
  } else if (item.kind === "video" && item.storage_path) {
    body = <video src={mediaUrl(item.storage_path)} controls playsInline preload="metadata" className={cn(frame, "bg-black object-contain")} />;
  } else if (item.url) {
    const embed = videoEmbed(item.url);
    body = embed ? (
      <iframe
        src={embed}
        title={item.caption ?? "Campaign video"}
        className={frame}
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        loading="lazy"
      />
    ) : (
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(frame, "from-brand-navy to-brand-blue flex flex-col items-center justify-center gap-2 bg-gradient-to-br p-4 text-center text-white")}
      >
        <PlayCircle className="size-10" aria-hidden />
        <span className="flex items-center gap-1 text-sm font-semibold">
          Watch video <ExternalLink className="size-3.5" aria-hidden />
        </span>
      </a>
    );
  } else return null;
  return (
    <figure className="min-w-0">
      {body}
      {item.caption ? <figcaption className="text-muted-foreground mt-1.5 text-xs">{item.caption}</figcaption> : null}
    </figure>
  );
}
