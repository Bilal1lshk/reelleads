import { NextRequest, NextResponse } from "next/server";
import { getCampaignEmailsCollection, isMongoConfigured } from "@/lib/mongodb";

// 1x1 transparent GIF
const TRANSPARENT_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (id && isMongoConfigured()) {
    try {
      const col = await getCampaignEmailsCollection();
      const nowIso = new Date().toISOString();
      await col.updateOne(
        { id },
        [
          {
            $set: {
              openedAt: { $ifNull: ["$openedAt", nowIso] },
              openCount: { $add: [{ $ifNull: ["$openCount", 0] }, 1] },
              updatedAt: nowIso,
            },
          },
        ]
      );
    } catch {
      // Never fail pixel response
    }
  }

  return new NextResponse(TRANSPARENT_GIF, {
    status: 200,
    headers: {
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    },
  });
}
