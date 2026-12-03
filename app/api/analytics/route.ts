import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  getCampaignEmailsCollection,
  getCampaignsCollection,
  getLeadsCollection,
  isMongoConfigured,
} from "@/lib/mongodb";
import { PLATFORM_LABELS } from "@/lib/utils";
import type { LeadPlatform } from "@/types/lead";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  if (!isMongoConfigured()) {
    return NextResponse.json({
      leads: {
        total: 0,
        verifiedEmails: 0,
        riskyEmails: 0,
        avgScore: 0,
        scoreBuckets: [
          { label: "80–100 (High Fit)", count: 0 },
          { label: "60–79 (Good Fit)", count: 0 },
          { label: "40–59 (Moderate)", count: 0 },
          { label: "0–39 (Low)", count: 0 },
        ],
        bySource: [],
        byNiche: [],
        topMatchReasons: [],
      },
      campaigns: {
        totalCampaigns: 0,
        queued: 0,
        sent: 0,
        opened: 0,
        replied: 0,
        bounced: 0,
        failed: 0,
        cancelled: 0,
        openRate: 0,
        replyRate: 0,
        bounceRate: 0,
      },
    });
  }

  try {
    const [leadsCol, campaignsCol, emailsCol] = await Promise.all([
      getLeadsCollection(),
      getCampaignsCollection(),
      getCampaignEmailsCollection(),
    ]);

    const [leads, totalCampaigns, emails] = await Promise.all([
      leadsCol
        .find(
          { workspaceId },
          {
            projection: {
              _id: 0,
              score: 1,
              niche: 1,
              sourcePlatform: 1,
              emailVerification: 1,
              matchReasons: 1,
              status: 1,
            },
          }
        )
        .toArray(),
      campaignsCol.countDocuments({ workspaceId }),
      emailsCol
        .find(
          { workspaceId },
          { projection: { _id: 0, status: 1, openedAt: 1 } }
        )
        .toArray(),
    ]);

    let verifiedEmails = 0;
    let riskyEmails = 0;
    let scoreSum = 0;
    const buckets = [0, 0, 0, 0];
    const sourceMap = new Map<string, number>();
    const nicheMap = new Map<string, number>();
    const reasonMap = new Map<string, number>();

    for (const lead of leads) {
      const s = lead.score ?? 0;
      scoreSum += s;
      if (s >= 80) buckets[0]++;
      else if (s >= 60) buckets[1]++;
      else if (s >= 40) buckets[2]++;
      else buckets[3]++;

      if (lead.emailVerification?.status === "verified") verifiedEmails++;
      else if (lead.emailVerification?.status === "risky") riskyEmails++;

      const src = lead.sourcePlatform || "manual";
      sourceMap.set(src, (sourceMap.get(src) || 0) + 1);

      const n = (lead.niche || "Unspecified").trim();
      nicheMap.set(n, (nicheMap.get(n) || 0) + 1);

      for (const r of lead.matchReasons || []) {
        reasonMap.set(r, (reasonMap.get(r) || 0) + 1);
      }
    }

    let queued = 0;
    let sent = 0;
    let opened = 0;
    let replied = 0;
    let bounced = 0;
    let failed = 0;
    let cancelled = 0;

    for (const em of emails) {
      if (em.status === "queued" || em.status === "sending") queued++;
      else if (em.status === "sent") sent++;
      else if (em.status === "replied") replied++;
      else if (em.status === "bounced") bounced++;
      else if (em.status === "failed") failed++;
      else if (em.status === "cancelled") cancelled++;
      if (em.openedAt) opened++;
    }

    const totalDelivered = sent + replied;
    const openRate =
      totalDelivered > 0 ? Math.round((opened / totalDelivered) * 100) : 0;
    const replyRate =
      totalDelivered > 0 ? Math.round((replied / totalDelivered) * 100) : 0;
    const totalAttempted = totalDelivered + bounced + failed;
    const bounceRate =
      totalAttempted > 0 ? Math.round((bounced / totalAttempted) * 100) : 0;

    return NextResponse.json({
      leads: {
        total: leads.length,
        verifiedEmails,
        riskyEmails,
        avgScore: leads.length > 0 ? Math.round(scoreSum / leads.length) : 0,
        scoreBuckets: [
          { label: "80–100 (High Fit)", count: buckets[0] },
          { label: "60–79 (Good Fit)", count: buckets[1] },
          { label: "40–59 (Moderate)", count: buckets[2] },
          { label: "0–39 (Low)", count: buckets[3] },
        ],
        bySource: Array.from(sourceMap.entries())
          .map(([platform, count]) => ({
            platform,
            label:
              PLATFORM_LABELS[platform as LeadPlatform] || platform,
            count,
          }))
          .sort((a, b) => b.count - a.count),
        byNiche: Array.from(nicheMap.entries())
          .map(([niche, count]) => ({ niche, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
        topMatchReasons: Array.from(reasonMap.entries())
          .map(([reason, count]) => ({ reason, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
      },
      campaigns: {
        totalCampaigns,
        queued,
        sent: totalDelivered,
        opened,
        replied,
        bounced,
        failed,
        cancelled,
        openRate,
        replyRate,
        bounceRate,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Analytics failed" },
      { status: 500 }
    );
  }
}
