"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Loader2, Play, Trash2 } from "lucide-react";
import {
  deleteSavedSearch,
  getSavedSearches,
  getSmtpStatus,
  runSavedSearchNow,
  updateSavedSearch,
} from "@/lib/api";
import { FEATURE_AUTOPILOT } from "@/lib/config";
import { formatRelativeTime } from "@/lib/lead-display";
import { useLeadsStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { AutopilotRun, SavedSearch } from "@/types/lead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/providers";

export default function AutopilotPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { workspaceId } = useLeadsStore();

  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(new Set());
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editDraft, setEditDraft] = React.useState<{
    name: string;
    schedule: "off" | "daily" | "weekly";
    runAtHour: string;
    minScore: string;
    digestEmail: string;
  }>({
    name: "",
    schedule: "daily",
    runAtHour: "7",
    minScore: "75",
    digestEmail: "",
  });
  const [runningId, setRunningId] = React.useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["saved-searches", workspaceId],
    queryFn: () => getSavedSearches(workspaceId),
    enabled: FEATURE_AUTOPILOT,
  });

  const { data: smtpStatus } = useQuery({
    queryKey: ["smtp-status", workspaceId],
    queryFn: () => getSmtpStatus(workspaceId),
    enabled: FEATURE_AUTOPILOT,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      updateSavedSearch(id, { active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-searches"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to update search",
        "error"
      );
    },
  });

  const saveEditMutation = useMutation({
    mutationFn: (id: string) =>
      updateSavedSearch(id, {
        name: editDraft.name.trim(),
        schedule: editDraft.schedule,
        runAtHour: Math.max(0, Math.min(23, Number(editDraft.runAtHour) || 7)),
        minScore: Math.max(0, Math.min(100, Number(editDraft.minScore) || 75)),
        digestEmail: editDraft.digestEmail.trim(),
      }),
    onSuccess: () => {
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ["saved-searches"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      notify("Saved search updated");
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to update saved search",
        "error"
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSavedSearch(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-searches"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      notify("Saved search deleted");
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to delete saved search",
        "error"
      );
    },
  });

  const handleRunNow = async (id: string) => {
    setRunningId(id);
    try {
      const run = await runSavedSearchNow(id);
      queryClient.invalidateQueries({ queryKey: ["saved-searches"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      setExpandedIds((prev) => new Set(prev).add(id));
      notify(
        `Run finished: ${run.newLeadIds.length} new leads, ${run.duplicatesSkipped} duplicates skipped`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Run failed", "error");
    } finally {
      setRunningId(null);
    }
  };

  if (!FEATURE_AUTOPILOT) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h1 className="text-lg font-semibold">Autopilot</h1>
        <p className="text-sm text-muted-foreground">
          Autopilot recurring searches are currently disabled.
        </p>
      </div>
    );
  }

  const savedSearches = data?.savedSearches ?? [];
  const runsBySearchId = new Map<string, AutopilotRun[]>();
  for (const run of data?.runs ?? []) {
    const list = runsBySearchId.get(run.savedSearchId) ?? [];
    list.push(run);
    runsBySearchId.set(run.savedSearchId, list);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 min-w-0">
      <PageHeader
        title="Autopilot"
        description="Recurring searches that add qualified leads to your CRM and send morning email digests."
        actions={
          <Button size="sm" asChild>
            <Link href="/search">New search</Link>
          </Button>
        }
      />

      {smtpStatus && !smtpStatus.configured && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <span>Email digest off: configure SMTP in Settings</span>
          <Link
            href="/settings"
            className="font-medium text-brand hover:underline"
          >
            Open Settings
          </Link>
        </div>
      )}

      {isError && (
        <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground">
          <span>Could not load saved searches.</span>
          <button
            type="button"
            onClick={() => refetch()}
            className="text-sm font-medium text-brand hover:underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      ) : savedSearches.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
          No saved searches yet. Run a search and click Save this search.
        </div>
      ) : (
        <ul className="space-y-4">
          {savedSearches.map((item: SavedSearch) => {
            const runs = runsBySearchId.get(item.id) ?? [];
            const lastRun = runs[0];
            const isExpanded = expandedIds.has(item.id);
            const isEditing = editingId === item.id;
            const isRunning = runningId === item.id;

            return (
              <li
                key={item.id}
                className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-foreground">
                        {item.name}
                      </span>
                      <Badge
                        variant={item.active ? "success" : "outline"}
                        className="px-1.5 py-0 text-[10px] capitalize"
                      >
                        {item.active ? "Active" : "Paused"}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="px-1.5 py-0 text-[10px] capitalize"
                      >
                        {item.schedule}
                      </Badge>
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        Min score {item.minScore}
                      </span>
                    </div>
                    <p className="truncate text-[12px] text-muted-foreground">
                      {item.params.niche}
                      {item.digestEmail ? ` · ${item.digestEmail}` : ""}
                    </p>
                    <p className="text-[11.5px] text-muted-foreground">
                      Last run{" "}
                      {item.lastRunAt
                        ? formatRelativeTime(item.lastRunAt)
                        : "never"}
                      {lastRun ? ` · ${lastRun.newLeadIds.length} new` : ""}
                      {" · "}
                      Next{" "}
                      {item.active && item.nextRunAt
                        ? new Date(item.nextRunAt).toLocaleString()
                        : "off"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="mr-1 inline-flex items-center gap-2 text-[11.5px] text-muted-foreground cursor-pointer">
                      <Switch
                        checked={item.active}
                        onCheckedChange={(checked) =>
                          toggleMutation.mutate({
                            id: item.id,
                            active: checked,
                          })
                        }
                        aria-label={`Toggle ${item.name}`}
                      />
                      Active
                    </label>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isRunning}
                      onClick={() => handleRunNow(item.id)}
                    >
                      {isRunning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" strokeWidth={1.8} />
                      )}
                      {isRunning ? "Running..." : "Run now"}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (isEditing) {
                          setEditingId(null);
                        } else {
                          setEditingId(item.id);
                          setEditDraft({
                            name: item.name,
                            schedule: item.schedule,
                            runAtHour: String(item.runAtHour),
                            minScore: String(item.minScore),
                            digestEmail: item.digestEmail || "",
                          });
                        }
                      }}
                    >
                      Edit
                    </Button>

                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${item.name}`}
                      onClick={() => deleteMutation.mutate(item.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </Button>
                  </div>
                </div>

                {isEditing && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveEditMutation.mutate(item.id);
                    }}
                    className="grid grid-cols-1 gap-3 border-t border-border bg-muted/40 p-4 text-xs sm:grid-cols-5"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-muted-foreground mb-1">Name</label>
                      <Input
                        value={editDraft.name}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, name: e.target.value }))
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-muted-foreground mb-1">Schedule</label>
                      <select
                        value={editDraft.schedule}
                        onChange={(e) =>
                          setEditDraft((d) => ({
                            ...d,
                            schedule: e.target.value as
                              | "off"
                              | "daily"
                              | "weekly",
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-border bg-card px-2 text-sm"
                      >
                        <option value="off">Off</option>
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-muted-foreground mb-1">
                        Min score
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={editDraft.minScore}
                        onChange={(e) =>
                          setEditDraft((d) => ({
                            ...d,
                            minScore: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-muted-foreground mb-1">
                        Digest email
                      </label>
                      <Input
                        type="email"
                        value={editDraft.digestEmail}
                        onChange={(e) =>
                          setEditDraft((d) => ({
                            ...d,
                            digestEmail: e.target.value,
                          }))
                        }
                        placeholder="you@domain.com"
                      />
                    </div>
                    <div className="sm:col-span-5 flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={saveEditMutation.isPending}
                      >
                        Save
                      </Button>
                    </div>
                  </form>
                )}

                <div className="border-t border-border px-4 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      })
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>Run history ({runs.length})</span>
                  </button>

                  {isExpanded && (
                    <div className="mt-2 pb-2">
                      {runs.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No runs recorded yet.
                        </p>
                      ) : (
                        <ul className="divide-y divide-border text-xs">
                          {runs.slice(0, 5).map((run) => (
                            <li key={run.id} className="py-2 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-foreground">
                                  {new Date(run.startedAt).toLocaleString()} ·{" "}
                                  <span
                                    className={cn(
                                      run.status === "failed"
                                        ? "text-red-600 dark:text-red-400"
                                        : "text-muted-foreground "
                                    )}
                                  >
                                    {run.status}
                                  </span>
                                </span>
                                <span className="text-muted-foreground tabular-nums">
                                  {run.newLeadIds.length} new ·{" "}
                                  {run.duplicatesSkipped} duplicates skipped
                                  {run.digestStatus
                                    ? ` · digest: ${run.digestStatus}`
                                    : ""}
                                </span>
                              </div>
                              {run.perSource.length > 0 && (
                                <p className="text-muted-foreground">
                                  {run.perSource
                                    .map((s) =>
                                      s.error
                                        ? `${s.label}: ${s.found} (${s.error})`
                                        : `${s.label}: ${s.found}`
                                    )
                                    .join(" · ")}
                                </p>
                              )}
                              {run.error && (
                                <p className="text-red-600 dark:text-red-400">
                                  {run.error}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
