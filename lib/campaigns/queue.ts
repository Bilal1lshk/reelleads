import crypto from "node:crypto";
import { resolveSmtpConfig, sendSmtpMail } from "@/lib/autopilot/digest";
import { createUnsubscribeToken } from "@/lib/crypto";
import {
  buildCampaignEmailContent,
  renderCampaignTemplate,
} from "@/lib/campaigns/template";
import { isValidEmailSyntax } from "@/lib/quality/email-verify";
import {
  getCampaignEmailsCollection,
  getCampaignsCollection,
  getLeadsCollection,
  getSuppressionCollection,
} from "@/lib/mongodb";
import type {
  Campaign,
  CampaignEmail,
  CampaignFollowUpStep,
  Lead,
} from "@/types/lead";

function startOfUtcDayIso(): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

function isBounceError(message?: string, responseCode?: number): boolean {
  if (responseCode && [550, 551, 552, 553, 554].includes(responseCode)) {
    return true;
  }
  const lower = (message || "").toLowerCase();
  return (
    lower.includes("5.1.1") ||
    lower.includes("user unknown") ||
    lower.includes("no such user") ||
    lower.includes("mailbox unavailable") ||
    lower.includes("recipient address rejected") ||
    lower.includes("does not exist")
  );
}

export async function addToSuppressionList(params: {
  workspaceId: string;
  email: string;
  reason: "unsubscribed" | "bounced" | "manual";
  sourceCampaignId?: string;
}): Promise<void> {
  const col = await getSuppressionCollection();
  const normalized = params.email.trim().toLowerCase();
  if (!normalized) return;
  await col.updateOne(
    { workspaceId: params.workspaceId, email: normalized },
    {
      $setOnInsert: {
        id: `sup_${crypto.randomUUID()}`,
        workspaceId: params.workspaceId,
        email: normalized,
        createdAt: new Date().toISOString(),
      },
      $set: {
        reason: params.reason,
        ...(params.sourceCampaignId
          ? { sourceCampaignId: params.sourceCampaignId }
          : {}),
      },
    },
    { upsert: true }
  );
}

export async function markLeadRepliedAndStopFollowUps(params: {
  workspaceId: string;
  leadId?: string;
  email?: string;
  campaignEmailId?: string;
  detail?: string;
}): Promise<{ updatedEmails: number; cancelledFollowUps: number }> {
  const emailsCol = await getCampaignEmailsCollection();
  const leadsCol = await getLeadsCollection();
  const nowIso = new Date().toISOString();

  const matchFilter: Record<string, unknown> = {
    workspaceId: params.workspaceId,
    status: { $in: ["sent", "queued"] },
  };
  if (params.campaignEmailId) {
    matchFilter.id = params.campaignEmailId;
  } else if (params.leadId) {
    matchFilter.leadId = params.leadId;
  } else if (params.email) {
    matchFilter.toEmail = params.email.trim().toLowerCase();
  } else {
    return { updatedEmails: 0, cancelledFollowUps: 0 };
  }

  const matched = await emailsCol
    .find(matchFilter, { projection: { _id: 0, leadId: 1, toEmail: 1, step: 1, status: 1 } })
    .toArray();

  if (matched.length === 0) {
    return { updatedEmails: 0, cancelledFollowUps: 0 };
  }

  const targetLeadIds = Array.from(new Set(matched.map((m) => m.leadId)));
  const targetEmails = Array.from(new Set(matched.map((m) => m.toEmail)));

  // Mark sent message(s) as replied
  const repliedRes = await emailsCol.updateMany(
    {
      workspaceId: params.workspaceId,
      ...(params.campaignEmailId
        ? { id: params.campaignEmailId }
        : {
            $or: [
              { leadId: { $in: targetLeadIds } },
              { toEmail: { $in: targetEmails } },
            ],
          }),
      status: "sent",
    },
    {
      $set: {
        status: "replied",
        repliedAt: nowIso,
        updatedAt: nowIso,
      },
    }
  );

  // Cancel all remaining queued follow-ups for these leads/emails
  const cancelRes = await emailsCol.updateMany(
    {
      workspaceId: params.workspaceId,
      $or: [
        { leadId: { $in: targetLeadIds } },
        { toEmail: { $in: targetEmails } },
      ],
      status: "queued",
    },
    {
      $set: {
        status: "cancelled",
        lastError: "Follow-up stopped automatically after reply",
        updatedAt: nowIso,
      },
    }
  );

  await leadsCol.updateMany(
    { workspaceId: params.workspaceId, id: { $in: targetLeadIds } },
    {
      $set: { status: "replied" },
      $push: {
        activity: {
          id: `act-${Date.now()}-reply`,
          type: "status_change",
          to: "replied",
          detail: params.detail || "Lead replied — follow-ups stopped",
          at: nowIso,
        },
      },
    }
  );

  return {
    updatedEmails: repliedRes.modifiedCount,
    cancelledFollowUps: cancelRes.modifiedCount,
  };
}

export async function createCampaignAndQueue(params: {
  workspaceId: string;
  name: string;
  subject: string;
  body: string;
  useAiPitch: boolean;
  leadIds: string[];
  followUps: CampaignFollowUpStep[];
  delaySeconds: number;
  dailyCap: number;
  senderName?: string;
}): Promise<{
  campaign: Campaign;
  queuedCount: number;
  skippedSuppressed: number;
  skippedInvalid: number;
}> {
  const [leadsCol, supCol, campaignsCol, emailsCol] = await Promise.all([
    getLeadsCollection(),
    getSuppressionCollection(),
    getCampaignsCollection(),
    getCampaignEmailsCollection(),
  ]);

  const [leads, suppressedDocs] = await Promise.all([
    leadsCol
      .find(
        { workspaceId: params.workspaceId, id: { $in: params.leadIds } },
        { projection: { _id: 0 } }
      )
      .toArray(),
    supCol
      .find({ workspaceId: params.workspaceId }, { projection: { _id: 0, email: 1 } })
      .toArray(),
  ]);

  const suppressedSet = new Set(suppressedDocs.map((s) => s.email.toLowerCase()));
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const campaignId = `cmp_${crypto.randomUUID()}`;
  const validLeads: Lead[] = [];
  let skippedSuppressed = 0;
  let skippedInvalid = 0;
  const seenEmails = new Set<string>();

  for (const lead of leads) {
    const email = lead.email?.trim().toLowerCase() || "";
    if (!email || !isValidEmailSyntax(email) || seenEmails.has(email)) {
      skippedInvalid++;
      continue;
    }
    if (
      suppressedSet.has(email) ||
      lead.emailVerification?.isDisposable ||
      lead.emailVerification?.status === "invalid"
    ) {
      skippedSuppressed++;
      continue;
    }
    seenEmails.add(email);
    validLeads.push(lead);
  }

  const campaign: Campaign = {
    id: campaignId,
    workspaceId: params.workspaceId,
    name: params.name,
    status: validLeads.length > 0 ? "running" : "completed",
    subject: params.subject,
    body: params.body,
    useAiPitch: params.useAiPitch,
    followUps: params.followUps,
    delaySeconds: params.delaySeconds,
    dailyCap: params.dailyCap,
    totalRecipients: validLeads.length,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await campaignsCol.insertOne(campaign);

  const emailJobs: CampaignEmail[] = [];
  validLeads.forEach((lead, idx) => {
    const email = lead.email!.trim().toLowerCase();
    const initialBodyTemplate = params.useAiPitch
      ? lead.messages?.email?.body?.trim() ||
        lead.aiMessage?.trim() ||
        params.body
      : params.body;
    const initialSubjectTemplate =
      params.useAiPitch && lead.messages?.email?.subject?.trim() && !params.subject.includes("{{")
        ? params.subject
        : params.subject;

    const scheduledAt = new Date(nowMs + idx * params.delaySeconds * 1000);
    const job0Id = `cem_${crypto.randomUUID()}`;

    emailJobs.push({
      id: job0Id,
      campaignId,
      workspaceId: params.workspaceId,
      leadId: lead.id,
      leadName: lead.name,
      toEmail: email,
      step: 0,
      subject: renderCampaignTemplate(initialSubjectTemplate, lead, {
        senderName: params.senderName,
      }),
      body: renderCampaignTemplate(initialBodyTemplate, lead, {
        senderName: params.senderName,
      }),
      status: "queued",
      scheduledFor: scheduledAt.toISOString(),
      attempts: 0,
      maxAttempts: 3,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    for (const fu of params.followUps) {
      const fuScheduled = new Date(
        scheduledAt.getTime() + fu.delayDays * 24 * 60 * 60 * 1000
      );
      emailJobs.push({
        id: `cem_${crypto.randomUUID()}`,
        campaignId,
        workspaceId: params.workspaceId,
        leadId: lead.id,
        leadName: lead.name,
        toEmail: email,
        step: fu.step,
        subject: renderCampaignTemplate(fu.subject, lead, {
          senderName: params.senderName,
        }),
        body: renderCampaignTemplate(fu.body, lead, {
          senderName: params.senderName,
        }),
        status: "queued",
        scheduledFor: fuScheduled.toISOString(),
        attempts: 0,
        maxAttempts: 3,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  });

  if (emailJobs.length > 0) {
    await emailsCol.insertMany(emailJobs);
  }

  return {
    campaign,
    queuedCount: validLeads.length,
    skippedSuppressed,
    skippedInvalid,
  };
}

export async function processWorkspaceEmailQueue(
  workspaceId: string,
  options?: {
    campaignId?: string;
    batchSize?: number;
    baseUrl?: string;
    respectDelay?: boolean;
  }
): Promise<{
  sent: number;
  failed: number;
  bounced: number;
  cancelled: number;
  dailyLimitReached: boolean;
  sentToday: number;
  dailyCap: number;
  error?: string;
}> {
  const smtpCfg = await resolveSmtpConfig(workspaceId);
  const dailyCap = smtpCfg?.dailyCap ?? 50;

  if (!smtpCfg) {
    return {
      sent: 0,
      failed: 0,
      bounced: 0,
      cancelled: 0,
      dailyLimitReached: false,
      sentToday: 0,
      dailyCap,
      error: "SMTP is not configured. Add your SMTP credentials in Settings or Campaigns first.",
    };
  }

  const [campaignsCol, emailsCol, leadsCol, supCol] = await Promise.all([
    getCampaignsCollection(),
    getCampaignEmailsCollection(),
    getLeadsCollection(),
    getSuppressionCollection(),
  ]);

  const sentToday = await emailsCol.countDocuments({
    workspaceId,
    status: { $in: ["sent", "replied"] },
    sentAt: { $gte: startOfUtcDayIso() },
  });

  if (sentToday >= dailyCap) {
    return {
      sent: 0,
      failed: 0,
      bounced: 0,
      cancelled: 0,
      dailyLimitReached: true,
      sentToday,
      dailyCap,
    };
  }

  const activeCampaignFilter: Record<string, unknown> = {
    workspaceId,
    status: "running",
  };
  if (options?.campaignId) activeCampaignFilter.id = options.campaignId;

  const runningCampaigns = await campaignsCol
    .find(activeCampaignFilter, { projection: { _id: 0, id: 1, delaySeconds: 1, followUps: 1 } })
    .toArray();

  if (runningCampaigns.length === 0) {
    return {
      sent: 0,
      failed: 0,
      bounced: 0,
      cancelled: 0,
      dailyLimitReached: false,
      sentToday,
      dailyCap,
    };
  }

  const campaignMap = new Map(runningCampaigns.map((c) => [c.id, c]));
  const remainingToday = Math.max(0, dailyCap - sentToday);
  const batchLimit = Math.min(options?.batchSize ?? 5, remainingToday);
  const nowIso = new Date().toISOString();

  const dueJobs = await emailsCol
    .find(
      {
        workspaceId,
        campaignId: { $in: Array.from(campaignMap.keys()) },
        status: "queued",
        scheduledFor: { $lte: nowIso },
      },
      { projection: { _id: 0 } }
    )
    .sort({ scheduledFor: 1, step: 1 })
    .limit(batchLimit)
    .toArray();

  const suppressedDocs = await supCol
    .find({ workspaceId }, { projection: { _id: 0, email: 1 } })
    .toArray();
  const suppressedSet = new Set(suppressedDocs.map((s) => s.email.toLowerCase()));

  const baseUrl = (
    options?.baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  let sent = 0;
  let failed = 0;
  let bounced = 0;
  let cancelled = 0;

  for (let i = 0; i < dueJobs.length; i++) {
    const job = dueJobs[i];
    const camp = campaignMap.get(job.campaignId);
    const delaySec = camp?.delaySeconds ?? smtpCfg.delaySeconds ?? 3;

    // Rate-limit delay between consecutive sends in a batch
    if (i > 0 && options?.respectDelay !== false && delaySec > 0) {
      await new Promise((r) => setTimeout(r, Math.min(delaySec, 15) * 1000));
    }

    const emailLower = job.toEmail.trim().toLowerCase();
    const lead = await leadsCol.findOne(
      { workspaceId, id: job.leadId },
      { projection: { _id: 0, status: 1 } }
    );

    // Skip suppressed addresses or leads that already replied / won / not_fit
    if (
      suppressedSet.has(emailLower) ||
      (job.step > 0 &&
        lead &&
        ["replied", "meeting_booked", "won", "not_fit"].includes(lead.status))
    ) {
      await emailsCol.updateOne(
        { id: job.id, workspaceId },
        {
          $set: {
            status: "cancelled",
            lastError: suppressedSet.has(emailLower)
              ? "Skipped: address on suppression list"
              : `Skipped: lead status is ${lead?.status}`,
            updatedAt: new Date().toISOString(),
          },
        }
      );
      cancelled++;
      continue;
    }

    // Lock row as sending
    const lock = await emailsCol.updateOne(
      { id: job.id, workspaceId, status: "queued" },
      { $set: { status: "sending", updatedAt: new Date().toISOString() } }
    );
    if (lock.modifiedCount === 0) continue;

    const unsubToken = createUnsubscribeToken({
      workspaceId,
      email: emailLower,
      campaignEmailId: job.id,
    });
    const unsubUrl = `${baseUrl}/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
    const openTrackUrl = `${baseUrl}/api/campaigns/track/open?id=${encodeURIComponent(
      job.id
    )}`;

    const renderedBody = job.body.replace(/\{\{\s*unsubscribe_url\s*\}\}/gi, unsubUrl);
    const content = buildCampaignEmailContent({
      rawBody: renderedBody,
      unsubscribeUrl: unsubUrl,
      openTrackUrl,
    });

    const mailRes = await sendSmtpMail({
      workspaceId,
      to: emailLower,
      subject: job.subject,
      text: content.text,
      html: content.html,
      headers: {
        "List-Unsubscribe": `<${unsubUrl}>`,
      },
    });

    const finishedIso = new Date().toISOString();

    if (mailRes.ok) {
      await emailsCol.updateOne(
        { id: job.id, workspaceId },
        {
          $set: {
            status: "sent",
            sentAt: finishedIso,
            messageId: mailRes.messageId,
            attempts: job.attempts + 1,
            lastError: undefined,
            updatedAt: finishedIso,
          },
        }
      );

      // Update follow-up schedule times relative to actual initial send time
      if (job.step === 0 && camp?.followUps?.length) {
        for (const fu of camp.followUps) {
          const fuAt = new Date(
            Date.parse(finishedIso) + fu.delayDays * 24 * 60 * 60 * 1000
          ).toISOString();
          await emailsCol.updateOne(
            {
              workspaceId,
              campaignId: job.campaignId,
              leadId: job.leadId,
              step: fu.step,
              status: "queued",
            },
            { $set: { scheduledFor: fuAt, updatedAt: finishedIso } }
          );
        }
      }

      await leadsCol.updateOne(
        { workspaceId, id: job.leadId },
        {
          $set: {
            lastContactedAt: finishedIso,
            ...(lead?.status === "new" ? { status: "contacted" } : {}),
          },
          $push: {
            activity: {
              id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: "contact_logged",
              detail:
                job.step === 0
                  ? `Campaign email sent: "${job.subject}"`
                  : `Follow-up #${job.step} sent: "${job.subject}"`,
              at: finishedIso,
            },
          },
        }
      );

      sent++;
    } else if (isBounceError(mailRes.error, mailRes.responseCode)) {
      await emailsCol.updateOne(
        { id: job.id, workspaceId },
        {
          $set: {
            status: "bounced",
            bouncedAt: finishedIso,
            attempts: job.attempts + 1,
            lastError: mailRes.error || "Recipient bounced",
            updatedAt: finishedIso,
          },
        }
      );
      await addToSuppressionList({
        workspaceId,
        email: emailLower,
        reason: "bounced",
        sourceCampaignId: job.campaignId,
      });
      suppressedSet.add(emailLower);
      await emailsCol.updateMany(
        {
          workspaceId,
          campaignId: job.campaignId,
          leadId: job.leadId,
          status: "queued",
        },
        {
          $set: {
            status: "cancelled",
            lastError: "Cancelled due to bounce",
            updatedAt: finishedIso,
          },
        }
      );
      bounced++;
    } else {
      const nextAttempts = job.attempts + 1;
      const exhausted = nextAttempts >= job.maxAttempts;
      const backoffMs = nextAttempts * 2 * 60 * 1000;
      await emailsCol.updateOne(
        { id: job.id, workspaceId },
        {
          $set: {
            status: exhausted ? "failed" : "queued",
            attempts: nextAttempts,
            scheduledFor: exhausted
              ? job.scheduledFor
              : new Date(Date.now() + backoffMs).toISOString(),
            lastError: mailRes.error || "SMTP delivery failed",
            updatedAt: finishedIso,
          },
        }
      );
      if (exhausted) failed++;
    }
  }

  // Mark any campaigns with no remaining queued/sending emails as completed
  for (const campId of campaignMap.keys()) {
    const remaining = await emailsCol.countDocuments({
      workspaceId,
      campaignId: campId,
      status: { $in: ["queued", "sending"] },
    });
    if (remaining === 0) {
      await campaignsCol.updateOne(
        { id: campId, workspaceId },
        { $set: { status: "completed", updatedAt: new Date().toISOString() } }
      );
    }
  }

  return {
    sent,
    failed,
    bounced,
    cancelled,
    dailyLimitReached: sentToday + sent >= dailyCap,
    sentToday: sentToday + sent,
    dailyCap,
  };
}
