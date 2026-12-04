import { cn, getScoreTone } from "@/lib/utils";

const TONE_STYLES = {
  high: "border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300",
  medium:
    "border-amber-200/70 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300",
  low: "border-border bg-muted/60 text-muted-foreground",
};

const BAR_STYLES = {
  high: "bg-emerald-500",
  medium: "bg-amber-500",
  low: "bg-stone-400",
};

export function ScoreBadge({ score }: { score: number }) {
  const tone = getScoreTone(score);
  return (
    <span
      title={`Lead score: ${score}/100`}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
        TONE_STYLES[tone]
      )}
    >
      <span aria-hidden="true" className="flex items-end gap-px">
        <span className={cn("h-1.5 w-0.5 rounded-sm", BAR_STYLES[tone])} />
        <span className={cn("h-2 w-0.5 rounded-sm", BAR_STYLES[tone])} />
        <span
          className={cn(
            "h-2.5 w-0.5 rounded-sm",
            tone === "low" ? "bg-stone-300 dark:bg-stone-600" : BAR_STYLES[tone]
          )}
        />
      </span>
      {score}
    </span>
  );
}
