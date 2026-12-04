import * as React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  delta?: number | null;
  subline?: string | null;
  onClick?: () => void;
  className?: string;
}

export function MetricCard({
  label,
  value,
  icon: Icon,
  delta,
  subline,
  onClick,
  className,
}: MetricCardProps) {
  const isZero = value === "0";
  const positive = typeof delta === "number" && delta > 0;
  const negative = typeof delta === "number" && delta < 0;
  const DeltaIcon = positive ? ArrowUpRight : ArrowDownRight;

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {label}
        </span>
        {Icon ? (
          <Icon
            className="h-3.5 w-3.5 text-muted-foreground/50"
            strokeWidth={1.8}
          />
        ) : null}
      </div>
      <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
        <span
          className={cn(
            "text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums",
            isZero ? "text-muted-foreground/60" : "text-foreground"
          )}
        >
          {value}
        </span>
        {typeof delta === "number" && delta !== 0 ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10.5px] font-semibold tabular-nums",
              positive &&
                "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300",
              negative &&
                "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300"
            )}
          >
            <DeltaIcon className="h-3 w-3" strokeWidth={2} />
            {Math.abs(delta)}
          </span>
        ) : null}
      </div>
      {subline ? (
        <span className="line-clamp-1 text-[11px] text-muted-foreground">
          {subline}
        </span>
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "group flex min-h-[104px] flex-col justify-between gap-2 rounded-xl border border-border bg-card p-3.5 text-left shadow-card transition-colors hover:border-brand/30 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer",
          className
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "flex min-h-[104px] flex-col justify-between gap-2 rounded-xl border border-border bg-card p-3.5 shadow-card",
        className
      )}
    >
      {content}
    </div>
  );
}
