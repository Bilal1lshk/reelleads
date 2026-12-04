import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { processWorkspaceEmailQueue } from "@/lib/campaigns/queue";
import { isMongoConfigured } from "@/lib/mongodb";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      campaignId?: string;
      batchSize?: number;
    };

    const result = await processWorkspaceEmailQueue(auth.user.userId, {
      campaignId: body.campaignId,
      batchSize: Math.min(10, Math.max(1, body.batchSize ?? 5)),
      baseUrl: req.nextUrl.origin,
      respectDelay: true,
    });

    if (result.error) {
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Queue processing failed" },
      { status: 500 }
    );
  }
}
