import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { getSmtpPublicStatus, sendSmtpMail } from "@/lib/autopilot/digest";
import { encryptSecret } from "@/lib/crypto";
import { getWorkspaceSettingsCollection, isMongoConfigured } from "@/lib/mongodb";

const saveSmtpSchema = z.object({
  host: z.string().trim().min(1, "SMTP host is required").max(200),
  port: z.number().int().min(1).max(65535).default(587),
  secure: z.boolean().default(false),
  user: z.string().trim().min(1, "SMTP username is required").max(200),
  pass: z.string().max(400).optional(),
  fromEmail: z.string().trim().email("Valid From email is required"),
  fromName: z.string().trim().max(100).optional(),
  dailyCap: z.number().int().min(1).max(1000).default(50),
  delaySeconds: z.number().int().min(1).max(300).default(5),
  maxRetries: z.number().int().min(1).max(10).default(3),
  imapHost: z.string().trim().max(200).optional(),
  imapPort: z.number().int().min(1).max(65535).optional(),
  imapSecure: z.boolean().optional(),
  imapUser: z.string().trim().max(200).optional(),
  imapPass: z.string().max(400).optional(),
});

const testSmtpSchema = z.object({
  to: z.string().trim().email("Valid test recipient email is required"),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const status = await getSmtpPublicStatus(auth.user.userId);
  return NextResponse.json(status);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = saveSmtpSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid SMTP settings" },
        { status: 400 }
      );
    }

    const col = await getWorkspaceSettingsCollection();
    const existing = await col.findOne(
      { workspaceId },
      { projection: { _id: 0, pass: 1, imapPass: 1 } }
    );

    const rawPass = parsed.data.pass?.trim();
    const finalPass = rawPass
      ? encryptSecret(rawPass)
      : existing?.pass;

    if (!finalPass) {
      return NextResponse.json(
        { error: "SMTP password is required" },
        { status: 400 }
      );
    }

    const rawImapPass = parsed.data.imapPass?.trim();
    const finalImapPass = rawImapPass
      ? encryptSecret(rawImapPass)
      : existing?.imapPass;

    const nowIso = new Date().toISOString();
    const setFields: Record<string, unknown> = {
      workspaceId,
      host: parsed.data.host,
      port: parsed.data.port,
      secure: parsed.data.secure,
      user: parsed.data.user,
      pass: finalPass,
      fromEmail: parsed.data.fromEmail,
      fromName: parsed.data.fromName,
      dailyCap: parsed.data.dailyCap,
      delaySeconds: parsed.data.delaySeconds,
      maxRetries: parsed.data.maxRetries,
      updatedAt: nowIso,
    };

    if (parsed.data.imapHost !== undefined) {
      setFields.imapHost = parsed.data.imapHost || undefined;
    }
    if (parsed.data.imapPort !== undefined) {
      setFields.imapPort = parsed.data.imapPort;
    }
    if (parsed.data.imapSecure !== undefined) {
      setFields.imapSecure = parsed.data.imapSecure;
    }
    if (parsed.data.imapUser !== undefined) {
      setFields.imapUser = parsed.data.imapUser || undefined;
    }
    if (finalImapPass) {
      setFields.imapPass = finalImapPass;
    }

    await col.updateOne(
      { workspaceId },
      { $set: setFields },
      { upsert: true }
    );

    const status = await getSmtpPublicStatus(workspaceId);
    return NextResponse.json(status);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save SMTP" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const workspaceId = auth.user.userId;

  try {
    const raw = await req.json();
    const parsed = testSmtpSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid test email" },
        { status: 400 }
      );
    }

    const res = await sendSmtpMail({
      workspaceId,
      to: parsed.data.to,
      subject: "NicheLeads SMTP test email",
      text: "Your NicheLeads SMTP settings are verified and working for campaigns, password resets, and Autopilot digests.",
      verifyConnection: true,
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          error:
            res.reason === "no_smtp"
              ? "SMTP is not configured yet. Save your SMTP settings first."
              : res.error || "Failed to send test email",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, messageId: res.messageId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send test email" },
      { status: 500 }
    );
  }
}
