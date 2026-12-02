import * as React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type FieldProps = {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
};

export function FormField({
  name,
  label,
  error,
  hint,
  className,
  ...inputProps
}: FieldProps & Omit<React.ComponentProps<"input">, "name">) {
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  return (
    <div className={cn("grid gap-2", className)}>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} aria-invalid={Boolean(error)} aria-describedby={describedBy} {...inputProps} />
      <FieldMessage name={name} error={error} hint={hint} />
    </div>
  );
}

export function SelectField({
  name,
  label,
  error,
  hint,
  className,
  options,
  placeholder,
  ...selectProps
}: FieldProps & { options: readonly string[]; placeholder: string } & Omit<React.ComponentProps<"select">, "name">) {
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  return (
    <div className={cn("grid gap-2", className)}>
      <Label htmlFor={name}>{label}</Label>
      <select
        id={name}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className="border-input focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-destructive h-10 w-full rounded-lg border bg-transparent px-3 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
        {...selectProps}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <FieldMessage name={name} error={error} hint={hint} />
    </div>
  );
}

function FieldMessage({ name, error, hint }: { name: string; error?: string; hint?: string }) {
  if (error) {
    return (
      <p id={`${name}-error`} className="text-destructive text-sm">
        {error}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={`${name}-hint`} className="text-muted-foreground text-sm">
        {hint}
      </p>
    );
  }
  return null;
}

export function FormAlert({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-4 py-3 text-sm",
        tone === "error" ? "border-destructive/20 bg-danger-soft text-destructive" : "border-success/20 bg-success-soft text-success",
      )}
    >
      {children}
    </div>
  );
}
