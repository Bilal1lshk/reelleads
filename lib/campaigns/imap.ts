import { ImapFlow } from "imapflow";
import { resolveSmtpConfig } from "@/lib/autopilot/digest";
import {
  addToSuppressionList,
  markLeadRepliedAndStopFollowUps,
} from "@/lib/campaigns/queue";
import { getCampaignEmailsCollection } from "@/lib/mongodb";

function inferImapHost(smtpHost?: string): string | undefined {
  if (!smtpHost) return undefined;
  const h = smtpHost.toLowerCase();
  if (h.includes("gmail")) return "imap.gmail.com";
  if (h.includes("outlook") || h.includes("office365")) return "outlook.office365.com";
  if (h.includes("zoho")) return "imap.zoho.com";
  if (h.startsWith("smtp.")) return `imap.${h.slice(5)}`;
  return undefined;
}

export async function syncImapRepliesForWorkspace(
  workspaceId: string
): Promise<{
  ok: boolean;
  checked: number;
  repliesDetected: number;
  bouncesDetected: number;
  error?: string;
}> {
  const cfg = await resolveSmtpConfig(workspaceId);
  if (!cfg) {
    return {
      ok: false,
      checked: 0,
      repliesDetected: 0,
      bouncesDetected: 0,
      error: "SMTP/IMAP settings are not configured.",
    };
  }

  const imapHost = cfg.imapHost || inferImapHost(cfg.host);
  const imapUser = cfg.imapUser || cfg.user;
  const imapPass = cfg.imapPass || cfg.pass;

  if (!imapHost || !imapUser || !imapPass) {
    return {
      ok: false,
      checked: 0,
      repliesDetected: 0,
      bouncesDetected: 0,
      error:
        "IMAP host/credentials are not configured. Set IMAP Host in Settings -> SMTP Email Digest.",
    };
  }

  const emailsCol = await getCampaignEmailsCollection();
  const sentEmails = await emailsCol
    .find(
      { workspaceId, status: "sent" },
      { projection: { _id: 0, id: 1, toEmail: 1, messageId: 1, leadId: 1, campaignId: 1 } }
    )
    .toArray();

  if (sentEmails.length === 0) {
    return { ok: true, checked: 0, repliesDetected: 0, bouncesDetected: 0 };
  }

  const byToEmail = new Map<string, (typeof sentEmails)[number]>();
  const byMessageId = new Map<string, (typeof sentEmails)[number]>();
  for (const item of sentEmails) {
    byToEmail.set(item.toEmail.toLowerCase(), item);
    if (item.messageId) {
      byMessageId.set(item.messageId.replace(/[<>]/g, "").toLowerCase(), item);
    }
  }

  const client = new ImapFlow({
    host: imapHost,
    port: cfg.imapPort ?? 993,
    secure: cfg.imapSecure ?? true,
    auth: { user: imapUser, pass: imapPass },
    logger: false,
  });

  let checked = 0;
  let repliesDetected = 0;
  let bouncesDetected = 0;

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      for await (const msg of client.fetch(
        { since },
        { envelope: true, headers: ["references", "in-reply-to"] }
      )) {
        checked++;
        const env = msg.envelope;
        const fromAddresses = (env?.from || [])
          .map((f) => f.address?.toLowerCase())
          .filter((a): a is string => Boolean(a));
        const subject = env?.subject || "";
        const inReplyTo = (env?.inReplyTo || "").replace(/[<>]/g, "").toLowerCase();

        const isBounceDsn =
          fromAddresses.some(
            (a) => a.includes("mailer-daemon") || a.includes("postmaster")
          ) ||
          /delivery status notification|undeliverable|returned mail|mail delivery failed/i.test(
            subject
          );

        let matched = inReplyTo ? byMessageId.get(inReplyTo) : undefined;
        if (!matched) {
          for (const fromAddr of fromAddresses) {
            if (byToEmail.has(fromAddr)) {
              matched = byToEmail.get(fromAddr);
              break;
            }
          }
        }

        if (!matched) continue;

        if (isBounceDsn) {
          const nowIso = new Date().toISOString();
          await emailsCol.updateOne(
            { id: matched.id, workspaceId },
            {
              $set: {
                status: "bounced",
                bouncedAt: nowIso,
                lastError: `IMAP bounce detected: ${subject}`,
                updatedAt: nowIso,
              },
            }
          );
          await addToSuppressionList({
            workspaceId,
            email: matched.toEmail,
            reason: "bounced",
            sourceCampaignId: matched.campaignId,
          });
          await emailsCol.updateMany(
            {
              workspaceId,
              campaignId: matched.campaignId,
              leadId: matched.leadId,
              status: "queued",
            },
            {
              $set: {
                status: "cancelled",
                lastError: "Cancelled due to IMAP bounce",
                updatedAt: nowIso,
              },
            }
          );
          bouncesDetected++;
        } else {
          const res = await markLeadRepliedAndStopFollowUps({
            workspaceId,
            campaignEmailId: matched.id,
            detail: `IMAP reply detected: "${subject || "(no subject)"}"`,
          });
          if (res.updatedEmails > 0) repliesDetected++;
        }
      }
    } finally {
      lock.release();
    }
    await client.logout();
    return { ok: true, checked, repliesDetected, bouncesDetected };
  } catch (err) {
    return {
      ok: false,
      checked,
      repliesDetected,
      bouncesDetected,
      error: err instanceof Error ? err.message : "IMAP connection failed",
    };
  }
}
