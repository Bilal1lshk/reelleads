import { NextRequest, NextResponse } from "next/server";
import { syncImapRepliesForWorkspace } from "@/lib/campaigns/imap";
import { processWorkspaceEmailQueue } from "@/lib/campaigns/queue";
import { getCampaignsCollection, isMongoConfigured } from "@/lib/mongodb";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "MONGODB_URI is not configured" },
      { status: 503 }
    );
  }

  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 500 }
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const headerSecret = req.headers.get("x-cron-secret") || "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (bearer !== cronSecret && headerSecret !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const campaignsCol = await getCampaignsCollection();
    const workspaceIds = await campaignsCol.distinct("workspaceId", {
      status: "running",
    });

    const results = [];
    for (const wsId of workspaceIds) {
      const imapRes = await syncImapRepliesForWorkspace(wsId).catch(() => null);
      const queueRes = await processWorkspaceEmailQueue(wsId, {
        batchSize: 10,
        baseUrl: req.nextUrl.origin,
        respectDelay: true,
      });
      results.push({
        workspaceId: wsId,
        imap: imapRes,
        queue: queueRes,
      });
    }

    return NextResponse.json({ ok: true, workspacesProcessed: results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Campaign cron failed" },
      { status: 500 }
    );
  }
}
