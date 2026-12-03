import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { addToSuppressionList } from "@/lib/campaigns/queue";
import { getSuppressionCollection, isMongoConfigured } from "@/lib/mongodb";

const addSuppressionSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  reason: z.enum(["unsubscribed", "bounced", "manual"]).default("manual"),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isMongoConfigured()) {
    return NextResponse.json({ entries: [] });
  }

  const col = await getSuppressionCollection();
  const entries = await col
    .find({ workspaceId: auth.user.userId }, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();

  return NextResponse.json({ entries });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  const raw = await req.json().catch(() => null);
  const parsed = addSuppressionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid email" },
      { status: 400 }
    );
  }

  await addToSuppressionList({
    workspaceId: auth.user.userId,
    email: parsed.data.email,
    reason: parsed.data.reason,
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  if (!isMongoConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const col = await getSuppressionCollection();
  await col.deleteOne({ id, workspaceId: auth.user.userId });
  return NextResponse.json({ ok: true });
}
