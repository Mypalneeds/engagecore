"use client";

import { useRef, useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PLATFORM_LABELS } from "@/lib/labels";

import { writeCampaignWithAI, type CampaignDraft } from "./ai-actions";

function setField(form: HTMLFormElement, name: string, value: string) {
  const el = form.elements.namedItem(name);
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

/** Drafts the campaign fields from a short brief. Fills the surrounding form; nothing is saved until "Create draft". */
export function AIWriter() {
  const ref = useRef<HTMLDivElement>(null);
  const [brief, setBrief] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<CampaignDraft | null>(null);
  const [pending, start] = useTransition();

  return (
    <div ref={ref} className="bg-highlight-soft grid gap-3 rounded-xl border border-orange-200 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="text-brand-orange size-4" aria-hidden /> Write it with AI
      </p>
      <Textarea
        aria-label="Campaign brief"
        rows={2}
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
        placeholder="e.g. We launch our new savings app on 15 January and want staff to share the launch posts on LinkedIn and Instagram."
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await writeCampaignWithAI(brief);
              if (res.error || !res.draft) return setError(res.error ?? "Something went wrong.");
              const form = ref.current?.closest("form");
              if (form) {
                setField(form, "title", res.draft.title);
                setField(form, "description", res.draft.description);
                setField(form, "rules", res.draft.rules);
                setField(form, "ai_captions", JSON.stringify(res.draft.captions));
              }
              setDraft(res.draft);
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
          {pending ? "Writing…" : draft ? "Write again" : "Draft campaign"}
        </Button>
        {error ? <p className="text-destructive text-sm">{error}</p> : null}
        {draft && !error ? <p className="text-muted-foreground text-sm">Filled in below. Edit anything before creating the draft.</p> : null}
      </div>
      {draft?.captions.length ? (
        <div className="grid gap-2">
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">Captions that will be added</p>
          {draft.captions.map((c, i) => (
            <p key={i} className="rounded-lg border bg-white p-3 text-sm">
              {c.platform ? <span className="text-muted-foreground mr-1 text-xs font-semibold">{PLATFORM_LABELS[c.platform]}:</span> : null}
              {c.body} <span className="text-primary">{c.hashtags}</span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
