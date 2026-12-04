"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  MailCheck,
  Reply,
  RotateCcw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useLeadsStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { MetricCard } from "@/components/ui/metric-card";
import { cn } from "@/lib/utils";

interface AnalyticsResponse {
  leads: {
    total: number;
    verifiedEmails: number;
    riskyEmails: number;
    avgScore: number;
    scoreBuckets: Array<{ label: string; count: number }>;
    bySource: Array<{ platform: string; label: string; count: number }>;
    byNiche: Array<{ niche: string; count: number }>;
    topMatchReasons: Array<{ reason: string; count: number }>;
  };
  campaigns: {
    totalCampaigns: number;
    queued: number;
    sent: number;
    opened: number;
    replied: number;
    bounced: number;
    failed: number;
    cancelled: number;
    openRate: number;
    replyRate: number;
    bounceRate: number;
  };
}

const FUNNEL_STEPS = [
  { key: "sent", label: "Sent", tone: "bg-stone-400 dark:bg-stone-500" },
  { key: "opened", label: "Opened", tone: "bg-sky-500" },
  { key: "replied", label: "Replied", tone: "bg-brand" },
  { key: "bounced", label: "Bounced / failed", tone: "bg-amber-500" },
] as const;

export default function AnalyticsPage() {
  const { workspaceId } = useLeadsStore();

  const { data, isLoading, isError, refetch } = useQuery<AnalyticsResponse>({
    queryKey: ["analytics", workspaceId],
    queryFn: async () => {
      const res = await fetch("/api/analytics", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load analytics");
      return res.json();
    },
  });

  const maxBucket = Math.max(
    1,
    ...(data?.leads.scoreBuckets.map((b) => b.count) ?? [1])
  );
  const maxSource = Math.max(
    1,
    ...(data?.leads.bySource.map((s) => s.count) ?? [1])
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="Analytics"
        description="Discovery volume, email quality, and campaign engagement in one view."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/search">Find leads</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/campaigns">Campaigns</Link>
            </Button>
          </>
        }
      />

      {isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-[12.5px] text-destructive">
          <span>Could not load analytics.</span>
          <Button variant="outline" size="xs" onClick={() => refetch()}>
            <RotateCcw className="h-3 w-3" strokeWidth={1.8} />
            Retry
          </Button>
        </div>
      ) : null}

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[104px] w-full rounded-xl" />
          ))
        ) : (
          <>
            <MetricCard
              label="Leads found"
              value={String(data?.leads.total ?? 0)}
              icon={Users}
              subline={`Avg score ${data?.leads.avgScore ?? 0}/100 · ${
                data?.leads.verifiedEmails ?? 0
              } verified MX`}
            />
            <MetricCard
              label="Emails sent"
              value={String(data?.campaigns.sent ?? 0)}
              icon={MailCheck}
              subline={`${data?.campaigns.queued ?? 0} queued · ${
                data?.campaigns.bounced ?? 0
              } bounced`}
            />
            <MetricCard
              label="Opened"
              value={String(data?.campaigns.opened ?? 0)}
              icon={BarChart3}
              subline={`${data?.campaigns.openRate ?? 0}% open rate`}
            />
            <MetricCard
              label="Replied"
              value={String(data?.campaigns.replied ?? 0)}
              icon={Reply}
              subline={`${data?.campaigns.replyRate ?? 0}% reply rate · ${
                data?.campaigns.cancelled ?? 0
              } auto-stopped`}
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Score breakdown */}
        <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-foreground">
              Lead score breakdown
            </h2>
            <span className="text-[11px] text-muted-foreground">0–100 scale</span>
          </div>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : (data?.leads.total ?? 0) === 0 ? (
            <p className="rounded-lg bg-muted/50 px-3 py-4 text-[12px] text-muted-foreground">
              No leads yet. Run a search to start building your score
              distribution.
            </p>
          ) : (
            <div className="space-y-3">
              {data!.leads.scoreBuckets.map((b) => (
                <div key={b.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                    <span className="text-muted-foreground">{b.label}</span>
                    <span className="font-medium tabular-nums text-foreground">
                      {b.count}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{
                        width: `${
                          b.count > 0
                            ? Math.max(
                                3,
                                Math.round((b.count / maxBucket) * 100)
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Campaign funnel */}
        <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-foreground">
              Campaign funnel
            </h2>
            <span className="text-[11px] text-muted-foreground">
              {data?.campaigns.totalCampaigns ?? 0} campaigns
            </span>
          </div>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {FUNNEL_STEPS.map((step) => {
                const count =
                  step.key === "bounced"
                    ? (data?.campaigns.bounced ?? 0) +
                      (data?.campaigns.failed ?? 0)
                    : data?.campaigns[step.key] ?? 0;
                const denom = Math.max(1, data?.campaigns.sent ?? 1);
                return (
                  <div key={step.key} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                      <span className="text-muted-foreground">
                        {step.label}
                      </span>
                      <span className="font-medium tabular-nums text-foreground">
                        {count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn("h-full rounded-full", step.tone)}
                        style={{
                          width: `${
                            count > 0
                              ? Math.max(
                                  3,
                                  Math.min(
                                    100,
                                    Math.round((count / denom) * 100)
                                  )
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Sources */}
        <section className="space-y-3.5 rounded-xl border border-border bg-card p-4 shadow-card">
          <h2 className="text-[13px] font-semibold text-foreground">
            Leads by discovery platform
          </h2>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : !data?.leads.bySource.length ? (
            <p className="rounded-lg bg-muted/50 px-3 py-4 text-[12px] text-muted-foreground">
              No source data yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.leads.bySource.map((src) => (
                <div key={src.platform} className="flex items-center gap-3">
                  <span className="w-28 shrink-0 truncate text-[11.5px] text-muted-foreground">
                    {src.label}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-foreground/60"
                      style={{
                        width: `${Math.max(
                          3,
                          Math.round((src.count / maxSource) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right text-[11.5px] font-medium tabular-nums text-foreground">
                    {src.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Match reasons */}
        <section className="space-y-3.5 rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="h-3.5 w-3.5 text-brand"
              strokeWidth={1.8}
            />
            <h2 className="text-[13px] font-semibold text-foreground">
              Top quality &amp; match signals
            </h2>
          </div>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : !data?.leads.topMatchReasons.length ? (
            <p className="rounded-lg bg-muted/50 px-3 py-4 text-[12px] text-muted-foreground">
              Match reasons will appear once leads are scored.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {data.leads.topMatchReasons.map((item) => (
                <span
                  key={item.reason}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-[11.5px]"
                >
                  <span className="text-muted-foreground">{item.reason}</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {item.count}
                  </span>
                </span>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
