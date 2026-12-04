import crypto from "node:crypto";
import { hashPassword } from "@/lib/auth";
import { buildMatchReasons, computeLeadScore } from "@/lib/connectors/scoring";
import {
  buildDedupeKey,
  getCampaignEmailsCollection,
  getCampaignsCollection,
  getLeadsCollection,
  getSavedViewsCollection,
  getSearchRunsCollection,
  getSuppressionCollection,
  getUsersCollection,
  isMongoConfigured,
} from "@/lib/mongodb";
import { normalizeCompanyName, normalizeDomain } from "@/lib/quality/dedupe";
import type {
  Campaign,
  CampaignEmail,
  Lead,
  SavedView,
  SearchRun,
  SuppressionEntry,
  UserAccount,
} from "@/types/lead";

export const DEFAULT_OWNER_EMAIL = "owner@nicheleads.io";
export const DEFAULT_OWNER_PASSWORD = "LeadStudio@2026";
export const DEFAULT_OWNER_USER_ID = "usr_owner_default";

export async function seedDemoWorkspaceData(workspaceId: string): Promise<{
  leadsInserted: number;
  campaignsInserted: number;
}> {
  const [
    leadsCol,
    campaignsCol,
    emailsCol,
    supCol,
    runsCol,
    viewsCol,
  ] = await Promise.all([
    getLeadsCollection(),
    getCampaignsCollection(),
    getCampaignEmailsCollection(),
    getSuppressionCollection(),
    getSearchRunsCollection(),
    getSavedViewsCollection(),
  ]);

  const existingCount = await leadsCol.countDocuments({ workspaceId });
  if (existingCount > 0) {
    return { leadsInserted: 0, campaignsInserted: 0 };
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const isoAgo = (days: number) => new Date(now - days * dayMs).toISOString();

  const rawSamples: Array<
    Partial<Lead> & {
      id: string;
      name: string;
      type: Lead["type"];
      city: string;
      country: string;
      email: string;
      website: string;
      status: Lead["status"];
      daysAgo: number;
      risky?: boolean;
    }
  > = [
    {
      id: `${workspaceId}-demo-1`,
      name: "Northstar Apparel Co",
      type: "local_brand",
      niche: "fashion",
      city: "New York",
      country: "United States",
      countryVerified: true,
      email: "elena@northstarapparel.com",
      website: "https://northstarapparel.com",
      sourcePlatform: "exa",
      sourceUrl: "https://northstarapparel.com/careers",
      sourceSnippet: "Looking for a freelance reels editor for 5 Instagram Reels per week.",
      hiringSignal: "looking for",
      budgetSignal: "$1,500/month",
      companySize: "small",
      followers: 42000,
      postsPerWeek: 5,
      status: "replied",
      daysAgo: 1,
    },
    {
      id: `${workspaceId}-demo-2`,
      name: "Veloce SaaS Studio",
      type: "agency",
      niche: "SaaS",
      city: "London",
      country: "United Kingdom",
      countryVerified: true,
      email: "marcus@velocesaas.co.uk",
      website: "https://velocesaas.co.uk",
      sourcePlatform: "linkedin",
      sourceUrl: "https://linkedin.com/company/veloce-saas",
      sourceSnippet: "B2B SaaS growth agency seeking short-form video partner for client demos.",
      hiringSignal: "seeking",
      budgetSignal: "$2,500/month",
      companySize: "medium",
      followers: 68000,
      postsPerWeek: 4,
      status: "meeting_booked",
      daysAgo: 2,
    },
    {
      id: `${workspaceId}-demo-3`,
      name: "UrbanNest Realty Group",
      type: "local_brand",
      niche: "real estate",
      city: "Austin",
      country: "United States",
      countryVerified: true,
      email: "jordan@urbannestrealty.com",
      website: "https://urbannestrealty.com",
      sourcePlatform: "tavily",
      sourceUrl: "https://urbannestrealty.com/about",
      sourceSnippet: "Luxury property tours in Austin — expanding YouTube Shorts and Instagram Reels.",
      companySize: "medium",
      followers: 85000,
      postsPerWeek: 6,
      status: "won",
      daysAgo: 5,
    },
    {
      id: `${workspaceId}-demo-4`,
      name: "Kinetix Performance Coaching",
      type: "coach",
      niche: "fitness",
      city: "Toronto",
      country: "Canada",
      countryVerified: true,
      email: "sam@kinetixcoaching.ca",
      website: "https://kinetixcoaching.ca",
      sourcePlatform: "youtube",
      sourceUrl: "https://youtube.com/@kinetixcoaching",
      sourceSnippet: "Online fitness coaching channel publishing 3 workouts/week.",
      hiringSignal: "hiring",
      companySize: "small",
      followers: 31000,
      postsPerWeek: 3,
      status: "contacted",
      daysAgo: 3,
    },
    {
      id: `${workspaceId}-demo-5`,
      name: "Atelier Lumiere",
      type: "local_brand",
      niche: "fashion",
      city: "Berlin",
      country: "Germany",
      countryVerified: true,
      email: "claire@atelierlumiere.de",
      website: "https://atelierlumiere.de",
      sourcePlatform: "instagram",
      sourceUrl: "https://instagram.com/atelierlumiere.de",
      sourceSnippet: "Independent Berlin fashion label looking for seasonal campaign Reels.",
      hiringSignal: "looking for",
      companySize: "small",
      followers: 24500,
      postsPerWeek: 4,
      status: "new",
      daysAgo: 1,
    },
    {
      id: `${workspaceId}-demo-6`,
      name: "Savor & Spice Kitchen",
      type: "local_brand",
      niche: "food",
      city: "Chicago",
      country: "United States",
      countryVerified: true,
      email: "hello@savorandspice.co",
      website: "https://savorandspice.co",
      sourcePlatform: "tavily",
      sourceUrl: "https://savorandspice.co",
      sourceSnippet: "Artisanal meal prep brand scaling short-form recipe videos.",
      companySize: "small",
      followers: 19000,
      postsPerWeek: 5,
      status: "new",
      daysAgo: 2,
      risky: true,
    },
    {
      id: `${workspaceId}-demo-7`,
      name: "PeakFlow Creative",
      type: "agency",
      niche: "marketing",
      city: "Manchester",
      country: "United Kingdom",
      countryVerified: true,
      email: "liam@peakflowcreative.co.uk",
      website: "https://peakflowcreative.co.uk",
      sourcePlatform: "reddit",
      sourceUrl: "https://reddit.com/r/forhire/comments/demo7",
      sourceSnippet: "[Hiring] Ongoing retention-focused editor for 12 B2B client reels/month.",
      hiringSignal: "[hiring]",
      budgetSignal: "$1,800/month",
      companySize: "small",
      followers: 15000,
      postsPerWeek: 3,
      status: "contacted",
      daysAgo: 4,
    },
    {
      id: `${workspaceId}-demo-8`,
      name: "Apex Founders Lab",
      type: "coach",
      niche: "coaching",
      city: "Dubai",
      country: "United Arab Emirates",
      countryVerified: true,
      email: "tariq@apexfounderslab.ae",
      website: "https://apexfounderslab.ae",
      sourcePlatform: "linkedin",
      sourceUrl: "https://linkedin.com/in/tariq-apex",
      sourceSnippet: "Executive founder coach publishing daily talking-head insights.",
      companySize: "medium",
      followers: 95000,
      postsPerWeek: 7,
      status: "new",
      daysAgo: 1,
    },
    {
      id: `${workspaceId}-demo-9`,
      name: "ByteCraft Dev",
      type: "youtuber",
      niche: "tech",
      city: "San Francisco",
      country: "United States",
      countryVerified: true,
      email: "nina@bytecraft.dev",
      website: "https://bytecraft.dev",
      sourcePlatform: "youtube",
      sourceUrl: "https://youtube.com/@bytecraftdev",
      sourceSnippet: "Weekly developer tutorials seeking Shorts repurposing editor.",
      hiringSignal: "seeking",
      companySize: "medium",
      followers: 140000,
      postsPerWeek: 4,
      status: "replied",
      daysAgo: 6,
    },
    {
      id: `${workspaceId}-demo-10`,
      name: "Maison Botanica",
      type: "creator",
      niche: "beauty",
      city: "Paris",
      country: "France",
      countryVerified: true,
      email: "info@maisonbotanica.fr",
      website: "https://maisonbotanica.fr",
      sourcePlatform: "instagram",
      sourceUrl: "https://instagram.com/maisonbotanica",
      sourceSnippet: "Clean skincare brand launching daily product reels across EU.",
      companySize: "solo",
      followers: 4200,
      postsPerWeek: 2,
      status: "new",
      daysAgo: 3,
      risky: true,
    },
    {
      id: `${workspaceId}-demo-11`,
      name: "Harborline Media",
      type: "agency",
      niche: "e-commerce",
      city: "Los Angeles",
      country: "United States",
      countryVerified: true,
      email: "devon@harborlinemedia.io",
      website: "https://harborlinemedia.io",
      sourcePlatform: "exa",
      sourceUrl: "https://harborlinemedia.io",
      sourceSnippet: "DTC UGC & TikTok creative agency hiring freelance editing pod.",
      hiringSignal: "hiring",
      budgetSignal: "$3,000/month",
      companySize: "large",
      followers: 310000,
      postsPerWeek: 7,
      status: "new",
      daysAgo: 0,
    },
    {
      id: `${workspaceId}-demo-12`,
      name: "Cedar & Stone Homes",
      type: "local_brand",
      niche: "real estate",
      city: "Vancouver",
      country: "Canada",
      countryVerified: true,
      email: "maya@cedarstonehomes.ca",
      website: "https://cedarstonehomes.ca",
      sourcePlatform: "tavily",
      sourceUrl: "https://cedarstonehomes.ca",
      sourceSnippet: "Architectural home builder showcasing walkthrough reels.",
      companySize: "small",
      followers: 28000,
      postsPerWeek: 3,
      status: "contacted",
      daysAgo: 8,
    },
  ];

  const leads: Lead[] = rawSamples.map((item) => {
    const createdAt = isoAgo(item.daysAgo);
    const emailVerification: Lead["emailVerification"] = {
      syntaxValid: true,
      mxValid: true,
      isRoleAddress: Boolean(item.risky),
      isDisposable: false,
      status: item.risky ? "risky" : "verified",
      checkedAt: createdAt,
    };

    const baseLead: Partial<Lead> = {
      ...item,
      workspaceId,
      emailVerification,
      domain: normalizeDomain(item.website),
      normalizedName: normalizeCompanyName(item.name),
    };

    const matchReasons = buildMatchReasons(baseLead, {
      niche: item.niche,
      countries: [item.country],
      city: item.city,
      clientTypes: [item.type],
      companySize: item.companySize,
    });

    const score = computeLeadScore(baseLead, {
      niche: item.niche,
      countries: [item.country],
      city: item.city,
      clientTypes: [item.type],
      companySize: item.companySize,
    });

    const fullLead: Lead = {
      id: item.id,
      workspaceId,
      name: item.name,
      type: item.type,
      niche: item.niche,
      city: item.city,
      country: item.country,
      countryVerified: true,
      score,
      matchReasons,
      whyThisLead: matchReasons.join(", "),
      email: item.email,
      emailVerification,
      website: item.website,
      domain: baseLead.domain,
      normalizedName: baseLead.normalizedName,
      companySize: item.companySize,
      followers: item.followers,
      postsPerWeek: item.postsPerWeek,
      aiMessage: `Hi ${item.name.split(" ")[0]}, saw your work in ${item.niche} (${item.city}) — I'd love to send a quick sample reel tailored for ${item.name}. Open to a quick look?`,
      status: item.status,
      sourcePlatform: item.sourcePlatform,
      sourceUrl: item.sourceUrl,
      sourceSnippet: item.sourceSnippet,
      hiringSignal: item.hiringSignal,
      budgetSignal: item.budgetSignal,
      createdAt,
      freshAt: createdAt,
      lastContactedAt:
        item.status !== "new" ? isoAgo(Math.max(0, item.daysAgo - 1)) : undefined,
      activity: [
        {
          id: `act-${item.id}-1`,
          type: "created",
          detail: `Discovered via ${item.sourcePlatform}`,
          at: createdAt,
        },
      ],
    };
    fullLead.dedupeKey = buildDedupeKey(fullLead);
    return fullLead;
  });

  await leadsCol.insertMany(leads);

  // Sample campaign & email queue tracking
  const cmp1Id = `cmp_${workspaceId}_q4`;
  const campaign1: Campaign = {
    id: cmp1Id,
    workspaceId,
    name: "Q4 High-Fit Brand Outreach",
    status: "running",
    subject: "Quick video growth idea for {{company}}",
    body: "Hi {{first_name}},\n\nI saw {{company}} in {{niche}} and put together a quick concept to boost your short-form conversions.\n\nOpen to a 10-minute chat this week?\n\nBest,\n{{sender}}",
    useAiPitch: false,
    followUps: [
      {
        step: 1,
        delayDays: 3,
        subject: "Re: Quick video growth idea for {{company}}",
        body: "Hi {{first_name}}, just bumping this in case you missed it.",
      },
      {
        step: 2,
        delayDays: 7,
        subject: "Closing the loop — {{company}}",
        body: "Hi {{first_name}}, last quick note from me — happy to connect whenever timing fits.",
      },
    ],
    delaySeconds: 5,
    dailyCap: 50,
    totalRecipients: 6,
    createdAt: isoAgo(5),
    updatedAt: isoAgo(1),
  };

  await campaignsCol.insertOne(campaign1);

  const demoEmails: CampaignEmail[] = [
    {
      id: `cem_${workspaceId}_1`,
      campaignId: cmp1Id,
      workspaceId,
      leadId: leads[0].id,
      leadName: leads[0].name,
      toEmail: leads[0].email!,
      step: 0,
      subject: `Quick video growth idea for ${leads[0].name}`,
      body: `Hi Elena, saw ${leads[0].name}...`,
      status: "replied",
      scheduledFor: isoAgo(4),
      sentAt: isoAgo(4),
      openedAt: isoAgo(4),
      openCount: 2,
      repliedAt: isoAgo(3),
      attempts: 1,
      maxAttempts: 3,
      createdAt: isoAgo(5),
      updatedAt: isoAgo(3),
    },
    {
      id: `cem_${workspaceId}_1_fu`,
      campaignId: cmp1Id,
      workspaceId,
      leadId: leads[0].id,
      leadName: leads[0].name,
      toEmail: leads[0].email!,
      step: 1,
      subject: `Re: Quick video growth idea for ${leads[0].name}`,
      body: "Follow-up automatically stopped on reply.",
      status: "cancelled",
      scheduledFor: isoAgo(1),
      lastError: "Follow-up stopped automatically after reply",
      attempts: 0,
      maxAttempts: 3,
      createdAt: isoAgo(5),
      updatedAt: isoAgo(3),
    },
    {
      id: `cem_${workspaceId}_2`,
      campaignId: cmp1Id,
      workspaceId,
      leadId: leads[1].id,
      leadName: leads[1].name,
      toEmail: leads[1].email!,
      step: 0,
      subject: `Quick video growth idea for ${leads[1].name}`,
      body: `Hi Marcus, saw ${leads[1].name}...`,
      status: "replied",
      scheduledFor: isoAgo(4),
      sentAt: isoAgo(4),
      openedAt: isoAgo(4),
      openCount: 3,
      repliedAt: isoAgo(2),
      attempts: 1,
      maxAttempts: 3,
      createdAt: isoAgo(5),
      updatedAt: isoAgo(2),
    },
    {
      id: `cem_${workspaceId}_3`,
      campaignId: cmp1Id,
      workspaceId,
      leadId: leads[3].id,
      leadName: leads[3].name,
      toEmail: leads[3].email!,
      step: 0,
      subject: `Quick video growth idea for ${leads[3].name}`,
      body: `Hi Sam, saw ${leads[3].name}...`,
      status: "sent",
      scheduledFor: isoAgo(3),
      sentAt: isoAgo(3),
      openedAt: isoAgo(2),
      openCount: 1,
      attempts: 1,
      maxAttempts: 3,
      createdAt: isoAgo(5),
      updatedAt: isoAgo(3),
    },
    {
      id: `cem_${workspaceId}_4`,
      campaignId: cmp1Id,
      workspaceId,
      leadId: leads[6].id,
      leadName: leads[6].name,
      toEmail: leads[6].email!,
      step: 0,
      subject: `Quick video growth idea for ${leads[6].name}`,
      body: `Hi Liam, saw ${leads[6].name}...`,
      status: "sent",
      scheduledFor: isoAgo(2),
      sentAt: isoAgo(2),
      attempts: 1,
      maxAttempts: 3,
      createdAt: isoAgo(5),
      updatedAt: isoAgo(2),
    },
    {
      id: `cem_${workspaceId}_5`,
      campaignId: cmp1Id,
      workspaceId,
      leadId: leads[4].id,
      leadName: leads[4].name,
      toEmail: leads[4].email!,
      step: 0,
      subject: `Quick video growth idea for ${leads[4].name}`,
      body: `Hi Claire, saw ${leads[4].name}...`,
      status: "queued",
      scheduledFor: new Date(now + 3600_000).toISOString(),
      attempts: 0,
      maxAttempts: 3,
      createdAt: isoAgo(1),
      updatedAt: isoAgo(1),
    },
    {
      id: `cem_${workspaceId}_6`,
      campaignId: cmp1Id,
      workspaceId,
      leadId: leads[10].id,
      leadName: leads[10].name,
      toEmail: leads[10].email!,
      step: 0,
      subject: `Quick video growth idea for ${leads[10].name}`,
      body: `Hi Devon, saw ${leads[10].name}...`,
      status: "queued",
      scheduledFor: new Date(now + 7200_000).toISOString(),
      attempts: 0,
      maxAttempts: 3,
      createdAt: isoAgo(1),
      updatedAt: isoAgo(1),
    },
  ];
  await emailsCol.insertMany(demoEmails);

  const supEntries: SuppressionEntry[] = [
    {
      id: `sup_${workspaceId}_1`,
      workspaceId,
      email: "unsubscribed-lead@example.org",
      reason: "unsubscribed",
      sourceCampaignId: cmp1Id,
      createdAt: isoAgo(2),
    },
    {
      id: `sup_${workspaceId}_2`,
      workspaceId,
      email: "bounced-inbox@oldcompany.net",
      reason: "bounced",
      sourceCampaignId: cmp1Id,
      createdAt: isoAgo(3),
    },
  ];
  await supCol.insertMany(supEntries);

  const demoRuns: Array<SearchRun & { workspaceId: string }> = [
    {
      id: `run_${workspaceId}_1`,
      workspaceId,
      niche: "fashion, SaaS, real estate",
      clientTypes: ["local_brand", "agency", "coach"],
      platforms: ["exa", "linkedin", "youtube", "instagram", "reddit", "tavily"],
      country: "United States",
      countries: ["United States", "United Kingdom", "Germany", "Canada"],
      city: "",
      requestedCount: 25,
      insertedCount: 12,
      updatedCount: 0,
      duplicatesSkipped: 3,
      warnings: [],
      createdAt: isoAgo(1),
    },
  ];
  await runsCol.insertMany(demoRuns);

  const demoViews: SavedView[] = [
    {
      id: `view_${workspaceId}_1`,
      workspaceId,
      name: "High-Fit Verified (80+)",
      filters: {
        minScore: 80,
        emailStatus: "verified",
        sortBy: "score",
        sortDir: "desc",
      },
      createdAt: isoAgo(2),
    },
  ];
  await viewsCol.insertMany(demoViews);

  return { leadsInserted: leads.length, campaignsInserted: 1 };
}

export async function ensureDefaultAccountAndData(): Promise<UserAccount | null> {
  if (!isMongoConfigured()) return null;

  const usersCol = await getUsersCollection();
  const existing = await usersCol.findOne(
    { email: DEFAULT_OWNER_EMAIL },
    { projection: { _id: 0 } }
  );

  const nowIso = new Date().toISOString();
  let ownerUser: UserAccount;

  if (!existing) {
    ownerUser = {
      id: DEFAULT_OWNER_USER_ID,
      email: DEFAULT_OWNER_EMAIL,
      name: "Workspace Owner",
      company: "NicheLeads",
      passwordHash: await hashPassword(DEFAULT_OWNER_PASSWORD),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await usersCol.insertOne(ownerUser).catch(() => {});
  } else {
    ownerUser = existing;
  }

  await seedDemoWorkspaceData(ownerUser.id);
  return ownerUser;
}

export function createDemoRunId(): string {
  return `demo_${crypto.randomUUID()}`;
}
