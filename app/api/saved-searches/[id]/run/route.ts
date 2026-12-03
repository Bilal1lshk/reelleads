import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { runSavedSearch } from "@/lib/autopilot/run";
import { FEATURE_AUTOPILOT } from "@/lib/config";
import { getSavedSearchesCollection, isMongoConfigured } from "@/lib/mongodb";

export const maxDuration = 60;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!FEATURE_AUTOPILOT) {
    return NextResponse.json(
      { error: "Autopilot feature is disabled" },
      { status: 404 }
    );
  }
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  try {
    const col = await getSavedSearchesCollection();
    const owned = await col.findOne(
      { id, workspaceId: auth.user.userId },
      { projection: { _id: 0, id: 1 } }
    );
    if (!owned) {
      return NextResponse.json(
        { error: "Saved search not found" },
        { status: 404 }
      );
    }

    const origin = req.nextUrl.origin;
    const run = await runSavedSearch(id, { baseUrl: origin });
    return NextResponse.json({ run });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run saved search",
      },
      { status: 500 }
    );
  }
}
