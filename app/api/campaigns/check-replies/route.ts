import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { syncImapRepliesForWorkspace } from "@/lib/campaigns/imap";
import { isMongoConfigured } from "@/lib/mongodb";

export const maxDuration = 60;

export async function POST() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  const res = await syncImapRepliesForWorkspace(auth.user.userId);
  if (!res.ok) {
    return NextResponse.json(res, { status: 400 });
  }
  return NextResponse.json(res);
}
