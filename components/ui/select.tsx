import * as React from "react";
import { cn } from "@/lib/utils";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "select-chevron flex h-9 w-full rounded-lg border border-input bg-card px-2.5 py-1.5 text-[13px] text-foreground shadow-[0_1px_1px_rgba(28,25,23,0.02)] transition-[border-color,box-shadow] hover:bg-muted/40 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card",
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";
