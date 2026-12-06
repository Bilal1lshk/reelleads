import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { parseCsvToLeads } from "@/lib/connectors/importer";
import { getLeadsCollection, isMongoConfigured } from "@/lib/mongodb";
import {
  buildDemoLimitErrorMessage,
  filterLeadsWithinWorkspaceQuota,
  invalidateOverviewCache,
} from "@/lib/workspace-limits";
import type { LeadPlatform } from "@/types/lead";

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  try {
    const body = (await req.json()) as {
      csvText?: string;
      platform?: LeadPlatform;
    };

    if (!body.csvText?.trim()) {
      return NextResponse.json(
        { error: "csvText is required." },
        { status: 400 }
      );
    }

    const leads = parseCsvToLeads(
      body.csvText,
      body.platform || "csv_import"
    ).map((l) => ({ ...l, workspaceId }));

    if (leads.length === 0) {
      return NextResponse.json(
        { error: "No valid rows found in CSV." },
        { status: 400 }
      );
    }

    let leadsToImport = leads;
    let skippedLimitCount = 0;
    let leadLimit: number | null = null;
    let insertedCount = leads.length;
    let updatedCount = 0;

    if (isMongoConfigured()) {
      const quotaResult = await filterLeadsWithinWorkspaceQuota(
        workspaceId,
        leads
      );
      leadsToImport = quotaResult.allowedLeads;
      skippedLimitCount = quotaResult.skippedLimitCount;
      leadLimit = quotaResult.quota.leadLimit;

      if (leadsToImport.length === 0) {
        return NextResponse.json(
          {
            error: buildDemoLimitErrorMessage(leadLimit ?? undefined),
            limitReached: true,
            leadLimit,
            currentCount: quotaResult.quota.currentCount,
          },
          { status: 403 }
        );
      }

      const col = await getLeadsCollection();
      const ops = leadsToImport.map((lead) => ({
        updateOne: {
          filter: { workspaceId, dedupeKey: lead.dedupeKey },
          update: { $setOnInsert: lead },
          upsert: true,
        },
      }));
      const res = await col.bulkWrite(ops, { ordered: false });
      insertedCount = res.upsertedCount;
      updatedCount = res.matchedCount;
      if (insertedCount > 0) {
        invalidateOverviewCache(workspaceId);
      }
    }

    return NextResponse.json({
      leads: leadsToImport,
      totalParsed: leads.length,
      insertedCount,
      updatedCount,
      skippedLimitCount,
      limitReached: skippedLimitCount > 0,
      leadLimit,
      storage: isMongoConfigured() ? "mongodb" : "memory_fallback",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Import failed" },
      { status: 500 }
    );
  }
}
