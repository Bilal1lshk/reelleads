"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, MailCheck, Reply, ShieldCheck, Users } from "lucide-react";
import { useLeadsStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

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
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">
            Acquisition Analytics
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Leads discovered, email verification &amp; campaign engagement, and lead score distribution.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/search">
            <Button variant="outline" size="sm">
              Find leads
            </Button>
          </Link>
          <Link href="/campaigns">
            <Button size="sm">Campaigns</Button>
          </Link>
        </div>
      </div>

      {isError && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-white px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-neutral-900 dark:text-red-300">
          <span>Could not load analytics.</span>
          <button type="button" onClick={() => refetch()} className="underline">
            Retry
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg border border-gray-200 bg-white p-4 space-y-2 dark:border-neutral-800 dark:bg-neutral-900"
            >
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))
        ) : (
          <>
            <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>Leads found</span>
                <Users className="h-4 w-4 text-gray-400" />
              </div>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {data?.leads.total ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                Avg score: {data?.leads.avgScore ?? 0}/100 · {data?.leads.verifiedEmails ?? 0} verified MX
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>Emails sent</span>
                <MailCheck className="h-4 w-4 text-gray-400" />
              </div>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {data?.campaigns.sent ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                {data?.campaigns.queued ?? 0} queued · {data?.campaigns.bounced ?? 0} bounced
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>Opened</span>
                <BarChart3 className="h-4 w-4 text-gray-400" />
              </div>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {data?.campaigns.opened ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                {data?.campaigns.openRate ?? 0}% open rate
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>Replied</span>
                <Reply className="h-4 w-4 text-gray-400" />
              </div>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {data?.campaigns.replied ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                {data?.campaigns.replyRate ?? 0}% reply rate · {data?.campaigns.cancelled ?? 0} follow-ups auto-stopped
              </p>
            </div>
          </>
        )}
      </div>

      {/* Score Breakdown + Email Funnel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-4 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Lead Score Breakdown</h2>
            <span className="text-xs text-gray-500">0–100 scale</span>
          </div>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : (data?.leads.total ?? 0) === 0 ? (
            <p className="text-xs text-gray-500">
              No leads yet. Run a search or load demo data from Overview.
            </p>
          ) : (
            <div className="space-y-3">
              {data!.leads.scoreBuckets.map((b) => (
                <div key={b.label} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-700 dark:text-gray-300">{b.label}</span>
                    <span className="font-semibold tabular-nums">{b.count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{
                        width: `${b.count > 0 ? Math.max(4, Math.round((b.count / maxBucket) * 100)) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-4 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Campaign Funnel</h2>
            <span className="text-xs text-gray-500">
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
            <div className="space-y-3 text-xs">
              {[
                { label: "Sent", count: data?.campaigns.sent ?? 0, color: "bg-blue-500" },
                { label: "Opened", count: data?.campaigns.opened ?? 0, color: "bg-indigo-500" },
                { label: "Replied", count: data?.campaigns.replied ?? 0, color: "bg-emerald-500" },
                { label: "Bounced / Failed", count: (data?.campaigns.bounced ?? 0) + (data?.campaigns.failed ?? 0), color: "bg-amber-500" },
              ].map((step) => {
                const denom = Math.max(1, data?.campaigns.sent ?? 1);
                return (
                  <div key={step.label} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-gray-700 dark:text-gray-300">{step.label}</span>
                      <span className="font-semibold tabular-nums">{step.count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800">
                      <div
                        className={`h-full rounded-full ${step.color}`}
                        style={{
                          width: `${step.count > 0 ? Math.max(4, Math.min(100, Math.round((step.count / denom) * 100))) : 0}%`,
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

      {/* Sources + Match Reasons */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="text-sm font-semibold">Leads by Discovery Platform</h2>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : !data?.leads.bySource.length ? (
            <p className="text-xs text-gray-500">No source data yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.leads.bySource.map((src) => (
                <div key={src.platform} className="flex items-center gap-3">
                  <span className="w-28 truncate text-gray-600 dark:text-gray-300">
                    {src.label}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800">
                    <div
                      className="h-full rounded-full bg-gray-500 dark:bg-neutral-400"
                      style={{
                        width: `${Math.max(4, Math.round((src.count / maxSource) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="w-8 text-right font-semibold tabular-nums">
                    {src.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-semibold">Top Quality &amp; Match Signals</h2>
          </div>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : !data?.leads.topMatchReasons.length ? (
            <p className="text-xs text-gray-500">Match reasons will appear once leads are scored.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.leads.topMatchReasons.map((item) => (
                <span
                  key={item.reason}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs dark:border-neutral-800 dark:bg-neutral-950"
                >
                  <span className="text-gray-700 dark:text-gray-300">{item.reason}</span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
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
