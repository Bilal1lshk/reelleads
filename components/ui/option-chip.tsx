"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface OptionChipProps {
  label: string;
  selected: boolean;
  onToggle: () => void;
  disabled?: boolean;
  statusDot?: "ready" | "missing";
  statusTooltip?: string;
  className?: string;
}

/**
 * Selectable option chip with neutral light-mode styling, check icon when
 * selected, optional source status dot, and arrow-key navigation within a group.
 */
export function OptionChip({
  label,
  selected,
  onToggle,
  disabled = false,
  statusDot,
  statusTooltip,
  className,
}: OptionChipProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (
      e.key !== "ArrowRight" &&
      e.key !== "ArrowLeft" &&
      e.key !== "ArrowDown" &&
      e.key !== "ArrowUp"
    ) {
      return;
    }

    const group = e.currentTarget.closest('[role="group"]');
    if (!group) return;

    const buttons = Array.from(
      group.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")
    );
    const idx = buttons.indexOf(e.currentTarget);
    if (idx === -1 || buttons.length <= 1) return;

    e.preventDefault();
    const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
    const nextIdx = forward
      ? (idx + 1) % buttons.length
      : (idx - 1 + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      title={statusTooltip}
      onClick={onToggle}
      onKeyDown={handleKeyDown}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1",
        disabled
          ? "cursor-not-allowed border-border bg-muted/50 text-muted-foreground/60   "
          : selected
          ? "cursor-pointer border-brand bg-muted text-foreground   "
          : "cursor-pointer border-border bg-card text-foreground hover:bg-muted/50    ",
        className
      )}
    >
      {selected && (
        <Check
          className="h-3.5 w-3.5 shrink-0 text-brand "
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
      {statusDot && (
        <span
          aria-label={
            statusDot === "ready" ? "Configured" : "API key missing"
          }
          title={statusTooltip}
          className={cn(
            "ml-0.5 h-1.5 w-1.5 shrink-0 rounded-full",
            statusDot === "ready"
              ? "bg-emerald-500"
              : "bg-muted-foreground/30"
          )}
        />
      )}
    </button>
  );
}
