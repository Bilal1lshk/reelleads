import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { sendSmtpMail } from "@/lib/autopilot/digest";

const sendEmailSchema = z.object({
  to: z.string().trim().email("Valid recipient email is required"),
  subject: z.string().trim().min(1, "Subject is required").max(200),
  body: z.string().trim().min(1, "Email body is required").max(10000),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  try {
    const json = await req.json();
    const parsed = sendEmailSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email payload" },
        { status: 400 }
      );
    }

    const res = await sendSmtpMail({
      workspaceId: auth.user.userId,
      to: parsed.data.to,
      subject: parsed.data.subject,
      text: parsed.data.body,
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          configured: res.reason !== "no_smtp",
          error:
            res.reason === "no_smtp"
              ? "Configure your SMTP settings in Settings (or Campaigns) before sending."
              : res.error || "SMTP send failed",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, id: res.messageId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send email" },
      { status: 500 }
    );
  }
}
