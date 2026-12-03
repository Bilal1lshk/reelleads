import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, hashResetToken } from "@/lib/auth";
import {
  getPasswordResetsCollection,
  getUsersCollection,
  isMongoConfigured,
} from "@/lib/mongodb";

const resetSchema = z.object({
  token: z.string().trim().min(10, "Invalid or missing reset token"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export async function POST(req: NextRequest) {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = resetSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset payload" },
        { status: 400 }
      );
    }

    const tokenHash = hashResetToken(parsed.data.token);
    const resetsCol = await getPasswordResetsCollection();
    const record = await resetsCol.findOne({ tokenHash });

    if (!record || record.usedAt) {
      return NextResponse.json(
        { error: "This reset link is invalid or has already been used." },
        { status: 400 }
      );
    }

    if (new Date(record.expiresAt).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "This reset link has expired. Please request a new one." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const usersCol = await getUsersCollection();
    const passwordHash = await hashPassword(parsed.data.password);

    const updated = await usersCol.updateOne(
      { id: record.userId },
      { $set: { passwordHash, updatedAt: nowIso } }
    );

    if (updated.matchedCount === 0) {
      return NextResponse.json(
        { error: "User account not found." },
        { status: 404 }
      );
    }

    await resetsCol.updateOne(
      { tokenHash },
      { $set: { usedAt: nowIso } }
    );

    return NextResponse.json({
      ok: true,
      message: "Password updated successfully. You can now sign in.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to reset password",
      },
      { status: 500 }
    );
  }
}
