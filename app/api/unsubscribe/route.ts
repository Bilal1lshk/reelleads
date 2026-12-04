import { NextRequest, NextResponse } from "next/server";
import { addToSuppressionList } from "@/lib/campaigns/queue";
import { verifyUnsubscribeToken } from "@/lib/crypto";
import {
  getCampaignEmailsCollection,
  getLeadsCollection,
  isMongoConfigured,
} from "@/lib/mongodb";

async function processUnsubscribe(token: string) {
  const payload = verifyUnsubscribeToken(token);
  if (!payload) {
    return { ok: false as const, error: "Invalid or tampered unsubscribe link." };
  }

  if (isMongoConfigured()) {
    const nowIso = new Date().toISOString();
    await addToSuppressionList({
      workspaceId: payload.workspaceId,
      email: payload.email,
      reason: "unsubscribed",
    });

    const [emailsCol, leadsCol] = await Promise.all([
      getCampaignEmailsCollection(),
      getLeadsCollection(),
    ]);

    await emailsCol.updateMany(
      {
        workspaceId: payload.workspaceId,
        toEmail: payload.email,
        status: "queued",
      },
      {
        $set: {
          status: "cancelled",
          lastError: "Recipient unsubscribed",
          updatedAt: nowIso,
        },
      }
    );

    await leadsCol.updateMany(
      { workspaceId: payload.workspaceId, email: payload.email },
      {
        $push: {
          activity: {
            id: `act-${Date.now()}-unsub`,
            type: "note_added",
            detail: "Recipient unsubscribed via email link",
            at: nowIso,
          },
        },
      }
    );
  }

  return { ok: true as const, email: payload.email };
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() || "";
  const res = await processUnsubscribe(token);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, email: res.email });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  const token = body.token?.trim() || "";
  const res = await processUnsubscribe(token);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, email: res.email });
}
