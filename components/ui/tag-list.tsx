"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TagListProps {
  items: string[];
  onRemove: (item: string) => void;
  onOverflowClick?: () => void;
  maxVisible?: number;
  variant?: "default" | "exclude";
  disabled?: boolean;
  className?: string;
}

/**
 * Single-row list of removable tags with a "+N more" overflow trigger.
 */
export function TagList({
  items,
  onRemove,
  onOverflowClick,
  maxVisible = 6,
  variant = "default",
  disabled = false,
  className,
}: TagListProps) {
  if (items.length === 0) return null;

  const visible = items.slice(0, maxVisible);
  const overflowCount = items.length - visible.length;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5",
        className
      )}
    >
      {visible.map((item) => (
        <span
          key={item}
          className={cn(
            "inline-flex h-6 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-medium",
            variant === "exclude"
              ? "border-red-200/80 bg-red-50 text-red-700 dark:border-red-900/50  "
              : "border-border bg-muted text-foreground   "
          )}
        >
          <span className="max-w-[120px] truncate">{item}</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(item)}
            aria-label={`Remove ${item}`}
            className={cn(
              "inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm transition-colors",
              "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/40",
              disabled
                ? "cursor-not-allowed opacity-50"
                : variant === "exclude"
                ? "cursor-pointer text-red-600 hover:bg-red-100  "
                : "cursor-pointer text-muted-foreground hover:bg-muted hover:text-foreground  dark:hover:bg-neutral-700 "
            )}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      ))}

      {overflowCount > 0 && (
        <button
          type="button"
          disabled={disabled}
          onClick={onOverflowClick}
          className={cn(
            "inline-flex h-6 shrink-0 items-center rounded-md border border-border bg-card px-2 text-xs font-medium text-muted-foreground hover:bg-muted/50",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
            "   ",
            disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
          )}
        >
          +{overflowCount} more
        </button>
      )}
    </div>
  );
}
