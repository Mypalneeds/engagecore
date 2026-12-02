"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImageUp, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";

import { submitEvidence } from "../actions";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

async function sha256(buf: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Shrink to at most 1600px on the long side and re-encode as JPEG (PRD §10.7: limit size before AI). */
async function downscale(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Could not process the image");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process the image"))), "image/jpeg", 0.85),
  );
}

export function UploadEvidence({ challengeId, orgId, userId }: { challengeId: string; orgId: string; userId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function choose(f: File | undefined) {
    setMessage(null);
    if (!f) return;
    if (!TYPES.includes(f.type)) return setMessage({ ok: false, text: "Use a PNG, JPG or WebP screenshot." });
    if (f.size > MAX_BYTES) return setMessage({ ok: false, text: "That file is over 10 MB." });
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function submit() {
    if (!file) return setMessage({ ok: false, text: "Choose your screenshot first." });
    setBusy(true);
    setMessage(null);
    try {
      const original = await file.arrayBuffer();
      const hash = await sha256(original);
      let blob: Blob;
      try {
        blob = await downscale(file);
      } catch {
        throw new Error("We couldn't read that image. Try another screenshot.");
      }
      const path = `${orgId}/${userId}/${crypto.randomUUID()}.jpg`;
      const supabase = createClient();
      const { error } = await supabase.storage.from("evidence").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error) throw new Error("Upload failed. Check your connection and try again.");
      const res = await submitEvidence({ challengeId, path, hash, note: note.trim() || undefined });
      setMessage({ ok: Boolean(res.ok), text: res.message ?? (res.ok ? "Submitted." : "Something went wrong.") });
      if (res.ok) {
        setFile(null);
        setPreview(null);
        setNote("");
        if (inputRef.current) inputRef.current.value = "";
        startTransition(() => router.refresh());
      }
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3">
      <label className="hover:border-primary flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed bg-white px-4 py-5 text-center text-sm">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Selected screenshot" className="max-h-48 rounded-md object-contain" />
        ) : (
          <>
            <ImageUp className="text-primary size-6" aria-hidden />
            <span className="font-medium">Upload your screenshot</span>
            <span className="text-muted-foreground text-xs">PNG, JPG or WebP · make sure your username is visible</span>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => choose(e.target.files?.[0])}
        />
      </label>
      {file ? (
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} placeholder="Note for the reviewer (optional)" />
      ) : null}
      <Button type="button" onClick={submit} disabled={busy || !file}>
        {busy ? <Loader2 className="animate-spin" /> : null}
        {busy ? "Uploading…" : "Submit evidence"}
      </Button>
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-success text-sm" : "text-destructive text-sm"}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
