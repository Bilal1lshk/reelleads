import {
  buildDedupeKey,
  getLeadsCollection,
  getPendingLeadsCollection,
  getSearchRunsCollection,
  isMongoConfigured,
} from "@/lib/mongodb";
import { normalizeLinkedInProfileUrl } from "@/lib/connectors/linkedin-search-utils";
import type { Lead, PendingLead, SourceStat } from "@/types/lead";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export async function stagePendingLeads(params: {
  leads: Lead[];
  workspaceId?: string;
  searchRunId: string;
  sourceStats?: SourceStat[];
  complete?: boolean;
}): Promise<{
  searchRunId: string;
  pendingCount: number;
  duplicateCount: number;
}> {
  const workspaceId = params.workspaceId || "default";
  if (!isMongoConfigured() || (params.leads.length === 0 && !params.complete)) {
    return {
      searchRunId: params.searchRunId,
      pendingCount: 0,
      duplicateCount: 0,
    };
  }

  const [leadsCol, pendingCol, runsCol] = await Promise.all([
    getLeadsCollection(),
    getPendingLeadsCollection(),
    getSearchRunsCollection(),
  ]);

  const keys = params.leads.map((l) => l.dedupeKey || buildDedupeKey(l));
  const profileUrlPatterns = params.leads
    .filter((lead) => lead.sourcePlatform === "linkedin" && lead.sourceUrl)
    .map((lead) => {
      const profileUrl = normalizeLinkedInProfileUrl(lead.sourceUrl);
      const slug = profileUrl
        ? decodeURIComponent(new URL(profileUrl).pathname.split("/")[2] || "")
        : "";
      return slug
        ? new RegExp(
            `^(?:https?:\\/\\/)?(?:www\\.)?linkedin\\.com\\/in\\/${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?#]|$)`,
            "i"
          )
        : undefined;
    })
    .filter((pattern): pattern is RegExp => Boolean(pattern));
  const existingDocs = await leadsCol
    .find(
      {
        workspaceId,
        $or: [
          { dedupeKey: { $in: keys } },
          ...profileUrlPatterns.map((pattern) => ({ sourceUrl: pattern })),
        ],
      },
      {
        projection: {
          _id: 0,
          id: 1,
          dedupeKey: 1,
          sourceUrl: 1,
          sourcePlatform: 1,
        },
      }
    )
    .toArray();

  const existingByKey = new Map<string, string>();
  for (const doc of existingDocs) {
    const key = doc.dedupeKey || buildDedupeKey(doc);
    existingByKey.set(key, doc.id);
  }

  const existingPending = await pendingCol
    .find(
      {
        workspaceId,
        searchRunId: params.searchRunId,
        "lead.dedupeKey": { $in: keys },
      },
      { projection: { _id: 0, id: 1, lead: 1 } }
    )
    .toArray();
  const pendingByKey = new Map(
    existingPending.map((doc) => [doc.lead.dedupeKey, doc])
  );

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresAt = new Date(now + SEVEN_DAYS_MS);

  let duplicateCount = 0;
  const pendingDocs: PendingLead[] = [];
  const updates: Promise<unknown>[] = [];
  for (let idx = 0; idx < params.leads.length; idx += 1) {
    const lead = params.leads[idx];
    const dedupeKey = keys[idx];
    const duplicateOfId = existingByKey.get(dedupeKey);
    if (duplicateOfId) duplicateCount += 1;
    const stagedLead = {
      ...lead,
      workspaceId,
      dedupeKey,
    };
    const priorPending = pendingByKey.get(dedupeKey);
    if (priorPending) {
      const priorLead = priorPending.lead;
      const refreshedLead = {
        ...priorLead,
        ...stagedLead,
        notes: stagedLead.notes ?? priorLead.notes,
        tags: stagedLead.tags ?? priorLead.tags,
        status: priorLead.status,
        noteEntries: priorLead.noteEntries,
        activity: priorLead.activity,
        nextFollowUpAt: priorLead.nextFollowUpAt,
        lastContactedAt: priorLead.lastContactedAt,
      };
      const pendingUpdate: Partial<PendingLead> = { lead: refreshedLead };
      if (duplicateOfId) pendingUpdate.duplicateOfId = duplicateOfId;
      updates.push(
        pendingCol.updateOne(
          { id: priorPending.id, workspaceId },
          { $set: pendingUpdate }
        )
      );
      continue;
    }

    pendingDocs.push({
      id: `pend-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      workspaceId,
      searchRunId: params.searchRunId,
      lead: stagedLead,
      reviewStatus: "pending",
      duplicateOfId,
      createdAt: nowIso,
      expiresAt,
    });
  }

  await Promise.all(updates);
  if (pendingDocs.length > 0) {
    await pendingCol.insertMany(pendingDocs);
  }

  if (params.complete) {
    await pendingCol.deleteMany({
      workspaceId,
      searchRunId: params.searchRunId,
      reviewStatus: "pending",
      "lead.dedupeKey": { $nin: keys },
    });
  }

  const pendingCount = await pendingCol.countDocuments({
    workspaceId,
    searchRunId: params.searchRunId,
    reviewStatus: "pending",
  });
  await runsCol
    .updateOne(
      { id: params.searchRunId },
      {
        $set: {
          pendingCount,
        },
      }
    )
    .catch(() => {});

  return {
    searchRunId: params.searchRunId,
    pendingCount,
    duplicateCount,
  };
}
