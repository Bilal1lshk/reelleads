"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface PresetCardOption<T extends string> {
  value: T;
  title: string;
  description: string;
}

export interface PresetCardsProps<T extends string> {
  options: PresetCardOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function PresetCards<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  ariaLabel = "Presets",
  className,
}: PresetCardsProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("grid grid-cols-1 gap-2.5 sm:grid-cols-3", className)}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex min-h-[44px] flex-col items-start justify-start rounded-xl border p-3 text-left transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              selected
                ? "border-brand bg-brand-soft/60  "
                : "border-border bg-card hover:border-input hover:bg-muted/40   ",
              disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
            )}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground ">
                {opt.title}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                  selected
                    ? "border-brand "
                    : "border-input "
                )}
              >
                {selected && (
                  <span className="h-2 w-2 rounded-full bg-brand " />
                )}
              </span>
            </div>
            <span className="mt-1 text-xs text-muted-foreground ">
              {opt.description}
            </span>
          </button>
        );
      })}
    </div>
  );
}
