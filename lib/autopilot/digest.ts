import nodemailer from "nodemailer";
import { decryptSecret } from "@/lib/crypto";
import { getWorkspaceSettingsCollection, isMongoConfigured } from "@/lib/mongodb";
import { PLATFORM_LABELS } from "@/lib/utils";
import type { Lead } from "@/types/lead";

export interface ResolvedSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromName?: string;
  dailyCap: number;
  delaySeconds: number;
  maxRetries: number;
  imapHost?: string;
  imapPort?: number;
  imapSecure?: boolean;
  imapUser?: string;
  imapPass?: string;
  source: "database" | "env";
}

export interface SmtpPublicStatus {
  configured: boolean;
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  fromEmail?: string;
  fromName?: string;
  dailyCap?: number;
  delaySeconds?: number;
  maxRetries?: number;
  imapHost?: string;
  imapPort?: number;
  imapSecure?: boolean;
  imapUser?: string;
  imapConfigured?: boolean;
  source: "database" | "env" | "none";
}

export async function resolveSmtpConfig(
  workspaceId = "default"
): Promise<ResolvedSmtpConfig | null> {
  if (isMongoConfigured()) {
    try {
      const col = await getWorkspaceSettingsCollection();
      const doc = await col.findOne(
        { workspaceId },
        { projection: { _id: 0 } }
      );
      if (doc?.host && doc?.user && doc?.pass && doc?.fromEmail) {
        return {
          host: doc.host,
          port: doc.port || 587,
          secure: Boolean(doc.secure),
          user: doc.user,
          pass: decryptSecret(doc.pass),
          fromEmail: doc.fromEmail,
          fromName: doc.fromName,
          dailyCap: doc.dailyCap ?? 50,
          delaySeconds: doc.delaySeconds ?? 5,
          maxRetries: doc.maxRetries ?? 3,
          imapHost: doc.imapHost,
          imapPort: doc.imapPort ?? 993,
          imapSecure: doc.imapSecure ?? true,
          imapUser: doc.imapUser,
          imapPass: doc.imapPass ? decryptSecret(doc.imapPass) : undefined,
          source: "database",
        };
      }
    } catch {
      // fall through to env
    }
  }

  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const fromEmail =
    process.env.SMTP_FROM?.trim() || process.env.DIGEST_FROM_EMAIL?.trim();
  if (host && user && pass && fromEmail) {
    const port = Number(process.env.SMTP_PORT || 587);
    return {
      host,
      port: Number.isFinite(port) ? port : 587,
      secure: process.env.SMTP_SECURE === "true" || port === 465,
      user,
      pass,
      fromEmail,
      fromName: process.env.SMTP_FROM_NAME?.trim() || "NicheLeads",
      dailyCap: Number(process.env.SMTP_DAILY_CAP || 50),
      delaySeconds: Number(process.env.SMTP_DELAY_SECONDS || 5),
      maxRetries: 3,
      source: "env",
    };
  }

  return null;
}

export async function getSmtpPublicStatus(
  workspaceId = "default"
): Promise<SmtpPublicStatus> {
  const cfg = await resolveSmtpConfig(workspaceId);
  if (!cfg) {
    return { configured: false, source: "none" };
  }
  return {
    configured: true,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    user: cfg.user,
    fromEmail: cfg.fromEmail,
    fromName: cfg.fromName,
    dailyCap: cfg.dailyCap,
    delaySeconds: cfg.delaySeconds,
    maxRetries: cfg.maxRetries,
    imapHost: cfg.imapHost,
    imapPort: cfg.imapPort,
    imapSecure: cfg.imapSecure,
    imapUser: cfg.imapUser,
    imapConfigured: Boolean(cfg.imapHost && (cfg.imapUser || cfg.user) && (cfg.imapPass || cfg.pass)),
    source: cfg.source,
  };
}

function formatSmtpError(err: unknown): { message: string; responseCode?: number } {
  if (!err || typeof err !== "object") {
    return { message: "SMTP send failed" };
  }
  const e = err as {
    message?: string;
    code?: string;
    responseCode?: number;
    response?: string;
    command?: string;
  };
  const parts: string[] = [];
  if (e.code) parts.push(`[${e.code}]`);
  if (e.responseCode) parts.push(`(${e.responseCode})`);
  if (e.message) parts.push(e.message);
  if (e.response && !e.message?.includes(e.response)) {
    parts.push(`— ${e.response}`);
  }
  return {
    message: parts.join(" ").trim() || "SMTP send failed",
    responseCode: typeof e.responseCode === "number" ? e.responseCode : undefined,
  };
}

export async function sendSmtpMail(options: {
  workspaceId?: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  headers?: Record<string, string>;
  verifyConnection?: boolean;
}): Promise<
  | { ok: true; messageId?: string }
  | { ok: false; reason: "no_smtp" | "error"; error?: string; responseCode?: number }
> {
  // Resolve user's workspace SMTP first, then fallback to system "default" / env SMTP
  let cfg = await resolveSmtpConfig(options.workspaceId || "default");
  if (!cfg && options.workspaceId && options.workspaceId !== "default") {
    cfg = await resolveSmtpConfig("default");
  }
  if (!cfg) {
    // Optional Resend fallback if someone configured RESEND_API_KEY
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const resendFrom =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      process.env.DIGEST_FROM_EMAIL?.trim();
    if (resendKey && resendFrom) {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [options.to],
            subject: options.subject,
            text: options.text,
            ...(options.html ? { html: options.html } : {}),
          }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          id?: string;
          message?: string;
        };
        if (res.ok) return { ok: true, messageId: body.id };
        return {
          ok: false,
          reason: "error",
          error: body.message || `Resend failed (${res.status})`,
          responseCode: res.status,
        };
      } catch (err) {
        return {
          ok: false,
          reason: "error",
          error: err instanceof Error ? err.message : "Resend request failed",
        };
      }
    }
    return { ok: false, reason: "no_smtp" };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });

    if (options.verifyConnection) {
      await transporter.verify();
    }

    const from = cfg.fromName
      ? `${cfg.fromName} <${cfg.fromEmail}>`
      : cfg.fromEmail;

    const info = await transporter.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      text: options.text,
      ...(options.html ? { html: options.html } : {}),
      ...(options.headers ? { headers: options.headers } : {}),
    });

    return { ok: true, messageId: info.messageId };
  } catch (err) {
    const formatted = formatSmtpError(err);
    return {
      ok: false,
      reason: "error",
      error: formatted.message,
      responseCode: formatted.responseCode,
    };
  }
}

export async function sendAutopilotDigestEmail(params: {
  workspaceId: string;
  to?: string;
  searchName: string;
  newLeads: Lead[];
  baseUrl?: string;
}): Promise<{
  status: "sent" | "skipped_zero" | "skipped_no_smtp" | "failed";
  error?: string;
}> {
  if (!params.to?.trim()) {
    return { status: "skipped_no_smtp", error: "No digest email configured" };
  }
  if (params.newLeads.length === 0) {
    return { status: "skipped_zero" };
  }

  const baseUrl = (
    params.baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  const top10 = [...params.newLeads]
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 10);

  const subject = `${params.newLeads.length} new leads found today`;

  const lines = top10.map((lead, idx) => {
    const sourceLabel = lead.sourcePlatform
      ? PLATFORM_LABELS[lead.sourcePlatform] || lead.sourcePlatform
      : "Web";
    const reason = lead.whyThisLead || "Matched target criteria";
    return `${idx + 1}. ${lead.name} (${sourceLabel} · Score ${lead.score})\n   ${reason}\n   Open: ${baseUrl}/leads`;
  });

  const text = [
    `Autopilot search "${params.searchName}" found ${params.newLeads.length} new leads.`,
    "",
    ...lines,
    "",
    `View all fresh leads today: ${baseUrl}/leads`,
  ].join("\n");

  const res = await sendSmtpMail({
    workspaceId: params.workspaceId,
    to: params.to.trim(),
    subject,
    text,
  });

  if (res.ok) return { status: "sent" };
  if (res.reason === "no_smtp") return { status: "skipped_no_smtp" };
  return { status: "failed", error: res.error };
}
