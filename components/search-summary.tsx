"use client";

import * as React from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface SearchSummaryRow {
  label: string;
  value: string;
  stepId: string;
}

export interface SearchSummaryProps {
  rows: SearchSummaryRow[];
  estimatedTime: string;
  disabledReason: string | null;
  isSubmitting: boolean;
  onEditStep: (stepId: string) => void;
  onReset: () => void;
  onSavePreset: () => void;
  onSaveSearch?: () => void;
  onSubmit: () => void;
}

export function SearchSummary({
  rows,
  estimatedTime,
  disabledReason,
  isSubmitting,
  onEditStep,
  onReset,
  onSavePreset,
  onSaveSearch,
  onSubmit,
}: SearchSummaryProps) {
  const isDisabled = isSubmitting || Boolean(disabledReason);

  return (
    <>
      {/* Desktop sticky summary card */}
      <aside
        aria-label="Search summary"
        className="hidden w-[320px] shrink-0 lg:sticky lg:top-20 lg:block"
      >
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-[12.5px] font-semibold text-foreground">
              Search summary
            </h2>
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-muted-foreground">
              {estimatedTime}
            </span>
          </div>

          <dl className="divide-y divide-border/60 px-4">
            {rows.map((row) => (
              <div
                key={row.stepId}
                className="group flex items-start justify-between gap-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <dt className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                    {row.label}
                  </dt>
                  <dd className="mt-0.5 break-words text-[12px] font-medium leading-5 text-foreground">
                    {row.value}
                  </dd>
                </div>
                <button
                  type="button"
                  onClick={() => onEditStep(row.stepId)}
                  className="shrink-0 rounded px-1 text-[11px] font-medium text-brand opacity-80 transition-opacity hover:underline hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer"
                >
                  Edit
                </button>
              </div>
            ))}
          </dl>

          <div className="space-y-2 border-t border-border bg-muted/25 p-3">
            <Button
              type="button"
              disabled={isDisabled}
              onClick={onSubmit}
              className="h-9 w-full"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              )}
              {isSubmitting ? "Searching..." : "Find leads"}
            </Button>

            {disabledReason && !isSubmitting ? (
              <p className="text-center text-[11px] leading-4 text-muted-foreground">
                {disabledReason}
              </p>
            ) : null}

            {onSaveSearch ? (
              <Button
                type="button"
                variant="outline"
                disabled={isDisabled}
                onClick={onSaveSearch}
                className="h-8 w-full text-[11.5px]"
              >
                Save this search
              </Button>
            ) : null}

            <div className="flex items-center justify-between px-0.5 pt-0.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onReset}
                className="rounded px-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50 cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onSavePreset}
                className="rounded px-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50 cursor-pointer"
              >
                Save as preset
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile sticky bottom bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-[720px] items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-medium text-foreground">
              {rows[0]?.value || "No niches"} · {rows[4]?.value || "50 leads"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {disabledReason ? disabledReason : estimatedTime}
            </p>
          </div>
          <Button
            type="button"
            disabled={isDisabled}
            onClick={onSubmit}
            className={cn("min-h-[44px] shrink-0 px-4")}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            )}
            {isSubmitting ? "Searching..." : "Find leads"}
          </Button>
        </div>
      </div>
    </>
  );
}
