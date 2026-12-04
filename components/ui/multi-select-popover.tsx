"use client";

import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface RegionPresetOption {
  label: string;
  items: string[];
}

export interface MultiSelectPopoverProps {
  id?: string;
  items: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  itemNoun?: string;
  regions?: RegionPresetOption[];
  blockedItems?: string[];
  blockedMessage?: string;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Searchable multi-select popover with quick region buttons, selected-first
 * sorting, conflict blocking, and a keyboard focus trap.
 */
export function MultiSelectPopover({
  id,
  items,
  selected,
  onChange,
  placeholder = "Select options",
  itemNoun = "selected",
  regions = [],
  blockedItems = [],
  blockedMessage = "Already excluded",
  disabled = false,
  open: controlledOpen,
  onOpenChange,
  ariaLabel,
  className,
}: MultiSelectPopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = React.useCallback(
    (next: boolean) => {
      onOpenChange?.(next);
      if (controlledOpen === undefined) {
        setUncontrolledOpen(next);
      }
    },
    [controlledOpen, onOpenChange]
  );

  const [query, setQuery] = React.useState("");
  const [conflictNote, setConflictNote] = React.useState<string | null>(null);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);

  const blockedSet = React.useMemo(
    () => new Set(blockedItems.map((b) => b.toLowerCase())),
    [blockedItems]
  );

  // Close on outside click
  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, setOpen]);

  // Focus search input when opened, clear transient query/conflict when closed
  React.useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchRef.current?.focus());
    } else {
      setQuery("");
      setConflictNote(null);
    }
  }, [open]);

  // Focus trap & Escape handling inside popover
  const handlePopoverKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (e.key !== "Tab" || !popoverRef.current) return;
    const focusables = Array.from(
      popoverRef.current.querySelectorAll<HTMLElement>(
        'input:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex="-1"])'
      )
    );
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const selectedSet = React.useMemo(() => new Set(selected), [selected]);

  const sortedFilteredItems = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? items.filter((item) => item.toLowerCase().includes(q))
      : items;
    const selectedFirst = filtered.filter((i) => selectedSet.has(i));
    const unselectedRest = filtered.filter((i) => !selectedSet.has(i));
    return [...selectedFirst, ...unselectedRest];
  }, [items, query, selectedSet]);

  const toggleItem = (item: string) => {
    setConflictNote(null);
    if (selectedSet.has(item)) {
      onChange(selected.filter((x) => x !== item));
      return;
    }
    if (blockedSet.has(item.toLowerCase())) {
      setConflictNote(`${item}: ${blockedMessage}`);
      return;
    }
    onChange([...selected, item]);
  };

  const applyRegion = (regionItems: string[]) => {
    setConflictNote(null);
    const allowed = regionItems.filter(
      (i) => items.includes(i) && !blockedSet.has(i.toLowerCase())
    );
    const merged = Array.from(new Set([...selected, ...allowed]));
    onChange(merged);
  };

  const handleSelectAll = () => {
    setConflictNote(null);
    const allowed = items.filter((i) => !blockedSet.has(i.toLowerCase()));
    onChange(allowed);
  };

  const handleClear = () => {
    setConflictNote(null);
    onChange([]);
  };

  const summaryText = React.useMemo(() => {
    if (selected.length === 0) return placeholder;
    const preview = selected.slice(0, 2).join(", ");
    const rest = selected.length - 2;
    const countLabel = `${selected.length} ${itemNoun}`;
    return rest > 0
      ? `${countLabel} — ${preview} +${rest}`
      : `${countLabel} — ${preview}`;
  }, [selected, placeholder, itemNoun]);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 text-left text-sm transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1",
          " ",
          disabled
            ? "cursor-not-allowed bg-muted/50 text-muted-foreground/60  "
            : "cursor-pointer hover:bg-muted/50 "
        )}
      >
        <span
          className={cn(
            "truncate",
            selected.length === 0
              ? "text-muted-foreground/60 "
              : "text-foreground "
          )}
        >
          {summaryText}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={ariaLabel || placeholder}
          onKeyDown={handlePopoverKeyDown}
          className="absolute left-0 right-0 z-50 mt-1.5 flex max-h-[280px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm  "
        >
          {/* Search input */}
          <div className="flex items-center gap-2 border-b border-border px-3 py-2 ">
            <Search
              className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search countries..."
              aria-label="Search countries"
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none  "
            />
          </div>

          {/* Quick regions + Select all / Clear */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-border bg-muted/50 px-2.5 py-1.5  /60">
            <div className="flex flex-wrap items-center gap-1">
              {regions.map((region) => (
                <button
                  key={region.label}
                  type="button"
                  onClick={() => applyRegion(region.items)}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/40   cursor-pointer"
                >
                  {region.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={handleSelectAll}
                className="font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/40  cursor-pointer"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="font-medium text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/40   cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {conflictNote && (
            <div
              role="alert"
              className="border-b border-red-100 bg-red-50 px-3 py-1.5 text-xs text-red-600   "
            >
              {conflictNote}
            </div>
          )}

          {/* Checkbox list */}
          <div
            role="listbox"
            aria-multiselectable="true"
            className="hover-thin-scrollbar flex-1 overflow-y-auto p-1"
          >
            {sortedFilteredItems.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-muted-foreground ">
                No matching countries.
              </p>
            ) : (
              sortedFilteredItems.map((item) => {
                const isSelected = selectedSet.has(item);
                const isBlocked = blockedSet.has(item.toLowerCase());
                return (
                  <button
                    key={item}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => toggleItem(item)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                      isBlocked && !isSelected
                        ? "cursor-not-allowed text-muted-foreground/60 hover:bg-red-50/60 "
                        : "cursor-pointer text-foreground hover:bg-muted/50  "
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border",
                          isSelected
                            ? "border-brand bg-brand text-white"
                            : "border-input bg-card  "
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate">{item}</span>
                    </span>
                    {isBlocked && !isSelected && (
                      <span className="shrink-0 text-[11px] text-muted-foreground/60">
                        Excluded
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
