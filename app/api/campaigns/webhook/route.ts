import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import {
  addToSuppressionList,
  markLeadRepliedAndStopFollowUps,
} from "@/lib/campaigns/queue";
import { getCampaignEmailsCollection, isMongoConfigured } from "@/lib/mongodb";

const webhookSchema = z.object({
  event: z.enum(["reply", "bounce", "open"]),
  email: z.string().trim().email().optional(),
  messageId: z.string().trim().optional(),
  campaignEmailId: z.string().trim().optional(),
  reason: z.string().trim().max(300).optional(),
});

export async function POST(req: NextRequest) {
  if (!isMongoConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  // Authorize either by WEBHOOK_SECRET header or authenticated session
  const webhookSecret = process.env.WEBHOOK_SECRET?.trim();
  const headerSecret = req.headers.get("x-webhook-secret")?.trim();
  const session = await getSessionUser();

  if (webhookSecret) {
    if (headerSecret !== webhookSecret && !session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = webhookSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid webhook payload" },
        { status: 400 }
      );
    }

    const emailsCol = await getCampaignEmailsCollection();
    const { event, email, messageId, campaignEmailId, reason } = parsed.data;

    const filter: Record<string, unknown> = {};
    if (session) filter.workspaceId = session.userId;
    if (campaignEmailId) filter.id = campaignEmailId;
    else if (messageId) filter.messageId = messageId;
    else if (email) filter.toEmail = email.toLowerCase();
    else {
      return NextResponse.json(
        { error: "Provide campaignEmailId, messageId, or email" },
        { status: 400 }
      );
    }

    const target = await emailsCol.findOne(filter, { projection: { _id: 0 } });
    if (!target) {
      return NextResponse.json({ ok: true, matched: false });
    }

    const nowIso = new Date().toISOString();

    if (event === "open") {
      await emailsCol.updateOne(
        { id: target.id, workspaceId: target.workspaceId },
        {
          $set: { openedAt: target.openedAt || nowIso, updatedAt: nowIso },
          $inc: { openCount: 1 },
        }
      );
      return NextResponse.json({ ok: true, matched: true, event: "open" });
    }

    if (event === "reply") {
      const res = await markLeadRepliedAndStopFollowUps({
        workspaceId: target.workspaceId,
        campaignEmailId: target.id,
        detail: reason || "Reply webhook received — follow-ups stopped",
      });
      return NextResponse.json({ ok: true, matched: true, event: "reply", ...res });
    }

    // Bounce
    await emailsCol.updateOne(
      { id: target.id, workspaceId: target.workspaceId },
      {
        $set: {
          status: "bounced",
          bouncedAt: nowIso,
          lastError: reason || "Bounce webhook received",
          updatedAt: nowIso,
        },
      }
    );
    await addToSuppressionList({
      workspaceId: target.workspaceId,
      email: target.toEmail,
      reason: "bounced",
      sourceCampaignId: target.campaignId,
    });
    await emailsCol.updateMany(
      {
        workspaceId: target.workspaceId,
        campaignId: target.campaignId,
        leadId: target.leadId,
        status: "queued",
      },
      {
        $set: {
          status: "cancelled",
          lastError: "Cancelled due to bounce",
          updatedAt: nowIso,
        },
      }
    );

    return NextResponse.json({ ok: true, matched: true, event: "bounce" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook failed" },
      { status: 500 }
    );
  }
}
