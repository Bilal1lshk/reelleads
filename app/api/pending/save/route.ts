import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { FEATURE_HOOKS, FEATURE_REVIEW_BEFORE_SAVE } from "@/lib/config";
import { saveLeadsToCrm } from "@/lib/connectors/orchestrator";
import { generateHooksForTopLeadsInBackground } from "@/lib/hooks/background";
import {
  getPendingLeadsCollection,
  getSearchRunsCollection,
  isMongoConfigured,
} from "@/lib/mongodb";
import {
  buildDemoLimitErrorMessage,
  filterLeadsWithinWorkspaceQuota,
} from "@/lib/workspace-limits";

const savePendingSchema = z.object({
  ids: z.union([z.literal("all"), z.array(z.string().trim().min(1))]),
  searchRunId: z.string().trim().optional(),
  workspaceId: z.string().trim().max(60).default("default"),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  if (!FEATURE_REVIEW_BEFORE_SAVE) {
    return NextResponse.json(
      { error: "Review before save is disabled" },
      { status: 404 }
    );
  }
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = savePendingSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 }
      );
    }

    const { ids, searchRunId } = parsed.data;
    if (Array.isArray(ids) && ids.length === 0) {
      return NextResponse.json({
        ok: true,
        savedCount: 0,
        insertedCount: 0,
        updatedCount: 0,
      });
    }

    const [pendingCol, runsCol] = await Promise.all([
      getPendingLeadsCollection(),
      getSearchRunsCollection(),
    ]);

    const filter: Record<string, unknown> = {
      workspaceId,
      reviewStatus: "pending",
    };
    if (searchRunId) {
      filter.searchRunId = searchRunId;
    }
    if (ids !== "all") {
      filter.id = { $in: ids };
    }

    const docs = await pendingCol
      .find(filter, { projection: { _id: 0 } })
      .toArray();

    if (docs.length === 0) {
      return NextResponse.json({
        ok: true,
        savedCount: 0,
        insertedCount: 0,
        updatedCount: 0,
      });
    }

    const nowIso = new Date().toISOString();
    const leadsToSave = docs.map((d) => ({
      ...d.lead,
      freshAt: nowIso,
    }));

    const { allowedLeads, skippedLimitCount, quota } =
      await filterLeadsWithinWorkspaceQuota(workspaceId, leadsToSave);

    if (allowedLeads.length === 0) {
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

    const allowedLeadIdSet = new Set(allowedLeads.map((l) => l.id));
    const allowedDocs = docs.filter((d) => allowedLeadIdSet.has(d.lead.id));

    // Reuse existing importer/saveLeadsToCrm (preserves status, notes, tags, dedupe)
    const saved = await saveLeadsToCrm(allowedLeads, workspaceId);

    // Delete only saved docs from pending_leads so unsaved ones remain reviewable if space is freed
    await pendingCol.deleteMany({
      id: { $in: allowedDocs.map((d) => d.id) },
    });

    if (searchRunId) {
      await runsCol
        .updateOne(
          { id: searchRunId },
          {
            $inc: { savedCount: allowedDocs.length },
            $set: { reviewedAt: nowIso },
          }
        )
        .catch(() => {});
    }

    if (FEATURE_HOOKS && allowedLeads.length > 0) {
      void generateHooksForTopLeadsInBackground(allowedLeads);
    }

    return NextResponse.json({
      ok: true,
      savedCount: allowedDocs.length,
      insertedCount: saved.insertedCount,
      updatedCount: saved.updatedCount,
      skippedLimitCount,
      limitReached: skippedLimitCount > 0,
      leadLimit: quota.leadLimit,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save leads" },
      { status: 500 }
    );
  }
}
