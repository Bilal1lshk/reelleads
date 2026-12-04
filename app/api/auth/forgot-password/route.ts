import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashResetToken } from "@/lib/auth";
import { sendSmtpMail } from "@/lib/autopilot/digest";
import {
  getPasswordResetsCollection,
  getUsersCollection,
  isMongoConfigured,
} from "@/lib/mongodb";

const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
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
    const parsed = forgotSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const usersCol = await getUsersCollection();
    const user = await usersCol.findOne(
      { email },
      { projection: { _id: 0, id: 1, email: 1, name: 1 } }
    );

    if (!user) {
      // Avoid enumerating user accounts
      return NextResponse.json({
        ok: true,
        message:
          "If an account exists for that email, a password reset link has been sent.",
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashResetToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour

    const resetsCol = await getPasswordResetsCollection();
    await resetsCol.insertOne({
      id: `rst_${crypto.randomUUID()}`,
      userId: user.id,
      email: user.email,
      tokenHash,
      expiresAt,
      createdAt: now.toISOString(),
    });

    const baseUrl = (
      process.env.NEXT_PUBLIC_APP_URL?.trim() || req.nextUrl.origin
    ).replace(/\/+$/, "");
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(
      rawToken
    )}`;

    const mailRes = await sendSmtpMail({
      workspaceId: user.id,
      to: user.email,
      subject: "Reset your NicheLeads password",
      text: [
        `Hi ${user.name},`,
        "",
        "We received a request to reset your NicheLeads password.",
        `Reset your password using this link (valid for 1 hour): ${resetUrl}`,
        "",
        "If you did not request this change, you can safely ignore this email.",
      ].join("\n"),
    });

    if (!mailRes.ok) {
      return NextResponse.json(
        {
          error:
            mailRes.reason === "no_smtp"
              ? "SMTP is not configured for sending password reset emails. Configure SMTP in Settings or .env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM)."
              : `SMTP failed to send reset email: ${mailRes.error}`,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      message:
        "If an account exists for that email, a password reset link has been sent.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to process password reset",
      },
      { status: 500 }
    );
  }
}
