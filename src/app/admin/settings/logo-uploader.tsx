"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

import { setLogo } from "./actions";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export function LogoUploader({ orgId, current }: { orgId: string; current: string | null }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();
  const [, start] = useTransition();

  async function upload(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    const ext = TYPES[file.type];
    if (!ext) return setMessage({ ok: false, text: "Use a PNG, JPG or WebP image." });
    if (file.size > 2 * 1024 * 1024) return setMessage({ ok: false, text: "Keep the logo under 2 MB." });
    setBusy(true);
    const path = `${orgId}/branding/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("campaign-media").upload(path, file, { contentType: file.type, upsert: false });
    if (error) {
      setBusy(false);
      return setMessage({ ok: false, text: "Couldn't upload the logo. Try again." });
    }
    const res = await setLogo(path);
    setBusy(false);
    setMessage({ ok: Boolean(res.ok), text: res.message ?? "" });
    start(() => router.refresh());
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="bg-muted flex h-16 w-40 items-center justify-center overflow-hidden rounded-lg border">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {current ? <img src={current} alt="Current logo" className="max-h-14 max-w-36 object-contain" /> : <span className="text-muted-foreground text-xs">No logo</span>}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:bg-muted">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
          {current ? "Replace logo" : "Upload logo"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
        </label>
        {current ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={async () => {
              const res = await setLogo(null);
              setMessage({ ok: Boolean(res.ok), text: res.message ?? "" });
              start(() => router.refresh());
            }}
          >
            Remove
          </Button>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">PNG, JPG or WebP, under 2 MB. A wide logo on a transparent background works best.</p>
      {message?.text ? <p className={message.ok ? "text-success text-sm" : "text-destructive text-sm"}>{message.text}</p> : null}
    </div>
  );
}
