import * as React from "react";

import { cn } from "@/lib/utils";

export type Option = { value: string; label: string };

function NativeSelect({ className, options, placeholder, ...props }: React.ComponentProps<"select"> & { options: Option[]; placeholder?: string }) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        "border-input focus-visible:border-ring focus-visible:ring-ring/30 h-10 w-full rounded-lg border bg-white px-3 text-base shadow-xs outline-none focus-visible:ring-[3px] disabled:opacity-50 md:text-sm",
        className,
      )}
      {...props}
    >
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export { NativeSelect };
