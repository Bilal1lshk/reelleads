"use client";

import * as React from "react";
import Link from "next/link";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnOrderState,
  type VisibilityState,
} from "@tanstack/react-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  bulkLeadsAction,
  createSavedView,
  deleteSavedView,
  DuplicateLeadError,
  exportLeadsCsv,
  getLeadsPage,
  getSavedViews,
  updateLead,
} from "@/lib/api";
import { FEATURE_AUTOPILOT, FEATURE_HOOKS } from "@/lib/config";
import { useLeadsStore } from "@/lib/store";
import {
  ALL_LEAD_STATUSES,
  buildExternalUrl,
  cn,
  formatFollowers,
  LEAD_STATUS_LABELS,
  LEAD_TYPE_LABELS,
  PLATFORM_LABELS,
  STATUS_DOT_COLORS,
} from "@/lib/utils";
import type {
  Lead,
  LeadPlatform,
  LeadStatus,
  LeadType,
  SavedView,
} from "@/types/lead";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ScoreBadge } from "@/components/score-badge";
import { LeadDetailDrawer } from "@/components/lead-detail-drawer";
import { AddLeadModal } from "@/components/add-lead-modal";
import { useToast } from "@/components/providers";

const columnHelper = createColumnHelper<Lead>();

const DEFAULT_COLUMN_ORDER = [
  "select",
  "name",
  "sourcePlatform",
  "type",
  "niche",
  "country",
  "city",
  "score",
  "qualificationCategory",
  "whyThisLead",
  "status",
  "email",
  "whatsapp",
  "instagram",
  "website",
  "sourceUrl",
  "followers",
  "postsPerWeek",
  "budgetSignal",
  "lastContactedAt",
  "nextFollowUpAt",
  "notes",
  "tags",
  "hookContext",
  "createdAt",
];

const DEFAULT_VISIBILITY: VisibilityState = {
  type: false,
  country: false,
  city: false,
  instagram: false,
  whyThisLead: false,
  website: false,
  sourceUrl: false,
  followers: false,
  postsPerWeek: false,
  budgetSignal: false,
  lastContactedAt: false,
  nextFollowUpAt: false,
  notes: false,
  tags: false,
  hookContext: false,
  createdAt: false,
};

const COLUMN_LABELS: Record<string, string> = {
  name: "Name",
  sourcePlatform: "Source",
  type: "Type",
  niche: "Industry",
  country: "Country",
  city: "City",
  score: "Score",
  qualificationCategory: "Qualification",
  whyThisLead: "Why matched",
  status: "Status",
  email: "Email",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  website: "Website",
  sourceUrl: "Source link",
  followers: "Followers",
  postsPerWeek: "Posts/week",
  budgetSignal: "Budget",
  lastContactedAt: "Last contacted",
  nextFollowUpAt: "Next follow-up",
  notes: "Owner notes",
  tags: "Tags",
  hookContext: "Hook",
  createdAt: "Added",
};

function InlineTextCell({
  value,
  placeholder,
  type = "text",
  scrollable = false,
  onSave,
}: {
  value: string;
  placeholder?: string;
  type?: "text" | "date" | "number";
  scrollable?: boolean;
  onSave: (next: string) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(value);

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  if (!editing) {
    return (
      <div
        className={cn(
          "w-full min-w-0",
          scrollable ? "cell-auto-scroll pb-0.5" : "overflow-hidden"
        )}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setEditing(true);
          }}
          className={cn(
            "min-h-[24px] rounded-md px-1.5 -mx-1.5 text-left text-[12.5px] text-foreground transition-colors hover:bg-muted cursor-text",
            scrollable ? "inline-block whitespace-nowrap" : "block w-full truncate"
          )}
          title={value || placeholder || "Click to edit"}
        >
          {value || <span className="text-muted-foreground/50">{placeholder || "—"}</span>}
        </button>
      </div>
    );
  }

  return (
    <input
      autoFocus
      type={type}
      value={draft}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setEditing(false);
        if (draft !== value) onSave(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          setEditing(false);
          if (draft !== value) onSave(draft);
        } else if (e.key === "Escape") {
          setDraft(value);
          setEditing(false);
        }
      }}
      className="h-7 w-full min-w-[90px] rounded-md border border-ring bg-card px-1.5 text-[12.5px] text-foreground shadow-xs focus:outline-none"
    />
  );
}

function InlineTagsCell({
  tags,
  onSave,
}: {
  tags: string[];
  onSave: (next: string[]) => void;
}) {
  const [adding, setAdding] = React.useState(false);
  const [input, setInput] = React.useState("");

  const addTag = () => {
    const t = input.trim();
    if (t && !tags.includes(t)) {
      onSave([...tags, t]);
    }
    setInput("");
    setAdding(false);
  };

  return (
    <div
      className="flex flex-wrap items-center gap-1"
      onClick={(e) => e.stopPropagation()}
    >
      {tags.map((t) => (
        <span
          key={t}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
        >
          {t}
          <button
            type="button"
            aria-label={`Remove tag ${t}`}
            onClick={() => onSave(tags.filter((x) => x !== t))}
            className="text-muted-foreground/60 hover:text-foreground cursor-pointer"
          >
            ×
          </button>
        </span>
      ))}
      {adding ? (
        <input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onBlur={addTag}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addTag();
            } else if (e.key === "Escape") {
              setInput("");
              setAdding(false);
            }
          }}
          placeholder="tag..."
          className="h-6 w-16 rounded-md border border-ring bg-card px-1 text-[11px] focus:outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="rounded px-1 text-[11px] text-muted-foreground/60 hover:bg-muted hover:text-foreground cursor-pointer"
        >
          +tag
        </button>
      )}
    </div>
  );
}

function FilterToggle({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(next) => onChange(next === true)}
      />
      <label
        htmlFor={id}
        className="cursor-pointer text-[12px] leading-5 text-muted-foreground"
      >
        {label}
      </label>
    </div>
  );
}

export function LeadsTableView({ savedOnly = false }: { savedOnly?: boolean }) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const {
    workspaceId,
    selectedIds,
    toggleSelectId,
    setSelectedIds,
    clearSelectedIds,
    openDrawer,
    filters,
    setSearch,
    setTypeFilter,
    setPlatformFilter,
    setCountryFilter,
    setTagFilter,
    setMinScore,
    setMaxScore,
    setHasWhatsApp,
    setHasEmail,
    setDateFrom,
    setDateTo,
    setStatusFilter,
    setQualityOnly,
    setShowLowScore,
    setSort,
    setPage,
    applyFilters,
    resetFilters,
  } = useLeadsStore();

  const [addModalOpen, setAddModalOpen] = React.useState(false);
  const [columnsMenuOpen, setColumnsMenuOpen] = React.useState(false);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>(DEFAULT_VISIBILITY);
  const [columnOrder, setColumnOrder] =
    React.useState<ColumnOrderState>(DEFAULT_COLUMN_ORDER);
  const [bulkTagInput, setBulkTagInput] = React.useState("");
  const [bulkFollowUp, setBulkFollowUp] = React.useState("");
  const [saveViewName, setSaveViewName] = React.useState("");
  const [showSaveView, setShowSaveView] = React.useState(false);
  const [duplicateConflict, setDuplicateConflict] = React.useState<{
    leadId: string;
    duplicateId: string;
    duplicateName: string;
    patch: Record<string, unknown>;
  } | null>(null);

  const queryFilters = React.useMemo(
    () => ({ ...filters, workspaceId, savedOnly }),
    [filters, workspaceId, savedOnly]
  );

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["leads", queryFilters],
    queryFn: () => getLeadsPage(queryFilters),
  });

  const { data: savedViews = [] } = useQuery({
    queryKey: ["views", workspaceId],
    queryFn: () => getSavedViews(workspaceId),
  });

  const leads = React.useMemo(() => data?.leads ?? [], [data?.leads]);
  const total = data?.total ?? 0;
  const page = data?.page ?? 1;
  const totalPages = data?.totalPages ?? 1;

  // Automatically hide any optional column where every lead in the current list has an empty/null value
  const effectiveColumnVisibility = React.useMemo<VisibilityState>(() => {
    if (leads.length === 0) return columnVisibility;

    const hasAnyValue = (check: (l: Lead) => boolean) => leads.some(check);

    const autoHidden: VisibilityState = {};
    const fieldChecks: Record<string, (l: Lead) => boolean> = {
      city: (l) => Boolean(l.city?.trim() && l.city !== "Unknown"),
      country: (l) => Boolean(l.country?.trim() && l.country !== "Unknown"),
      email: (l) => Boolean(l.email?.trim()),
      whatsapp: (l) => Boolean(l.whatsapp?.trim()),
      instagram: (l) => Boolean(l.instagram?.trim()),
      website: (l) => Boolean(l.website?.trim()),
      sourceUrl: (l) => Boolean(l.sourceUrl?.trim()),
      followers: (l) => typeof l.followers === "number" && l.followers > 0,
      postsPerWeek: (l) => typeof l.postsPerWeek === "number" && l.postsPerWeek > 0,
      budgetSignal: (l) => Boolean(l.budgetSignal?.trim()),
      lastContactedAt: (l) => Boolean(l.lastContactedAt?.trim()),
      nextFollowUpAt: (l) => Boolean(l.nextFollowUpAt?.trim()),
      notes: (l) => Boolean(l.notes?.trim()),
      tags: (l) => Array.isArray(l.tags) && l.tags.length > 0,
    };

    for (const [colId, fn] of Object.entries(fieldChecks)) {
      if (!hasAnyValue(fn)) {
        autoHidden[colId] = false;
      }
    }

    return {
      ...columnVisibility,
      ...autoHidden,
    };
  }, [columnVisibility, leads]);

  const patchMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) =>
      updateLead(id, patch),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: ["leads", queryFilters] });
      const prev = queryClient.getQueryData(["leads", queryFilters]);
      queryClient.setQueryData(
        ["leads", queryFilters],
        (old: typeof data | undefined) => {
          if (!old) return old;
          return {
            ...old,
            leads: old.leads.map((l) =>
              l.id === id ? { ...l, ...(patch as Partial<Lead>) } : l
            ),
          };
        }
      );
      return { prev };
    },
    onSuccess: () => {
      setDuplicateConflict(null);
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      notify("Saved");
    },
    onError: (err, vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(["leads", queryFilters], ctx.prev);
      }
      if (err instanceof DuplicateLeadError) {
        setDuplicateConflict({
          leadId: vars.id,
          duplicateId: err.duplicate.id,
          duplicateName: err.duplicate.name,
          patch: vars.patch,
        });
      } else {
        notify(err instanceof Error ? err.message : "Update failed", "error");
      }
    },
  });

  const bulkMutation = useMutation({
    mutationFn: bulkLeadsAction,
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      clearSelectedIds();
      notify(
        vars.action === "delete"
          ? `Deleted ${res.affected} leads`
          : `Updated ${res.affected} leads`
      );
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : "Bulk action failed", "error");
    },
  });

  const saveViewMutation = useMutation({
    mutationFn: () =>
      createSavedView({
        workspaceId,
        name: saveViewName.trim(),
        filters,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["views", workspaceId] });
      setSaveViewName("");
      setShowSaveView(false);
      notify("View saved");
    },
  });

  const deleteViewMutation = useMutation({
    mutationFn: deleteSavedView,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["views", workspaceId] });
      notify("View deleted");
    },
  });

  const inlineSave = React.useCallback(
    (id: string, patch: Record<string, unknown>) => {
      patchMutation.mutate({ id, patch });
    },
    [patchMutation]
  );

  const allVisibleSelected =
    leads.length > 0 && leads.every((l) => selectedIds.includes(l.id));

  const advancedFilterCount = React.useMemo(() => {
    const f = filters;
    let count = 0;
    if (f.niche?.trim()) count++;
    if (f.location?.trim()) count++;
    if (f.country && f.country !== "all") count++;
    if (f.companySize && f.companySize !== "all") count++;
    if (f.emailStatus && f.emailStatus !== "all") count++;
    if (f.qualificationCategory && f.qualificationCategory !== "all") count++;
    if (f.keywords?.trim()) count++;
    if (f.tag?.trim()) count++;
    if (f.minScore) count++;
    if (f.maxScore) count++;
    if (f.dateFrom) count++;
    if (f.dateTo) count++;
    if (f.hasEmail) count++;
    if (f.hasWhatsApp) count++;
    if (f.qualityOnly) count++;
    if (f.showLowScore === false) count++;
    if (FEATURE_AUTOPILOT && f.freshToday) count++;
    return count;
  }, [filters]);

  const hasAnyFilters = Boolean(
    filters.search?.trim() ||
      filters.status !== "all" ||
      filters.platform !== "all" ||
      filters.type !== "all" ||
      advancedFilterCount > 0
  );

  const columns = React.useMemo(
    () => [
      columnHelper.display({
        id: "select",
        size: 36,
        header: () => (
          <Checkbox
            aria-label="Select all rows"
            checked={allVisibleSelected}
            onCheckedChange={(next) =>
              next === true
                ? setSelectedIds(leads.map((l) => l.id))
                : clearSelectedIds()
            }
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={`Select ${row.original.name}`}
            checked={selectedIds.includes(row.original.id)}
            onClick={(e) => e.stopPropagation()}
            onCheckedChange={() => toggleSelectId(row.original.id)}
          />
        ),
      }),
      columnHelper.accessor("name", {
        header: "Name",
        size: 260,
        cell: ({ row }) => {
          const l = row.original;
          return (
            <div className="flex w-full min-w-0 items-center gap-1.5 overflow-hidden">
              {l.sourceUrl && l.hiringSignal && (
                <span title="Verified source with hiring signal">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                </span>
              )}
              <InlineTextCell
                value={l.name}
                onSave={(v) => v.trim() && inlineSave(l.id, { name: v.trim() })}
              />
            </div>
          );
        },
      }),
      columnHelper.accessor("sourcePlatform", {
        header: "Source",
        size: 90,
        cell: ({ getValue }) => {
          const p = getValue();
          return (
            <span className="text-[12px] text-muted-foreground">
              {p ? PLATFORM_LABELS[p] || p : "Manual"}
            </span>
          );
        },
      }),
      columnHelper.accessor("type", {
        header: "Type",
        size: 120,
        cell: ({ row }) => (
          <span className="relative inline-flex max-w-full items-center">
            <select
              aria-label="Lead type"
              value={row.original.type}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) =>
                inlineSave(row.original.id, { type: e.target.value as LeadType })
              }
              className="h-7 w-full appearance-none rounded-md border border-transparent bg-transparent pl-1.5 pr-5 text-[12px] text-foreground transition-colors hover:border-border hover:bg-muted focus:border-ring focus:outline-none"
            >
              {Object.entries(LEAD_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1 h-3 w-3 text-muted-foreground/60" />
          </span>
        ),
      }),
      columnHelper.accessor("niche", {
        header: "Industry",
        size: 150,
        cell: ({ row }) => (
          <InlineTextCell
            value={row.original.niche || ""}
            placeholder="Add industry"
            onSave={(value) => inlineSave(row.original.id, { niche: value.trim() })}
          />
        ),
      }),
      columnHelper.accessor("country", {
        header: "Country",
        size: 120,
        cell: ({ row }) => (
          <InlineTextCell
            value={row.original.country || ""}
            onSave={(v) => inlineSave(row.original.id, { country: v.trim() || "Unknown" })}
          />
        ),
      }),
      columnHelper.accessor("city", {
        header: "City",
        size: 110,
        cell: ({ row }) => (
          <InlineTextCell
            value={row.original.city || ""}
            onSave={(v) => inlineSave(row.original.id, { city: v.trim() })}
          />
        ),
      }),
      columnHelper.accessor("score", {
        header: "Score",
        size: 68,
        cell: ({ getValue }) => <ScoreBadge score={getValue()} />,
      }),
      columnHelper.accessor("qualificationCategory", {
        header: "Qualification",
        size: 120,
        cell: ({ getValue }) => {
          const category = getValue();
          return category ? (
            <Badge
              variant={category === "hot" ? "brand" : "secondary"}
              className="px-1.5 py-0 text-[10px] capitalize"
            >
              {category}
            </Badge>
          ) : (
            <span className="text-[12px] text-muted-foreground">Not scored</span>
          );
        },
      }),
      columnHelper.accessor("status", {
        header: "Status",
        size: 140,
        cell: ({ row }) => {
          const st = row.original.status;
          const dot = STATUS_DOT_COLORS[st] || "bg-gray-400";
          return (
            <div
              className="relative inline-flex max-w-full items-center gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dot)} />
              <span className="relative inline-flex items-center">
                <select
                  aria-label="Lead status"
                  value={st}
                  onChange={(e) =>
                    inlineSave(row.original.id, {
                      status: e.target.value as LeadStatus,
                    })
                  }
                  className="h-7 appearance-none rounded-md border border-transparent bg-transparent pl-0.5 pr-5 text-[12px] font-medium text-foreground transition-colors hover:border-border hover:bg-muted focus:border-ring focus:outline-none"
                >
                  {ALL_LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {LEAD_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-1 h-3 w-3 text-muted-foreground/60" />
              </span>
            </div>
          );
        },
      }),
      columnHelper.accessor("email", {
        header: "Email",
        size: 250,
        cell: ({ row }) => {
          const ev = row.original.emailVerification;
          const badgeVariant =
            ev?.status === "verified"
              ? "success"
              : ev?.status === "risky"
              ? "warning"
              : ev?.status === "invalid"
              ? "danger"
              : null;
          const badgeLabel =
            ev?.status === "verified"
              ? "Verified"
              : ev?.status === "risky"
              ? ev.isRoleAddress
                ? "Role"
                : "Risky"
              : ev?.status === "invalid"
              ? "Invalid"
              : "";
          return (
            <div className="flex min-w-0 items-center gap-1.5">
              <InlineTextCell
                value={row.original.email || ""}
                placeholder="Add email"
                onSave={(v) => inlineSave(row.original.id, { email: v.trim() })}
              />
              {badgeLabel && badgeVariant && (
                <Badge
                  variant={badgeVariant}
                  title={`MX: ${ev?.mxValid === true ? "valid" : ev?.mxValid === false ? "missing" : "unknown"}${ev?.isRoleAddress ? " · Role address" : ""}${ev?.isDisposable ? " · Disposable" : ""}`}
                  className="shrink-0 px-1 py-0 text-[10px]"
                >
                  {badgeLabel}
                </Badge>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor("whyThisLead", {
        header: "Why matched",
        size: 200,
        cell: ({ row }) => (
          <span
            title={row.original.whyThisLead}
            className="block max-w-full truncate text-[12px] text-muted-foreground"
          >
            {row.original.whyThisLead || "—"}
          </span>
        ),
      }),
      columnHelper.accessor("whatsapp", {
        header: "WhatsApp",
        size: 130,
        cell: ({ row }) => (
          <InlineTextCell
            value={row.original.whatsapp || ""}
            placeholder="Add phone"
            onSave={(v) => inlineSave(row.original.id, { whatsapp: v.trim() })}
          />
        ),
      }),
      columnHelper.accessor("instagram", {
        header: "Instagram",
        size: 130,
        cell: ({ row }) => {
          const ig = row.original.instagram || "";
          return (
            <div className="flex items-center gap-1">
              <InlineTextCell
                value={ig.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "@")}
                placeholder="@handle"
                onSave={(v) =>
                  inlineSave(row.original.id, { instagram: v.trim() })
                }
              />
            </div>
          );
        },
      }),
      columnHelper.accessor("website", {
        header: "Website",
        size: 150,
        cell: ({ row }) => (
          <InlineTextCell
            value={row.original.website || ""}
            placeholder="https://..."
            onSave={(v) => inlineSave(row.original.id, { website: v.trim() })}
          />
        ),
      }),
      columnHelper.accessor("sourceUrl", {
        header: "Source link",
        size: 95,
        cell: ({ getValue }) => {
          const url = getValue();
          if (!url) return <span className="text-[12px] text-muted-foreground/50">—</span>;
          return (
            <a
              href={buildExternalUrl(url)}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-brand hover:underline"
            >
              Source
              <ExternalLink className="h-3 w-3" />
            </a>
          );
        },
      }),
      columnHelper.accessor("followers", {
        header: "Followers",
        size: 90,
        cell: ({ getValue }) => (
          <span className="text-[12px] tabular-nums text-muted-foreground">
            {formatFollowers(getValue())}
          </span>
        ),
      }),
      columnHelper.accessor("postsPerWeek", {
        header: "Posts/week",
        size: 85,
        cell: ({ row }) => (
          <InlineTextCell
            type="number"
            value={
              row.original.postsPerWeek !== undefined
                ? String(row.original.postsPerWeek)
                : ""
            }
            onSave={(v) =>
              inlineSave(row.original.id, {
                postsPerWeek: v ? Number(v) : null,
              })
            }
          />
        ),
      }),
      columnHelper.accessor("budgetSignal", {
        header: "Budget",
        size: 100,
        cell: ({ row }) => (
          <InlineTextCell
            value={row.original.budgetSignal || ""}
            onSave={(v) =>
              inlineSave(row.original.id, { budgetSignal: v.trim() })
            }
          />
        ),
      }),
      columnHelper.accessor("lastContactedAt", {
        header: "Last contacted",
        size: 110,
        cell: ({ getValue }) => {
          const v = getValue();
          return (
            <span className="text-[12px] tabular-nums text-muted-foreground">
              {v ? v.slice(0, 10) : "—"}
            </span>
          );
        },
      }),
      columnHelper.accessor("nextFollowUpAt", {
        header: "Next follow-up",
        size: 125,
        cell: ({ row }) => (
          <InlineTextCell
            type="date"
            value={row.original.nextFollowUpAt?.slice(0, 10) || ""}
            onSave={(v) =>
              inlineSave(row.original.id, { nextFollowUpAt: v || null })
            }
          />
        ),
      }),
      columnHelper.accessor("notes", {
        header: "Owner notes",
        size: 180,
        cell: ({ row }) => (
          <InlineTextCell
            value={row.original.notes || ""}
            placeholder="Add note"
            onSave={(v) => inlineSave(row.original.id, { notes: v })}
          />
        ),
      }),
      columnHelper.accessor("tags", {
        header: "Tags",
        size: 160,
        cell: ({ row }) => (
          <InlineTagsCell
            tags={row.original.tags ?? []}
            onSave={(next) => inlineSave(row.original.id, { tags: next })}
          />
        ),
      }),
      ...(FEATURE_HOOKS
        ? [
            columnHelper.accessor("hookContext", {
              header: "Hook",
              size: 70,
              cell: ({ row }) => {
                const ctx = row.original.hookContext;
                const hasSpecific =
                  Boolean(ctx) &&
                  ctx!.sourceType !== "generic" &&
                  Boolean(ctx!.basedOn);
                return (
                  <span
                    title={
                      hasSpecific
                        ? `Hook: ${ctx!.basedOn}`
                        : "No specific hook context"
                    }
                    className="inline-flex items-center justify-center"
                  >
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        hasSpecific
                          ? "bg-emerald-500"
                          : "bg-muted-foreground/30"
                      )}
                    />
                  </span>
                );
              },
            }),
          ]
        : []),
      columnHelper.accessor("createdAt", {
        header: "Added",
        size: 95,
        cell: ({ getValue }) => (
          <span className="text-[12px] tabular-nums text-muted-foreground">
            {getValue().slice(0, 10)}
          </span>
        ),
      }),
    ],
    [allVisibleSelected, clearSelectedIds, inlineSave, leads, selectedIds, setSelectedIds, toggleSelectId]
  );

  const table = useReactTable({
    data: leads,
    columns,
    state: {
      columnVisibility: effectiveColumnVisibility,
      columnOrder,
    },
    columnResizeMode: "onChange",
    onColumnVisibilityChange: setColumnVisibility,
    onColumnOrderChange: setColumnOrder,
    getCoreRowModel: getCoreRowModel(),
  });

  const tableMinWidth = React.useMemo(
    () =>
      table
        .getVisibleLeafColumns()
        .reduce((sum, column) => sum + column.getSize(), 0),
    [table, effectiveColumnVisibility]
  );

  const handleExportCsv = async () => {
    try {
      const targetIds =
        selectedIds.length > 0 ? selectedIds : leads.map((l) => l.id);
      const csv = await exportLeadsCsv(targetIds);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "nicheleads-export.csv";
      a.click();
      URL.revokeObjectURL(url);
      notify(`Exported ${targetIds.length} leads`);
    } catch {
      notify("Export failed", "error");
    }
  };

  const moveColumn = (colId: string, dir: -1 | 1) => {
    setColumnOrder((prev) => {
      const idx = prev.indexOf(colId);
      if (idx === -1) return prev;
      const target = idx + dir;
      if (target < 1 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleRowKeyDown = (
    e: React.KeyboardEvent<HTMLTableRowElement>,
    id: string
  ) => {
    if (e.key === "Enter") {
      e.preventDefault();
      openDrawer(id);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
    }
  };

  return (
    <div className="space-y-3">
      {/* Saved views */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          <Bookmark className="h-3 w-3" strokeWidth={1.8} />
          Views
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={resetFilters}
            className={cn(
              "inline-flex h-7 items-center rounded-md border px-2.5 text-[11.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer",
              !hasAnyFilters
                ? "border-foreground/15 bg-foreground text-background"
                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            All leads
          </button>
          {savedViews.map((v: SavedView) => (
            <span
              key={v.id}
              className="inline-flex h-7 items-center overflow-hidden rounded-md border border-border bg-card text-[11.5px]"
            >
              <button
                type="button"
                onClick={() => applyFilters(v.filters)}
                className="inline-flex h-full items-center px-2.5 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              >
                {v.name}
              </button>
              <button
                type="button"
                aria-label={`Delete view ${v.name}`}
                onClick={() => deleteViewMutation.mutate(v.id)}
                className="inline-flex h-full items-center border-l border-border px-1.5 text-muted-foreground/60 transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {showSaveView ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (saveViewName.trim()) saveViewMutation.mutate();
              }}
              className="inline-flex items-center gap-1"
            >
              <Input
                value={saveViewName}
                onChange={(e) => setSaveViewName(e.target.value)}
                placeholder="View name..."
                aria-label="New view name"
                className="h-7 w-36 text-[12px]"
                autoFocus
              />
              <Button
                type="submit"
                size="xs"
                disabled={!saveViewName.trim() || saveViewMutation.isPending}
              >
                Save
              </Button>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label="Cancel saving view"
                onClick={() => setShowSaveView(false)}
              >
                <X className="h-3 w-3" />
              </Button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowSaveView(true)}
              className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <Plus className="h-3 w-3" strokeWidth={2} />
              Save current view
            </button>
          )}
        </div>
      </div>

      {/* Search & filters */}
      <div className="rounded-xl border border-border bg-card shadow-card">
        <div className="flex flex-wrap items-center gap-2 p-2.5">
          <div className="relative min-w-[190px] flex-1 sm:max-w-[300px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.8}
            />
            <Input
              aria-label="Search leads"
              value={filters.search ?? ""}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, niche..."
              className="h-8 pl-8 pr-8 text-[12.5px]"
            />
            {filters.search ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-1.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            ) : null}
          </div>

          <Select
            aria-label="Filter by status"
            value={filters.status ?? "all"}
            onChange={(e) =>
              setStatusFilter(e.target.value as LeadStatus | "all")
            }
            className="h-8 w-auto min-w-[124px] text-[12.5px]"
          >
            <option value="all">All statuses</option>
            {ALL_LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LEAD_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by source"
            value={filters.platform ?? "all"}
            onChange={(e) =>
              setPlatformFilter(e.target.value as LeadPlatform | "all")
            }
            className="h-8 w-auto min-w-[118px] text-[12.5px]"
          >
            <option value="all">All sources</option>
            {(
              [
                "linkedin",
                "youtube",
                "reddit",
                "google_cse",
                "exa",
                "tavily",
                "instagram",
                "google_places",
                "manual",
                "csv_import",
              ] as LeadPlatform[]
            ).map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABELS[p]}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by type"
            value={filters.type ?? "all"}
            onChange={(e) => setTypeFilter(e.target.value as LeadType | "all")}
            className="h-8 w-auto min-w-[112px] text-[12.5px]"
          >
            <option value="all">All types</option>
            {Object.entries(LEAD_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>

          <Button
            variant={filtersOpen ? "secondary" : "outline"}
            size="sm"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="advanced-lead-filters"
            className="gap-1.5"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.8} />
            Filters
            {advancedFilterCount > 0 ? (
              <Badge
                variant="brand"
                className="px-1 py-0 text-[10px] tabular-nums"
              >
                {advancedFilterCount}
              </Badge>
            ) : null}
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 text-muted-foreground transition-transform",
                filtersOpen && "rotate-180"
              )}
              strokeWidth={1.8}
            />
          </Button>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <Popover open={columnsMenuOpen} onOpenChange={setColumnsMenuOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Choose visible columns"
                >
                  <Columns3 className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span className="hidden lg:inline">Columns</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-0">
                <div className="flex items-center justify-between border-b border-border px-3 py-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    Columns
                  </span>
                  <button
                    type="button"
                    onClick={() => setColumnsMenuOpen(false)}
                    className="text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                  >
                    Done
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto p-1.5 scrollbar-thin">
                  {columnOrder
                    .filter((id) => id !== "select")
                    .map((colId) => {
                      const col = table.getColumn(colId);
                      if (!col) return null;
                      const index = columnOrder.indexOf(colId);
                      return (
                        <div
                          key={colId}
                          className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-muted/60"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Checkbox
                              id={`column-${colId}`}
                              checked={col.getIsVisible()}
                              onCheckedChange={(next) =>
                                col.toggleVisibility(next === true)
                              }
                            />
                            <label
                              htmlFor={`column-${colId}`}
                              className="cursor-pointer truncate text-[12.5px] text-foreground"
                            >
                              {COLUMN_LABELS[colId] || colId}
                            </label>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`Move ${COLUMN_LABELS[colId] || colId} up`}
                              onClick={() => moveColumn(colId, -1)}
                              disabled={index <= 1}
                              className="text-muted-foreground"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`Move ${COLUMN_LABELS[colId] || colId} down`}
                              onClick={() => moveColumn(colId, 1)}
                              disabled={index >= columnOrder.length - 1}
                              className="text-muted-foreground"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </PopoverContent>
            </Popover>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={leads.length === 0}
              aria-label="Export CSV"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden lg:inline">Export</span>
            </Button>

            <Button size="sm" onClick={() => setAddModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Add lead
            </Button>
          </div>
        </div>

        {filtersOpen ? (
          <div
            id="advanced-lead-filters"
            className="border-t border-border bg-muted/30 px-3 py-3"
          >
            <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="filter-niche">Niche</Label>
                <Input
                  id="filter-niche"
                  value={filters.niche ?? ""}
                  onChange={(e) =>
                    applyFilters({ ...filters, niche: e.target.value, page: 1 })
                  }
                  placeholder="e.g. fitness coaching"
                  className="h-8 text-[12px]"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-location">Location</Label>
                <Input
                  id="filter-location"
                  value={filters.location ?? ""}
                  onChange={(e) =>
                    applyFilters({
                      ...filters,
                      location: e.target.value,
                      page: 1,
                    })
                  }
                  placeholder="City or region"
                  className="h-8 text-[12px]"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-country">Country</Label>
                <Input
                  id="filter-country"
                  value={filters.country === "all" ? "" : filters.country ?? ""}
                  onChange={(e) =>
                    setCountryFilter(e.target.value || "all")
                  }
                  placeholder="Any country"
                  className="h-8 text-[12px]"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-company-size">Company size</Label>
                <Select
                  id="filter-company-size"
                  value={filters.companySize ?? "all"}
                  onChange={(e) =>
                    applyFilters({
                      ...filters,
                      companySize: e.target.value as Lead["companySize"] | "all",
                      page: 1,
                    })
                  }
                  className="h-8 text-[12px]"
                >
                  <option value="all">Any size</option>
                  <option value="solo">Solo (&lt;5K)</option>
                  <option value="small">Small (5K–50K)</option>
                  <option value="medium">Medium (50K–250K)</option>
                  <option value="large">Large (250K+)</option>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-email-status">Email quality</Label>
                <Select
                  id="filter-email-status"
                  value={filters.emailStatus ?? "all"}
                  onChange={(e) =>
                    applyFilters({
                      ...filters,
                      emailStatus: e.target.value as
                        | "all"
                        | "verified"
                        | "risky"
                        | "invalid",
                      page: 1,
                    })
                  }
                  className="h-8 text-[12px]"
                >
                  <option value="all">Any email</option>
                  <option value="verified">Verified MX</option>
                  <option value="risky">Role / risky</option>
                  <option value="invalid">Invalid</option>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-qualification">Lead qualification</Label>
                <Select
                  id="filter-qualification"
                  value={filters.qualificationCategory ?? "all"}
                  onChange={(e) =>
                    applyFilters({
                      ...filters,
                      qualificationCategory: e.target.value as
                        | "all"
                        | "hot"
                        | "warm"
                        | "cold",
                      page: 1,
                    })
                  }
                  className="h-8 text-[12px]"
                >
                  <option value="all">Any qualification</option>
                  <option value="hot">Hot</option>
                  <option value="warm">Warm</option>
                  <option value="cold">Cold</option>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-keywords">Keywords</Label>
                <Input
                  id="filter-keywords"
                  value={filters.keywords ?? ""}
                  onChange={(e) =>
                    applyFilters({
                      ...filters,
                      keywords: e.target.value,
                      page: 1,
                    })
                  }
                  placeholder="Any keyword"
                  className="h-8 text-[12px]"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-tag">Tag</Label>
                <Input
                  id="filter-tag"
                  value={filters.tag ?? ""}
                  onChange={(e) => setTagFilter(e.target.value)}
                  placeholder="Any tag"
                  className="h-8 text-[12px]"
                />
              </div>

              <div className="space-y-1">
                <Label>Score range</Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    aria-label="Minimum score"
                    value={filters.minScore || ""}
                    onChange={(e) =>
                      setMinScore(Number(e.target.value) || 0)
                    }
                    placeholder="Min"
                    min={0}
                    max={100}
                    className="h-8 text-[12px]"
                  />
                  <span className="text-[11px] text-muted-foreground">–</span>
                  <Input
                    type="number"
                    aria-label="Maximum score"
                    value={filters.maxScore || ""}
                    onChange={(e) =>
                      setMaxScore(Number(e.target.value) || 0)
                    }
                    placeholder="Max"
                    min={0}
                    max={100}
                    className="h-8 text-[12px]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-date-from">Added from</Label>
                <Input
                  id="filter-date-from"
                  type="date"
                  value={filters.dateFrom ?? ""}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-8 text-[12px]"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="filter-date-to">Added to</Label>
                <Input
                  id="filter-date-to"
                  type="date"
                  value={filters.dateTo ?? ""}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-8 text-[12px]"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <FilterToggle
                  id="filter-has-email"
                  label="Has email"
                  checked={Boolean(filters.hasEmail)}
                  onChange={setHasEmail}
                />
                <FilterToggle
                  id="filter-has-whatsapp"
                  label="Has WhatsApp"
                  checked={Boolean(filters.hasWhatsApp)}
                  onChange={setHasWhatsApp}
                />
                <FilterToggle
                  id="filter-quality"
                  label="Contact + source required"
                  checked={Boolean(filters.qualityOnly)}
                  onChange={setQualityOnly}
                />
                <FilterToggle
                  id="filter-low-score"
                  label="Show low-score (<50)"
                  checked={Boolean(filters.showLowScore)}
                  onChange={setShowLowScore}
                />
                {FEATURE_AUTOPILOT ? (
                  <FilterToggle
                    id="filter-fresh-today"
                    label="Fresh today"
                    checked={Boolean(filters.freshToday)}
                    onChange={(next) =>
                      applyFilters({ ...filters, freshToday: next })
                    }
                  />
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={resetFilters}
                  disabled={!hasAnyFilters}
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.8} />
                  Reset all
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => setFiltersOpen(false)}
                >
                  Done
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Duplicate conflict from inline edit */}
      {duplicateConflict ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <span>
            Possible duplicate:{" "}
            <strong className="font-semibold">
              {duplicateConflict.duplicateName}
            </strong>
          </span>
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="xs"
              onClick={() =>
                patchMutation.mutate({
                  id: duplicateConflict.leadId,
                  patch: {
                    ...duplicateConflict.patch,
                    mergeIntoId: duplicateConflict.duplicateId,
                  },
                })
              }
            >
              Merge
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() =>
                patchMutation.mutate({
                  id: duplicateConflict.leadId,
                  patch: { ...duplicateConflict.patch, force: true },
                })
              }
            >
              Keep separate
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setDuplicateConflict(null)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {/* Bulk actions */}
      {selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand/25 bg-brand-soft/60 px-3 py-2 shadow-card">
          <span className="text-[12px] font-semibold tabular-nums text-brand">
            {selectedIds.length} selected
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={clearSelectedIds}
            className="text-brand hover:bg-brand/10 hover:text-brand"
          >
            Clear
          </Button>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <Select
              aria-label="Bulk status change"
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                bulkMutation.mutate({
                  ids: selectedIds,
                  action: "status",
                  status: e.target.value as LeadStatus,
                });
                e.target.value = "";
              }}
              className="h-7 w-auto min-w-[130px] text-[12px]"
            >
              <option value="" disabled>
                Set status...
              </option>
              {ALL_LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {LEAD_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!bulkTagInput.trim()) return;
                bulkMutation.mutate({
                  ids: selectedIds,
                  action: "add_tag",
                  tag: bulkTagInput.trim(),
                });
                setBulkTagInput("");
              }}
              className="inline-flex items-center gap-1"
            >
              <Input
                value={bulkTagInput}
                onChange={(e) => setBulkTagInput(e.target.value)}
                placeholder="Add tag..."
                aria-label="Tag to add"
                className="h-7 w-28 text-[12px]"
              />
              <Button type="submit" size="xs" variant="outline">
                Tag
              </Button>
            </form>

            <div className="inline-flex items-center gap-1">
              <Input
                type="date"
                aria-label="Follow-up date"
                value={bulkFollowUp}
                onChange={(e) => setBulkFollowUp(e.target.value)}
                className="h-7 w-[138px] text-[12px]"
              />
              <Button
                size="xs"
                variant="outline"
                disabled={!bulkFollowUp}
                onClick={() =>
                  bulkMutation.mutate({
                    ids: selectedIds,
                    action: "follow_up",
                    nextFollowUpAt: bulkFollowUp,
                  })
                }
              >
                Set follow-up
              </Button>
            </div>

            <Button
              size="xs"
              variant="outline"
              onClick={handleExportCsv}
              disabled={bulkMutation.isPending}
            >
              Export
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() =>
                bulkMutation.mutate({ ids: selectedIds, action: "delete" })
              }
              disabled={bulkMutation.isPending}
            >
              <Trash2 className="h-3 w-3" strokeWidth={1.8} />
              Delete
            </Button>
          </div>
        </div>
      ) : null}

      {/* Table */}
      {isLoading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <div className="flex h-9 items-center gap-6 border-b border-border bg-muted/40 px-3">
            <Skeleton className="h-2.5 w-4" />
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-2.5 w-14" />
            <Skeleton className="h-2.5 w-10" />
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-2.5 w-16" />
          </div>
          <div className="divide-y divide-border/60">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex h-11 items-center gap-6 px-3">
                <Skeleton className="h-3.5 w-3.5 rounded" />
                <Skeleton className="h-3.5 w-44" />
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-3.5 w-10" />
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            ))}
          </div>
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card px-6 py-12 text-center shadow-card">
          <p className="text-[13.5px] font-medium text-foreground">
            Could not load leads
          </p>
          <p className="text-[12.5px] text-muted-foreground">
            Check your connection and try again.
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} />
            Retry
          </Button>
        </div>
      ) : leads.length === 0 ? (
        <EmptyState
          icon={Users}
          title={hasAnyFilters ? "No leads match these filters" : "No leads yet"}
          description={
            hasAnyFilters
              ? "Remove a filter or widen the search to see more results."
              : "Run a search to discover prospects, or add a lead manually."
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hasAnyFilters ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} />
                  Reset filters
                </Button>
              ) : null}
              <Button size="sm" asChild>
                <Link href="/search">
                  <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
                  Find leads
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAddModalOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
                Add lead
              </Button>
            </div>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <div className="max-h-[calc(100dvh-20rem)] min-h-[160px] overflow-auto scrollbar-thin">
            <table
              className="leads-table w-full table-fixed border-collapse text-left"
              style={{ minWidth: tableMinWidth }}
            >
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => {
                      const colId = header.column.id;
                      const canSort = colId !== "select";
                      const isSorted = filters.sortBy === colId;
                      const colSize = header.getSize();
                      return (
                        <th
                          key={colId}
                          style={{ width: colSize, minWidth: colSize }}
                          className={cn(
                            "relative select-none whitespace-nowrap px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted-foreground",
                            colId === "select" && "pl-3 pr-0"
                          )}
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={() => setSort(colId)}
                              className={cn(
                                "group/sort inline-flex items-center gap-1 rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer",
                                isSorted && "text-foreground"
                              )}
                            >
                              {flexRender(
                                header.column.columnDef.header,
                                header.getContext()
                              )}
                              {isSorted ? (
                                filters.sortDir === "asc" ? (
                                  <ArrowUp className="h-3 w-3" strokeWidth={2} />
                                ) : (
                                  <ArrowDown
                                    className="h-3 w-3"
                                    strokeWidth={2}
                                  />
                                )
                              ) : (
                                <ArrowUpDown className="h-3 w-3 opacity-0 transition-opacity group-hover/sort:opacity-50" />
                              )}
                            </button>
                          ) : (
                            flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )
                          )}
                          <div
                            onMouseDown={header.getResizeHandler()}
                            onTouchStart={header.getResizeHandler()}
                            className="absolute right-0 top-0 h-full w-px cursor-col-resize touch-none bg-transparent transition-colors hover:bg-brand/50 active:bg-brand"
                          />
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    tabIndex={0}
                    data-selected={row.getIsSelected()}
                    onClick={() => openDrawer(row.original.id)}
                    onKeyDown={(e) => handleRowKeyDown(e, row.original.id)}
                    className={cn(
                      "h-11 cursor-pointer border-b border-border/60 transition-colors last:border-b-0 hover:bg-muted/40 focus-visible:bg-muted/50 focus-visible:outline-none",
                      row.getIsSelected() &&
                        "bg-brand-soft/40 hover:bg-brand-soft/60"
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const colSize = cell.column.getSize();
                      const isNumeric =
                        cell.column.id === "score" ||
                        cell.column.id === "followers" ||
                        cell.column.id === "postsPerWeek";
                      return (
                        <td
                          key={cell.id}
                          style={{ width: colSize, minWidth: colSize }}
                          className={cn(
                            "px-3 py-1.5 align-middle",
                            isNumeric && "text-right tabular-nums"
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-3 py-2">
            <span className="text-[11.5px] tabular-nums text-muted-foreground">
              Showing{" "}
              <span className="font-medium text-foreground">
                {(page - 1) * (filters.pageSize ?? 50) + 1}
              </span>
              –
              <span className="font-medium text-foreground">
                {Math.min(page * (filters.pageSize ?? 50), total)}
              </span>{" "}
              of <span className="font-medium text-foreground">{total}</span>
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.8} />
              </Button>
              <span className="px-1.5 text-[11.5px] tabular-nums text-muted-foreground">
                Page{" "}
                <span className="font-medium text-foreground">{page}</span> of{" "}
                {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Next page"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.8} />
              </Button>
            </div>
          </div>
        </div>
      )}

      <LeadDetailDrawer />
      <AddLeadModal open={addModalOpen} onClose={() => setAddModalOpen(false)} />
    </div>
  );
}
