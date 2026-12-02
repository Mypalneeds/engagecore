"use client";

import * as React from "react";
import { useActionState, useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/server/action";
import { cn } from "@/lib/utils";

type ServerAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * A form bound to a server action, showing its success/error message inline.
 * Hidden inputs pass ids; the server action re-checks permissions every time.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  hidden,
  inlineMessage = false,
}: {
  action: ServerAction;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  hidden?: Record<string, string | number | null | undefined>;
  inlineMessage?: boolean;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(action, { ok: null });
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form ref={ref} action={formAction} className={className}>
      {hidden
        ? Object.entries(hidden).map(([k, v]) =>
            v == null ? null : <input key={k} type="hidden" name={k} value={String(v)} />,
          )
        : null}
      {children}
      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={cn("text-sm", inlineMessage ? "" : "mt-3", state.ok ? "text-success" : "text-destructive")}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function Submit({
  children,
  pendingText,
  variant,
  size,
  className,
  name,
  value,
  disabled,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  pendingText?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} className={className} disabled={pending || disabled} name={name} value={value}>
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}

/** Submit button that asks for confirmation first (for irreversible actions). */
export function ConfirmSubmit({ confirm, ...props }: React.ComponentProps<typeof Submit> & { confirm: string }) {
  return (
    <span
      onClickCapture={(e) => {
        if (!window.confirm(confirm)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <Submit {...props} />
    </span>
  );
}
