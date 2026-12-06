import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { FEATURE_HOOKS, FEATURE_REVIEW_BEFORE_SAVE } from "@/lib/config";
import { runMultiPlatformSearch } from "@/lib/connectors/orchestrator";
import { generateHooksForTopLeadsInBackground } from "@/lib/hooks/background";
import { getSearchRunsCollection, isMongoConfigured } from "@/lib/mongodb";
import { stagePendingLeads } from "@/lib/pending";
import {
  buildDemoLimitErrorMessage,
  filterLeadsWithinWorkspaceQuota,
  getWorkspaceLeadQuota,
} from "@/lib/workspace-limits";
import type {
  Lead,
  LeadPlatform,
  LeadType,
  LinkedInSearchProgress,
  SearchLeadsParams,
  SourceStat,
} from "@/types/lead";

export const maxDuration = 60;

const platforms = [
  "youtube",
  "reddit",
  "facebook",
  "instagram",
  "tiktok",
  "x",
  "linkedin",
  "ytjobs",
  "contra",
  "upwork",
  "behance",
  "google_places",
  "google_cse",
  "exa",
  "tavily",
  "csv_import",
  "manual",
] as const;
const clientTypes = ["local_brand", "creator", "coach", "youtuber", "agency"] as const;

const searchRequestSchema = z.object({
  niche: z.string().trim().min(1).max(1000),
  keywords: z.string().max(2000).optional(),
  excludeKeywords: z.string().max(2000).optional(),
  companySize: z.enum(["solo", "small", "medium", "large", "all"]).optional(),
  minScore: z.number().int().min(0).max(100).optional(),
  clientTypes: z.array(z.enum(clientTypes)).max(5).default([]),
  platforms: z.array(z.enum(platforms)).max(platforms.length).optional(),
  country: z.string().max(100).default("all"),
  countries: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  excludedCountries: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  city: z.string().max(120).default(""),
  count: z.union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)]).default(50),
  clientName: z.string().max(120).optional(),
  offer: z.string().max(500).optional(),
  saveToCrm: z.boolean().optional(),
  excludeExisting: z.boolean().optional(),
  runIndex: z.number().int().min(0).optional(),
  sinceIso: z.string().optional(),
  targetJobTitles: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  targetCities: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  searchDepth: z.enum(["basic", "advanced"]).optional(),
  maxQueries: z.number().int().min(1).max(30).optional(),
  requireSaaSMatch: z.boolean().optional(),
  streamProgress: z.boolean().optional(),
});

type SearchExecutionResponse = {
  leads: Lead[];
  warnings: string[];
  sourceStats: SourceStat[];
  insertedCount: number;
  updatedCount: number;
  duplicatesSkipped: number;
  storage: "mongodb" | "memory_fallback";
  reviewRequired?: boolean;
  searchRunId?: string;
  pendingCount?: number;
  duplicateCount?: number;
  perSource?: Array<{ platform: string; label: string; kept: number }>;
};

const activeLinkedInSearches = new Set<string>();

async function executeSearch(
  params: SearchLeadsParams,
  workspaceId: string,
  progress?: (value: LinkedInSearchProgress) => void,
  requestSignal?: AbortSignal
): Promise<SearchExecutionResponse> {
  const shouldReview =
    FEATURE_REVIEW_BEFORE_SAVE && params.saveToCrm !== false;

  let runIndex = params.runIndex;
  if (runIndex === undefined && isMongoConfigured()) {
    try {
      const runsCol = await getSearchRunsCollection();
      runIndex = await runsCol.countDocuments({
        workspaceId,
        niche: params.niche,
        city: params.city || "",
      });
    } catch {
      runIndex = 0;
    }
  }

  const quota = await getWorkspaceLeadQuota(workspaceId);
  const remainingSlots =
    quota.isDemo && quota.remaining !== null ? quota.remaining : null;

  const reportProgress = (value: LinkedInSearchProgress) => {
    params.queriesUsed = value.queryUsage;
    const cappedLeads =
      remainingSlots !== null && value.leads
        ? value.leads.slice(0, remainingSlots)
        : value.leads;
    const progressValue =
      cappedLeads !== value.leads ? { ...value, leads: cappedLeads } : value;
    progress?.(progressValue);
    if (shouldReview && isMongoConfigured() && cappedLeads?.length) {
      pendingWrites = pendingWrites.then(() =>
        stagePendingLeads({
          leads: cappedLeads || [],
          workspaceId,
          searchRunId,
        }).then(() => undefined)
      );
    }
  };
  const searchRunId = `run-${randomUUID()}`;
  let pendingWrites: Promise<void> = Promise.resolve();
  const searchParams: SearchLeadsParams = {
    ...params,
    searchRunId,
    workspaceId,
    excludeExisting: params.excludeExisting ?? true,
    runIndex,
    requestSignal,
    onLinkedInProgress: reportProgress,
    ...(shouldReview ? { saveToCrm: false } : {}),
  };

  const result = await runMultiPlatformSearch(searchParams);
  await pendingWrites;
  if (shouldReview && isMongoConfigured()) {
    const quotaFiltered = await filterLeadsWithinWorkspaceQuota(
      workspaceId,
      result.leads
    );
    const leadsForReview = quotaFiltered.allowedLeads;
    const warnings = [...result.warnings];
    if (
      quotaFiltered.skippedLimitCount > 0 &&
      quotaFiltered.quota.leadLimit !== null
    ) {
      warnings.push(
        `Demo workspace limit (${quotaFiltered.quota.leadLimit} leads max): showing ${leadsForReview.length} lead(s) for remaining slots (${quotaFiltered.skippedLimitCount} omitted).`
      );
    }

    const staged = await stagePendingLeads({
      leads: leadsForReview,
      workspaceId,
      searchRunId: result.searchRunId,
      sourceStats: result.sourceStats,
      complete: true,
    });

    return {
      leads: leadsForReview,
      warnings,
      sourceStats: result.sourceStats,
      insertedCount: 0,
      updatedCount: 0,
      storage: "mongodb",
      reviewRequired: true,
      searchRunId: staged.searchRunId,
      pendingCount: staged.pendingCount,
      duplicateCount: staged.duplicateCount,
      duplicatesSkipped: result.duplicatesSkipped,
      perSource: result.sourceStats.map((stat) => ({
        platform: stat.platform,
        label: stat.label,
        kept: stat.kept,
      })),
    };
  }

  if (FEATURE_HOOKS && params.saveToCrm !== false && result.leads.length > 0) {
    void generateHooksForTopLeadsInBackground(result.leads, workspaceId);
  }

  return {
    ...result,
    storage: isMongoConfigured() ? "mongodb" : "memory_fallback",
  };
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  try {
    const raw = await req.json().catch(() => null);
    const parsed = searchRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid search filters" },
        { status: 400 }
      );
    }
    const params = parsed.data as SearchLeadsParams;
    if (params.saveToCrm !== false) {
      const quota = await getWorkspaceLeadQuota(workspaceId);
      if (quota.isDemo && (quota.remaining ?? 0) <= 0) {
        return NextResponse.json(
          {
            error: buildDemoLimitErrorMessage(quota.leadLimit ?? undefined),
            limitReached: true,
            leadLimit: quota.leadLimit,
            currentCount: quota.currentCount,
          },
          { status: 403 }
        );
      }
    }
    const wantsProgress =
      params.streamProgress && (params.platforms || []).includes("linkedin");
    if (!wantsProgress) {
      return NextResponse.json(await executeSearch(params, workspaceId));
    }

    if (activeLinkedInSearches.has(workspaceId)) {
      return NextResponse.json(
        { error: "A LinkedIn search is already running for this workspace" },
        { status: 409 }
      );
    }
    activeLinkedInSearches.add(workspaceId);

    const encoder = new TextEncoder();
    const abortController = new AbortController();
    let latestProgress: LinkedInSearchProgress = {
      status: "pending",
      totalQueries: 0,
      queriesCompleted: 0,
      queryUsage: 0,
      leadsDiscovered: 0,
      duplicateLeadsRemoved: 0,
      qualifiedLeads: 0,
    };

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (event: string, value: unknown) => {
          try {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)
            );
          } catch {
            abortController.abort();
          }
        };
        send("progress", latestProgress);
        void executeSearch(
          params,
          workspaceId,
          (progress) => {
            latestProgress = progress;
            send("progress", progress);
          },
          abortController.signal
        )
          .then((result) => {
            const completed: LinkedInSearchProgress = {
              ...latestProgress,
              status: abortController.signal.aborted
                ? "cancelled"
                : latestProgress.status === "failed"
                  ? "failed"
                : "completed",
              qualifiedLeads: latestProgress.qualifiedLeads,
            };
            send("progress", completed);
            send("complete", result);
          })
          .catch((error: unknown) => {
            const message =
              error instanceof Error ? error.message : "Search failed";
            send("progress", {
              ...latestProgress,
              status: abortController.signal.aborted ? "cancelled" : "failed",
              message,
            } satisfies LinkedInSearchProgress);
            send("error", { error: message });
          })
          .finally(() => {
            activeLinkedInSearches.delete(workspaceId);
            try {
              controller.close();
            } catch {
              // The client may have cancelled the stream.
            }
          });
      },
      cancel() {
        abortController.abort();
        activeLinkedInSearches.delete(workspaceId);
      },
    });

    req.signal.addEventListener(
      "abort",
      () => abortController.abort(req.signal.reason),
      { once: true }
    );

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Multi-platform search failed",
      },
      { status: 500 }
    );
  }
}
