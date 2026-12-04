"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Compass,
  ExternalLink,
  Globe,
  Inbox,
  Instagram,
  Mail,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Repeat,
  Search,
  Send,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import {
  getOverview,
  getPendingLeads,
  updateLead,
  type OverviewData,
  type OverviewTopLead,
} from "@/lib/api";
import {
  formatRelativeTime,
  parseLeadDisplayName,
} from "@/lib/lead-display";
import { FEATURE_AUTOPILOT, FEATURE_REVIEW_BEFORE_SAVE } from "@/lib/config";
import { useLeadsStore } from "@/lib/store";
import {
  buildExternalUrl,
  buildInstagramUrl,
  buildWhatsAppUrl,
  cn,
  LEAD_STATUS_LABELS,
  PLATFORM_LABELS,
  STATUS_DOT_COLORS,
} from "@/lib/utils";
import type { LeadFilters } from "@/types/lead";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ScoreBadge } from "@/components/score-badge";
import { LeadDetailDrawer } from "@/components/lead-detail-drawer";
import { ClientAcquisitionTour } from "@/components/client-acquisition-tour";
import { useToast } from "@/components/providers";

export default function OverviewPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { workspaceId, openDrawer, applyFilters, openReviewModal } =
    useLeadsStore();
  const [tourOpen, setTourOpen] = React.useState(false);

  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery<OverviewData>({
    queryKey: ["overview", workspaceId],
    queryFn: () => getOverview(workspaceId),
    staleTime: 30_000,
  });

  const { data: pendingData } = useQuery({
    queryKey: ["pending-leads", workspaceId, "all"],
    queryFn: () => getPendingLeads(workspaceId),
    enabled: FEATURE_REVIEW_BEFORE_SAVE,
    staleTime: 15_000,
  });

  const pendingCount = pendingData?.total ?? 0;

  const refreshOverview = React.useCallback(async () => {
    const fresh = await getOverview(workspaceId, true);
    queryClient.setQueryData(["overview", workspaceId], fresh);
    queryClient.invalidateQueries({ queryKey: ["leads"] });
  }, [queryClient, workspaceId]);

  const markContactedMutation = useMutation({
    mutationFn: (id: string) =>
      updateLead(id, { status: "contacted", logContact: true }),
    onSuccess: async () => {
      notify("Marked as contacted");
      await refreshOverview();
    },
    onError: (err) => {
      notify(
        err instanceof Error ? err.message : "Failed to mark contacted",
        "error"
      );
    },
  });

  const openFilteredLeads = React.useCallback(
    (partial: Partial<LeadFilters>) => {
      applyFilters({
        qualityOnly: false,
        showLowScore: true,
        ...partial,
      });
      router.push("/leads");
    },
    [applyFilters, router]
  );

  const handleCopyMessage = async (lead: OverviewTopLead) => {
    const text = lead.aiMessage?.trim();
    if (!text) {
      notify("No message available to copy", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      notify("Outreach message copied");
    } catch {
      notify("Could not copy message", "error");
    }
  };

  const sevenDaysAgoIso = React.useMemo(
    () => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    []
  );

  const statItems = React.useMemo(() => {
    const s = data?.stats;
    const d = data?.deltas;

    const totalSubLine =
      s && s.withContactInfo !== s.total
        ? `${s.withContactInfo} with contact info`
        : null;

    const repliedSubLine = s
      ? s.contacted > 0
        ? `${s.replyRate ?? 0}% of ${s.contacted} contacted`
        : "0 contacted"
      : null;

    return [
      {
        key: "total",
        label: "Total leads",
        icon: Users,
        rawValue: s?.total ?? 0,
        value: s ? String(s.total) : "0",
        subLine: totalSubLine,
        delta: d?.total ?? null,
        onClick: () => openFilteredLeads({}),
      },
      {
        key: "newThisWeek",
        label: "New this week",
        icon: UserPlus,
        rawValue: s?.newThisWeek ?? 0,
        value: s ? String(s.newThisWeek) : "0",
        subLine: "vs last week",
        delta: d?.newThisWeek ?? null,
        onClick: () =>
          openFilteredLeads({ status: "new", dateFrom: sevenDaysAgoIso }),
      },
      {
        key: "contacted",
        label: "Contacted",
        icon: Send,
        rawValue: s?.contacted ?? 0,
        value: s ? String(s.contacted) : "0",
        subLine: null,
        delta: d?.contacted ?? null,
        onClick: () => openFilteredLeads({ status: "contacted" }),
      },
      {
        key: "replied",
        label: "Replied",
        icon: MessageSquare,
        rawValue: s?.replied ?? 0,
        value: s ? String(s.replied) : "0",
        subLine: repliedSubLine,
        delta: d?.replied ?? null,
        onClick: () => openFilteredLeads({ status: "replied" }),
      },
      {
        key: "won",
        label: "Won",
        icon: Trophy,
        rawValue: s?.won ?? 0,
        value: s ? String(s.won) : "0",
        subLine: null,
        delta: d?.won ?? null,
        onClick: () => openFilteredLeads({ status: "won" }),
      },
    ];
  }, [data, openFilteredLeads, sevenDaysAgoIso]);

  const pipeline = React.useMemo(() => data?.pipeline ?? [], [data?.pipeline]);
  const pipelineTotal = React.useMemo(
    () => pipeline.reduce((sum, p) => sum + p.count, 0),
    [pipeline]
  );

  const newCount = pipeline.find((p) => p.status === "new")?.count ?? 0;
  const contactedCount =
    pipeline.find((p) => p.status === "contacted")?.count ?? 0;
  const repliedCount = pipeline.find((p) => p.status === "replied")?.count ?? 0;
  const wonCount = pipeline.find((p) => p.status === "won")?.count ?? 0;

  const allLeadsAreNew =
    pipelineTotal > 0 && newCount === pipelineTotal;

  const pipelineInsight = React.useMemo(() => {
    if (pipelineTotal === 0) return null;
    if (contactedCount === 0 && newCount > 0) {
      return `${newCount} leads not contacted yet`;
    }
    if (repliedCount === 0 && contactedCount > 0) {
      return `${contactedCount} contacted, 0 replies yet`;
    }
    return `${repliedCount} replied · ${wonCount} won`;
  }, [pipelineTotal, contactedCount, newCount, repliedCount, wonCount]);

  const nextActions = React.useMemo(() => {
    const items: Array<{
      key: string;
      label: string;
      icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
      onClick: () => void;
    }> = [];

    if (pendingCount > 0) {
      items.push({
        key: "review-pending",
        label: `Review ${pendingCount} ${
          pendingCount === 1 ? "lead" : "leads"
        } from your last search`,
        icon: Inbox,
        onClick: () => openReviewModal(null),
      });
    }

    const highScoreNew = (data?.topNewLeads ?? []).filter(
      (l) => l.score >= 80
    );
    if (highScoreNew.length > 0) {
      const topN = Math.min(10, highScoreNew.length);
      items.push({
        key: "contact-top",
        label: `Contact your top ${topN} uncontacted ${
          topN === 1 ? "lead" : "leads"
        } (score 80+)`,
        icon: Sparkles,
        onClick: () => openFilteredLeads({ status: "new", minScore: 80 }),
      });
    }

    const dueCount = data?.followUpsDueToday.length ?? 0;
    if (dueCount > 0) {
      items.push({
        key: "follow-ups-due",
        label: `${dueCount} ${
          dueCount === 1 ? "follow-up" : "follow-ups"
        } due today`,
        icon: CalendarClock,
        onClick: () => openDrawer(data!.followUpsDueToday[0].id),
      });
    }

    const s = data?.stats;
    if (s) {
      const missingContact = Math.max(0, s.total - s.withContactInfo);
      if (missingContact > 0) {
        items.push({
          key: "add-contact",
          label: `Add contact info to ${missingContact} ${
            missingContact === 1 ? "lead" : "leads"
          }`,
          icon: Mail,
          onClick: () => openFilteredLeads({}),
        });
      }
      if (s.contacted > 0 && dueCount === 0) {
        items.push({
          key: "plan-follow-ups",
          label: `Plan follow-ups for ${s.contacted} contacted ${
            s.contacted === 1 ? "lead" : "leads"
          }`,
          icon: CalendarPlus,
          onClick: () =>
            openFilteredLeads({ status: "contacted", missingFollowUp: true }),
        });
      }
    }

    return items.slice(0, 5);
  }, [data, openDrawer, openFilteredLeads, openReviewModal, pendingCount]);

  const maxSourceCount = React.useMemo(
    () => Math.max(1, ...(data?.sources ?? []).map((s) => s.count)),
    [data?.sources]
  );

  const visibleTopLeads = React.useMemo(
    () => (data?.topNewLeads ?? []).slice(0, 8),
    [data?.topNewLeads]
  );

  const visibleActivity = React.useMemo(
    () => (data?.recentActivity ?? []).slice(0, 8),
    [data?.recentActivity]
  );

  return (
    <div className="mx-auto min-w-0 max-w-[1400px] space-y-6">
      <PageHeader
        title="Overview"
        description="A clear view of your pipeline, your best leads, and what needs attention today."
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTourOpen(true)}
              className="hidden sm:inline-flex"
            >
              <Compass className="h-3.5 w-3.5" strokeWidth={1.8} />
              Walkthrough
            </Button>
            {pendingCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => openReviewModal(null)}
              >
                <Inbox className="h-3.5 w-3.5 text-brand" strokeWidth={1.8} />
                Review
                <Badge variant="brand" className="ml-0.5 px-1 py-0 text-[10px]">
                  {pendingCount}
                </Badge>
              </Button>
            )}
            <Button variant="secondary" size="sm" asChild>
              <Link href="/search">
                <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
                Find leads
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/leads">
                <Users className="h-3.5 w-3.5" strokeWidth={1.8} />
                All leads
              </Link>
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-[11.5px] text-muted-foreground">
          {FEATURE_AUTOPILOT &&
            !isLoading &&
            data?.autopilot &&
            data.autopilot.activeCount > 0 && (
              <Link
                href="/autopilot"
                className="inline-flex items-center gap-1.5 text-brand hover:underline"
              >
                <Repeat className="h-3 w-3" strokeWidth={1.8} />
                Autopilot on · {data.autopilot.activeCount}{" "}
                {data.autopilot.activeCount === 1 ? "search" : "searches"}
              </Link>
            )}
          {isLoading ? (
            <Skeleton className="h-3 w-44" />
          ) : data?.lastSearch ? (
            <>
              <span>
                Last search {formatRelativeTime(data.lastSearch.createdAt)}
              </span>
              <span className="text-border">·</span>
              <span className="tabular-nums">
                {data.lastSearch.insertedCount + pendingCount} found
              </span>
              {pendingCount > 0 && (
                <>
                  <span className="text-border">·</span>
                  <span className="tabular-nums text-brand">
                    {pendingCount} waiting for review
                  </span>
                </>
              )}
            </>
          ) : (
            <span>No searches yet</span>
          )}
        </div>
      </PageHeader>

      {isError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-[12.5px] text-muted-foreground shadow-card">
          <span>Could not load overview data.</span>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {tourOpen && (
        <ClientAcquisitionTour
          openOverride={tourOpen}
          onCloseOverride={() => setTourOpen(false)}
        />
      )}

      {/* Key metrics */}
      <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="flex min-h-[104px] flex-col justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-card"
              >
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-7 w-14" />
                <Skeleton className="h-3 w-24" />
              </div>
            ))
          : statItems.map((item) => (
              <MetricCard
                key={item.key}
                label={item.label}
                value={item.value}
                icon={item.icon}
                delta={item.delta}
                subline={item.subLine}
                onClick={item.onClick}
              />
            ))}
      </section>

      {/* Pipeline + next actions */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-5">
        <section
          aria-label="Pipeline snapshot"
          className="flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-card lg:col-span-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-4 py-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">
                  Pipeline
                </h2>
                {!isLoading && (
                  <Badge variant="muted" className="tabular-nums">
                    {pipelineTotal} leads
                  </Badge>
                )}
              </div>
              <p className="text-[11.5px] text-muted-foreground">
                {pipelineInsight ?? "Where your leads stand right now."}
              </p>
            </div>
            <Button variant="ghost" size="xs" asChild>
              <Link href="/pipeline">
                Open board
                <ArrowRight className="h-3 w-3" strokeWidth={1.8} />
              </Link>
            </Button>
          </div>

          <div className="flex-1 px-4 py-4">
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-2.5 w-full rounded-full" />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-8 w-full" />
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="flex h-2.5 w-full items-center gap-0.5 overflow-hidden rounded-full bg-muted">
                  {pipeline.map((seg) => {
                    if (seg.count === 0 || pipelineTotal === 0) return null;
                    const pct = (seg.count / pipelineTotal) * 100;
                    return (
                      <button
                        key={seg.status}
                        type="button"
                        aria-label={`${LEAD_STATUS_LABELS[seg.status]}: ${seg.count}`}
                        title={`${LEAD_STATUS_LABELS[seg.status]}: ${seg.count}`}
                        style={{ width: `${pct}%` }}
                        onClick={() =>
                          openFilteredLeads({ status: seg.status })
                        }
                        className={cn(
                          "h-full min-w-[6px] rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer",
                          STATUS_DOT_COLORS[seg.status]
                        )}
                      />
                    );
                  })}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-3">
                  {pipeline.map((seg) => {
                    const pct =
                      pipelineTotal > 0
                        ? Math.round((seg.count / pipelineTotal) * 100)
                        : 0;
                    const isZero = seg.count === 0;
                    return (
                      <button
                        key={seg.status}
                        type="button"
                        onClick={() => openFilteredLeads({ status: seg.status })}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer",
                          isZero && "opacity-55"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-muted-foreground">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "h-1.5 w-1.5 shrink-0 rounded-full",
                              STATUS_DOT_COLORS[seg.status]
                            )}
                          />
                          <span className="truncate">
                            {LEAD_STATUS_LABELS[seg.status]}
                          </span>
                        </span>
                        <span className="shrink-0 text-[11.5px] tabular-nums">
                          <span className="font-semibold text-foreground">
                            {seg.count}
                          </span>{" "}
                          <span className="text-muted-foreground">{pct}%</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {allLeadsAreNew && (
                  <p className="mt-3 rounded-lg bg-muted/50 px-2.5 py-2 text-[11.5px] text-muted-foreground">
                    All leads are waiting for first contact. Start with the
                    highest-scoring prospects.
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        <section
          aria-label="Do this next"
          className="flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-card lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">
              Do this next
            </h2>
            {nextActions.length > 0 && (
              <Badge variant="brand" className="tabular-nums">
                {nextActions.length}
              </Badge>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : nextActions.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
              <CheckCircle2
                className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                strokeWidth={1.7}
              />
              <p className="text-[12.5px] font-medium">You&apos;re all caught up.</p>
              <p className="text-[11.5px] text-muted-foreground">
                New actions will appear here as your pipeline moves.
              </p>
            </div>
          ) : (
            <ul className="flex-1 divide-y divide-border/70">
              {nextActions.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={item.onClick}
                      className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 cursor-pointer"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:bg-brand-soft group-hover:text-brand">
                        <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </span>
                      <span className="min-w-0 flex-1 text-[12.5px] font-medium leading-5 text-foreground">
                        {item.label}
                      </span>
                      <ChevronRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
                        strokeWidth={1.8}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Top new leads */}
      <section
        aria-label="Top new leads"
        className="overflow-hidden rounded-xl border border-border bg-card shadow-card"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="space-y-0.5">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">
              Top new leads
            </h2>
            <p className="text-[11.5px] text-muted-foreground">
              Highest-fit prospects you haven&apos;t contacted yet.
            </p>
          </div>
          <Button variant="ghost" size="xs" asChild>
            <Link href="/leads">
              View all
              <ArrowRight className="h-3 w-3" strokeWidth={1.8} />
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-6 w-10" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-48" />
                  <Skeleton className="h-3 w-64" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleTopLeads.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[13px] font-medium">No new leads with contact info yet.</p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              Run a search to start building your pipeline.
            </p>
            <Button size="sm" className="mt-3" asChild>
              <Link href="/search">
                <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
                Find leads
              </Link>
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {visibleTopLeads.map((lead) => {
              const { displayName, postSnippet } = parseLeadDisplayName(
                lead.name,
                lead.sourceSnippet
              );
              const sourceLabel = lead.sourcePlatform
                ? PLATFORM_LABELS[lead.sourcePlatform]
                : "Manual";

              return (
                <li
                  key={lead.id}
                  className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/30"
                >
                  <ScoreBadge score={lead.score} />

                  <button
                    type="button"
                    onClick={() => openDrawer(lead.id)}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded"
                  >
                    <p className="truncate text-[12.5px] font-medium leading-5 text-foreground">
                      {displayName}
                    </p>
                    <p className="truncate text-[11px] leading-4 text-muted-foreground">
                      {postSnippet || lead.whyThisLead}
                    </p>
                  </button>

                  <Badge
                    variant="secondary"
                    className="hidden shrink-0 sm:inline-flex"
                  >
                    {sourceLabel}
                  </Badge>

                  <div className="flex shrink-0 items-center gap-0.5">
                    {lead.email && (
                      <a
                        href={`mailto:${lead.email}`}
                        aria-label={`Email ${displayName}`}
                        title={lead.email}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <Mail className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </a>
                    )}
                    {lead.whatsapp && (
                      <a
                        href={buildWhatsAppUrl(lead.whatsapp, lead.aiMessage || "")}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`WhatsApp ${displayName}`}
                        title={lead.whatsapp}
                        className="hidden h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
                      >
                        <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </a>
                    )}
                    {lead.instagram && (
                      <a
                        href={buildInstagramUrl(lead.instagram)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Instagram for ${displayName}`}
                        title={lead.instagram}
                        className="hidden h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline-flex"
                      >
                        <Instagram className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </a>
                    )}
                    {lead.website && (
                      <a
                        href={buildExternalUrl(lead.website)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Website for ${displayName}`}
                        title={lead.website}
                        className="hidden h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline-flex"
                      >
                        <Globe className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </a>
                    )}
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Actions for ${displayName}`}
                        className="shrink-0 text-muted-foreground"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onSelect={() => openDrawer(lead.id)}>
                        <ArrowRight />
                        Open details
                      </DropdownMenuItem>
                      {lead.sourceUrl && (
                        <DropdownMenuItem asChild>
                          <a
                            href={buildExternalUrl(lead.sourceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink />
                            Open source
                          </a>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => handleCopyMessage(lead)}>
                        <MessageSquare />
                        Copy message
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => markContactedMutation.mutate(lead.id)}
                        disabled={markContactedMutation.isPending}
                      >
                        <Send />
                        Mark contacted
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Sources + activity */}
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <section
          aria-label="Leads by source"
          className="flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-card"
        >
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">
              Leads by source
            </h2>
            <p className="text-[11.5px] text-muted-foreground">
              Where your pipeline is coming from.
            </p>
          </div>

          {isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-5 w-full" />
              ))}
            </div>
          ) : (data?.sources ?? []).length === 0 ? (
            <p className="flex flex-1 items-center px-4 py-8 text-[12.5px] text-muted-foreground">
              Source data will appear after your first search.
            </p>
          ) : (
            <ul className="flex-1 divide-y divide-border/60">
              {(data?.sources ?? []).map((src) => {
                const widthPct =
                  src.count > 0
                    ? Math.max(3, Math.round((src.count / maxSourceCount) * 100))
                    : 0;
                return (
                  <li key={src.platform}>
                    <button
                      type="button"
                      onClick={() =>
                        openFilteredLeads({ platform: src.platform })
                      }
                      className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 cursor-pointer"
                    >
                      <span className="w-[86px] shrink-0 truncate text-[11.5px] text-muted-foreground">
                        {src.label}
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        {widthPct > 0 && (
                          <div
                            className="h-full rounded-full bg-brand/70"
                            style={{ width: `${widthPct}%` }}
                          />
                        )}
                      </div>
                      <span
                        className={cn(
                          "w-8 shrink-0 text-right text-[11.5px] font-semibold tabular-nums",
                          src.count === 0
                            ? "text-muted-foreground/50"
                            : "text-foreground"
                        )}
                      >
                        {src.count}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-label="Recent activity"
          className="flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-card"
        >
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">
              Recent activity
            </h2>
            <p className="text-[11.5px] text-muted-foreground">
              The latest changes across your workspace.
            </p>
          </div>

          {isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-5 w-full" />
              ))}
            </div>
          ) : visibleActivity.length === 0 ? (
            <p className="flex flex-1 items-center px-4 py-8 text-[12.5px] text-muted-foreground">
              Activity will appear here.
            </p>
          ) : (
            <ul className="flex-1 divide-y divide-border/60">
              {visibleActivity.map((act) => (
                <li
                  key={act.id}
                  className="flex items-start gap-3 px-4 py-2 text-[12px]"
                >
                  <span className="relative mt-2 flex h-1.5 w-1.5 shrink-0 rounded-full bg-brand/60 ring-4 ring-brand-soft" />
                  <div className="min-w-0 flex-1">
                    {act.leadId ? (
                      <button
                        type="button"
                        onClick={() => openDrawer(act.leadId!)}
                        className="block max-w-full truncate text-left font-medium text-foreground hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded"
                      >
                        {act.title}
                      </button>
                    ) : (
                      <p className="truncate font-medium text-foreground">
                        {act.title}
                      </p>
                    )}
                    {act.detail && (
                      <p className="truncate text-[11px] text-muted-foreground">
                        {act.detail}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 pt-0.5 text-[10.5px] tabular-nums text-muted-foreground/70">
                    {formatRelativeTime(act.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <LeadDetailDrawer />
    </div>
  );
}
