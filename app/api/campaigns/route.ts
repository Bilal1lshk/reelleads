import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { resolveSmtpConfig } from "@/lib/autopilot/digest";
import { createCampaignAndQueue } from "@/lib/campaigns/queue";
import {
  getCampaignEmailsCollection,
  getCampaignsCollection,
  getSuppressionCollection,
  isMongoConfigured,
} from "@/lib/mongodb";

const createCampaignSchema = z.object({
  name: z.string().trim().min(1, "Campaign name is required").max(120),
  subject: z.string().trim().min(1, "Subject is required").max(200),
  body: z.string().trim().min(1, "Email body is required").max(10000),
  useAiPitch: z.boolean().default(false),
  leadIds: z.array(z.string().trim().min(1)).min(1, "Select at least one lead"),
  delaySeconds: z.number().int().min(1).max(300).default(5),
  dailyCap: z.number().int().min(1).max(1000).default(50),
  followUps: z
    .array(
      z.object({
        step: z.number().int().min(1).max(10),
        delayDays: z.number().int().min(1).max(60),
        subject: z.string().trim().min(1).max(200),
        body: z.string().trim().min(1).max(10000),
      })
    )
    .max(5)
    .default([]),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  if (!isMongoConfigured()) {
    return NextResponse.json({
      campaigns: [],
      countsByCampaign: {},
      totals: {
        queued: 0,
        sent: 0,
        failed: 0,
        bounced: 0,
        replied: 0,
        opened: 0,
        cancelled: 0,
      },
      sentToday: 0,
      dailyCap: 50,
      suppressionCount: 0,
    });
  }

  try {
    const [campaignsCol, emailsCol, supCol, smtpCfg] = await Promise.all([
      getCampaignsCollection(),
      getCampaignEmailsCollection(),
      getSuppressionCollection(),
      resolveSmtpConfig(workspaceId),
    ]);

    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const [campaigns, allEmails, sentToday, suppressionCount] = await Promise.all([
      campaignsCol
        .find({ workspaceId }, { projection: { _id: 0 } })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
      emailsCol
        .find(
          { workspaceId },
          {
            projection: {
              _id: 0,
              campaignId: 1,
              status: 1,
              openedAt: 1,
            },
          }
        )
        .toArray(),
      emailsCol.countDocuments({
        workspaceId,
        status: { $in: ["sent", "replied"] },
        sentAt: { $gte: startOfDay.toISOString() },
      }),
      supCol.countDocuments({ workspaceId }),
    ]);

    const emptyCounts = () => ({
      queued: 0,
      sending: 0,
      sent: 0,
      failed: 0,
      bounced: 0,
      replied: 0,
      cancelled: 0,
      opened: 0,
    });

    const countsByCampaign: Record<string, ReturnType<typeof emptyCounts>> = {};
    const totals = emptyCounts();

    for (const em of allEmails) {
      if (!countsByCampaign[em.campaignId]) {
        countsByCampaign[em.campaignId] = emptyCounts();
      }
      const c = countsByCampaign[em.campaignId];
      if (em.status in c) {
        c[em.status as keyof typeof c] += 1;
        totals[em.status as keyof typeof totals] += 1;
      }
      if (em.openedAt) {
        c.opened += 1;
        totals.opened += 1;
      }
    }

    return NextResponse.json({
      campaigns,
      countsByCampaign,
      totals,
      sentToday,
      dailyCap: smtpCfg?.dailyCap ?? 50,
      suppressionCount,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load campaigns",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = createCampaignSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid campaign payload" },
        { status: 400 }
      );
    }

    const smtpCfg = await resolveSmtpConfig(workspaceId);
    const res = await createCampaignAndQueue({
      workspaceId,
      name: parsed.data.name,
      subject: parsed.data.subject,
      body: parsed.data.body,
      useAiPitch: parsed.data.useAiPitch,
      leadIds: parsed.data.leadIds,
      followUps: parsed.data.followUps,
      delaySeconds: parsed.data.delaySeconds,
      dailyCap: Math.min(parsed.data.dailyCap, smtpCfg?.dailyCap ?? 1000),
      senderName: smtpCfg?.fromName || auth.user.name,
    });

    if (res.queuedCount === 0) {
      return NextResponse.json(
        {
          error:
            "No eligible recipients to queue (all selected leads were invalid or on your suppression list).",
          ...res,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to create campaign",
      },
      { status: 500 }
    );
  }
}
