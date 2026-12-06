import { cn, LEAD_STATUS_LABELS, STATUS_DOT_COLORS } from "@/lib/utils";
import type { LeadStatus } from "@/types/lead";

const STATUS_TINT: Record<LeadStatus, string> = {
  new: "border-border bg-muted/60 text-muted-foreground",
  contacted:
    "border-blue-200/70 bg-blue-50 text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300",
  replied:
    "border-amber-200/70 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300",
  meeting_booked:
    "border-violet-200/70 bg-violet-50 text-violet-700 dark:border-violet-900/50 dark:bg-violet-950/30 dark:text-violet-300",
  sample_sent:
    "border-cyan-200/70 bg-cyan-50 text-cyan-700 dark:border-cyan-900/50 dark:bg-cyan-950/30 dark:text-cyan-300",
  call_booked:
    "border-indigo-200/70 bg-indigo-50 text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300",
  won: "border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300",
  lost: "border-border bg-muted/40 text-muted-foreground/70",
  not_fit: "border-border bg-muted/40 text-muted-foreground/70",
};

export function StatusBadge({ status }: { status: LeadStatus }) {
  const safeStatus = (status in LEAD_STATUS_LABELS ? status : "new") as LeadStatus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-4",
        STATUS_TINT[safeStatus]
      )}
    >
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_DOT_COLORS[safeStatus])}
      />
      <span>{LEAD_STATUS_LABELS[safeStatus]}</span>
    </span>
  );
}
