import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { isMongoConfigured } from "@/lib/mongodb";
import { seedDemoWorkspaceData } from "@/lib/seed";

export async function POST() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  try {
    const res = await seedDemoWorkspaceData(auth.user.userId);
    return NextResponse.json({
      ok: true,
      ...res,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load demo data" },
      { status: 500 }
    );
  }
}
