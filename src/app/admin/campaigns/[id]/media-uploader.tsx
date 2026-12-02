"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2 } from "lucide-react";

import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

import { addUploadedMedia } from "../actions";

const MAX = 50 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

/** Uploads images or short videos straight to Supabase Storage, then records them on the campaign. */
export function MediaUploader({ campaignId, orgId }: { campaignId: string; orgId: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [caption, setCaption] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [, start] = useTransition();

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setMessage(null);
    const supabase = createClient();
    let done = 0;
    for (const file of Array.from(files).slice(0, 10)) {
      const ext = TYPES[file.type];
      if (!ext) {
        setMessage({ ok: false, text: `${file.name}: use PNG, JPG, WebP, GIF, MP4, WebM or MOV.` });
        continue;
      }
      if (file.size > MAX) {
        setMessage({ ok: false, text: `${file.name} is over 50 MB. For longer videos, paste a YouTube link instead.` });
        continue;
      }
      setBusy(`Uploading ${file.name}…`);
      const path = `${orgId}/${campaignId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("campaign-media").upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        setMessage({ ok: false, text: `Couldn't upload ${file.name}. Check your connection and try again.` });
        continue;
      }
      const res = await addUploadedMedia({ campaignId, path, kind: file.type.startsWith("video/") ? "video" : "image", caption });
      if (!res.ok) setMessage({ ok: false, text: res.message ?? "Couldn't save that file." });
      else done++;
    }
    setBusy(null);
    if (done) {
      setMessage({ ok: true, text: `${done} file${done === 1 ? "" : "s"} added.` });
      setCaption("");
    }
    if (input.current) input.current.value = "";
    start(() => router.refresh());
  }

  return (
    <div className="grid gap-3">
      <Input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} placeholder="Caption (optional), e.g. “This is the reel you'll see on Instagram”" aria-label="Caption" />
      <label className="hover:border-primary flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed bg-white px-4 py-6 text-center text-sm">
        {busy ? <Loader2 className="text-primary size-6 animate-spin" aria-hidden /> : <ImagePlus className="text-primary size-6" aria-hidden />}
        <span className="font-medium">{busy ?? "Add images or videos"}</span>
        <span className="text-muted-foreground text-xs">PNG, JPG, WebP, GIF, MP4, WebM or MOV · up to 50 MB each</span>
        <input
          ref={input}
          type="file"
          multiple
          accept={Object.keys(TYPES).join(",")}
          className="sr-only"
          disabled={Boolean(busy)}
          onChange={(e) => upload(e.target.files)}
        />
      </label>
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-success text-sm" : "text-destructive text-sm"}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
