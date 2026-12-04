import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { markLeadRepliedAndStopFollowUps } from "@/lib/campaigns/queue";
import {
  getCampaignEmailsCollection,
  getCampaignsCollection,
  isMongoConfigured,
} from "@/lib/mongodb";

const patchCampaignSchema = z.object({
  status: z.enum(["running", "paused"]).optional(),
  markRepliedEmailId: z.string().trim().min(1).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  if (!isMongoConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const { id } = await context.params;
  try {
    const [campaignsCol, emailsCol] = await Promise.all([
      getCampaignsCollection(),
      getCampaignEmailsCollection(),
    ]);

    const campaign = await campaignsCol.findOne(
      { id, workspaceId },
      { projection: { _id: 0 } }
    );
    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    const emails = await emailsCol
      .find({ campaignId: id, workspaceId }, { projection: { _id: 0 } })
      .sort({ step: 1, scheduledFor: 1 })
      .limit(500)
      .toArray();

    return NextResponse.json({ campaign, emails });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load campaign" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  if (!isMongoConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const { id } = await context.params;
  try {
    const raw = await req.json().catch(() => null);
    const parsed = patchCampaignSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update" },
        { status: 400 }
      );
    }

    if (parsed.data.markRepliedEmailId) {
      const res = await markLeadRepliedAndStopFollowUps({
        workspaceId,
        campaignEmailId: parsed.data.markRepliedEmailId,
        detail: "Marked as replied in campaign dashboard — follow-ups stopped",
      });
      return NextResponse.json({ ok: true, ...res });
    }

    if (parsed.data.status) {
      const campaignsCol = await getCampaignsCollection();
      const updated = await campaignsCol.findOneAndUpdate(
        { id, workspaceId },
        {
          $set: {
            status: parsed.data.status,
            updatedAt: new Date().toISOString(),
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      if (!updated) {
        return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
      }
      return NextResponse.json({ campaign: updated });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update campaign" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  if (!isMongoConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const { id } = await context.params;
  try {
    const [campaignsCol, emailsCol] = await Promise.all([
      getCampaignsCollection(),
      getCampaignEmailsCollection(),
    ]);
    await Promise.all([
      campaignsCol.deleteOne({ id, workspaceId }),
      emailsCol.deleteMany({ campaignId: id, workspaceId }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete campaign" },
      { status: 500 }
    );
  }
}
