import { randomUUID } from "node:crypto";
import { fetchApifySocialLeads } from "@/lib/connectors/apify";
import { fetchExaLeads } from "@/lib/connectors/exa";
import { fetchFacebookLeads } from "@/lib/connectors/facebook";
import {
  buildMatchReasons,
  computeLeadScore,
  enrichLeadsWithGroq,
  inferCompanySizeTier,
  type ScoreFilterContext,
} from "@/lib/connectors/scoring";
import {
  mapLimit,
  runSourceWithTimeout,
  SOURCE_LABELS,
  SOURCE_TIMEOUT_MS,
  type SourceContext,
  type SourceResult,
} from "@/lib/connectors/source-utils";
import { fetchYouTubeLeads } from "@/lib/connectors/youtube";
import {
  fetchLinkedInLeadsViaTavily,
  fetchTavilyLeads,
  fetchXLeadsViaTavily,
} from "@/lib/connectors/tavily";
import { isAllowedCountry, resolveCountryFilters } from "@/lib/countries";
import {
  deduplicateLeads,
  extractDedupeSignals,
  normalizeCompanyName,
  normalizeDomain,
} from "@/lib/quality/dedupe";
import { hasSaaSProductEvidence } from "@/lib/connectors/linkedin-search-utils";
import {
  FREE_EMAIL_DOMAINS,
  verifyEmailAddress,
} from "@/lib/quality/email-verify";
import {
  buildDedupeKey,
  getLeadsCollection,
  getPendingLeadsCollection,
  getSearchRunsCollection,
  isMongoConfigured,
} from "@/lib/mongodb";
import {
  filterLeadsWithinWorkspaceQuota,
  invalidateOverviewCache,
} from "@/lib/workspace-limits";
import type {
  Lead,
  LeadPlatform,
  SearchLeadsParams,
  SearchRun,
  SourceStat,
} from "@/types/lead";

export function getDefaultPlatforms(): LeadPlatform[] {
  // Tavily-first (heavier web discovery) + AI agents + social/profile sources.
  const defaults: LeadPlatform[] = ["youtube", "instagram"];
  if (process.env.EXA_API_KEY?.trim()) {
    defaults.unshift("exa");
  }
  if (process.env.TAVILY_API_KEY?.trim()) {
    // Heavy Tavily: Browser Search + LinkedIn/X via Tavily when key is present.
    defaults.unshift("tavily", "linkedin", "x");
  }
  return Array.from(new Set(defaults));
}

function buildConnectorTask(
  platform: LeadPlatform,
  params: SearchLeadsParams
): ((ctx: SourceContext) => Promise<SourceResult>) | null {
  switch (platform) {
    case "reddit":
      // Disabled by product choice: skip Reddit completely.
      return null;
    case "youtube":
      return (ctx) => fetchYouTubeLeads(params, ctx);
    case "google_cse":
    case "google_places":
      return null;
    case "linkedin":
      // Use Tavily for LinkedIn discovery (skip Google CSE).
      return (ctx) => fetchLinkedInLeadsViaTavily(params, ctx);
    case "exa":
      return (ctx) => fetchExaLeads(params, ctx);
    case "tavily":
      return (ctx) => fetchTavilyLeads(params, ctx);
    case "facebook":
      return () => fetchFacebookLeads(params);
    case "x":
      // Use Tavily for X/Twitter discovery.
      return (ctx) => fetchXLeadsViaTavily(params, ctx);
    case "instagram":
    case "tiktok":
      return (ctx) => fetchApifySocialLeads(params, platform, ctx);
    default:
      return null;
  }
}

const SOCIAL_DOMAINS = new Set([
  "reddit.com",
  "youtube.com",
  "youtu.be",
  "instagram.com",
  "facebook.com",
  "linkedin.com",
  "tiktok.com",
  "x.com",
  "twitter.com",
]);

function deriveWebsite(lead: Partial<Lead>): string | undefined {
  if (lead.website?.trim()) return lead.website.trim();
  const email = lead.email?.trim().toLowerCase();
  if (email && email.includes("@")) {
    const emailDomain = email.split("@")[1] || "";
    if (emailDomain && !FREE_EMAIL_DOMAINS.has(emailDomain)) {
      return `https://${emailDomain}`;
    }
  }
  const src = lead.sourceUrl?.trim();
  if (src) {
    const d = normalizeDomain(src);
    if (d && !SOCIAL_DOMAINS.has(d) && !Array.from(SOCIAL_DOMAINS).some((s) => d.endsWith(`.${s}`))) {
      return src;
    }
  }
  return undefined;
}

export async function runMultiPlatformSearch(params: SearchLeadsParams): Promise<{
  leads: Lead[];
  warnings: string[];
  sourceStats: SourceStat[];
  insertedCount: number;
  updatedCount: number;
  duplicatesSkipped: number;
  searchRunId: string;
}> {
  const requestedPlatforms: LeadPlatform[] =
    params.platforms && params.platforms.length > 0
      ? params.platforms
      : getDefaultPlatforms();

  const { allowed: allowedCountries, excluded: excludedCountries } =
    resolveCountryFilters(params);

  const taskEntries = requestedPlatforms
    .map((platform) => ({
      platform,
      label: SOURCE_LABELS[platform] || platform,
      fn: buildConnectorTask(platform, params),
    }))
    .filter(
      (
        e
      ): e is {
        platform: LeadPlatform;
        label: string;
        fn: (ctx: SourceContext) => Promise<SourceResult>;
      } => e.fn !== null
    );

  const settled = await Promise.all(
    taskEntries.map(async (entry) => {
      const timeoutMs =
        entry.platform === "instagram"
          ? 45_000
          : entry.platform === "youtube"
            ? 35_000
            : SOURCE_TIMEOUT_MS;
      const res = await runSourceWithTimeout(
        entry.label,
        entry.fn,
        timeoutMs,
        {
          signal: params.requestSignal,
          onLinkedInProgress: params.onLinkedInProgress,
        }
      );
      return { ...entry, res };
    })
  );

  const warnings: string[] = [];
  const sourceStats: SourceStat[] = [];
  const rawQualified: Lead[] = [];
  const workspaceId = params.workspaceId || "default";

  const scoreCtx: ScoreFilterContext = {
    niche: params.niche,
    countries: allowedCountries,
    city: params.city,
    clientTypes: params.clientTypes,
    companySize: params.companySize,
    keywords: params.keywords,
  };

  const keywordTerms = (params.keywords || "")
    .split(/[,\n;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 2);

  const excludeTerms = (params.excludeKeywords || "")
    .split(/[,\n;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 2);

  for (const { platform, label, res } of settled) {
    if (res.warning) {
      warnings.push(res.warning);
    }

    let keptForSource = 0;
    for (const rawLead of res.leads) {
      const derivedWebsite = deriveWebsite(rawLead);
      const lead: Lead = {
        ...rawLead,
        workspaceId,
        website: derivedWebsite,
        sourceUrl:
          rawLead.sourceUrl || derivedWebsite || rawLead.instagram || undefined,
      };

      // Drop leads missing key fields (name, email, website)
      const linkedInProfile =
        platform === "linkedin" &&
        /^https?:\/\/(?:www\.)?linkedin\.com\/in\//i.test(
          lead.sourceUrl || ""
        );
      if (
        !lead.name?.trim() ||
        (!linkedInProfile && (!lead.email?.trim() || !lead.website?.trim()))
      ) {
        continue;
      }

      // Strict country filtering
      const countryCheck = isAllowedCountry(
        lead,
        allowedCountries,
        excludedCountries
      );
      if (!countryCheck.allowed) {
        continue;
      }

      // Unknown LinkedIn locations stay eligible, but are never filled from the query.
      if (params.city?.trim() && (!linkedInProfile || lead.city)) {
        const cityNeedle = params.city.trim().toLowerCase();
        if (!lead.city?.toLowerCase().includes(cityNeedle)) {
          continue;
        }
        if (
          platform === "linkedin" &&
          (params.targetCities?.length || 0) > 0
        ) {
          if (!params.targetCities!.some((targetCity) =>
            lead.city!.toLowerCase().includes(targetCity.toLowerCase())
          )) {
            continue;
          }
        }
      }

      // Filter by company type if specified
      if (params.clientTypes.length > 0 && !params.clientTypes.includes(lead.type)) {
        continue;
      }

      // Filter by company size when specified and size/follower info is available
      const inferredSize = lead.companySize || inferCompanySizeTier(lead.followers);
      if (inferredSize) lead.companySize = inferredSize;
      if (params.companySize && params.companySize !== "all" && inferredSize && inferredSize !== params.companySize) {
        continue;
      }

      // Filter by explicit keywords when provided
      if (keywordTerms.length > 0) {
        const haystack = `${lead.name} ${lead.niche || ""} ${lead.sourceSnippet || ""} ${lead.rawText || ""} ${lead.whyThisLead || ""}`.toLowerCase();
        if (!keywordTerms.some((kw) => haystack.includes(kw))) {
          continue;
        }
      }

      // Exclude leads matching unwanted terms (e.g. agencies, freelancers)
      if (excludeTerms.length > 0) {
        const haystack = `${lead.name} ${lead.niche || ""} ${lead.sourceSnippet || ""} ${lead.rawText || ""} ${lead.whyThisLead || ""} ${lead.website || ""}`.toLowerCase();
        if (excludeTerms.some((term) => haystack.includes(term))) {
          continue;
        }
      }

      if (
        params.requireSaaSMatch &&
        !hasSaaSProductEvidence([
          lead.name,
          lead.sourceSnippet,
          lead.rawText,
          lead.linkedinHeadline,
          lead.linkedinCompany,
          lead.linkedinDescription,
        ])
      ) {
        continue;
      }

      lead.countryVerified = countryCheck.verified;
      lead.domain = normalizeDomain(lead.website) || normalizeDomain(lead.email) || undefined;
      lead.normalizedName = normalizeCompanyName(lead.name) || undefined;
      lead.dedupeKey = lead.dedupeKey || buildDedupeKey(lead);

      rawQualified.push(lead);
      keptForSource++;
    }

    sourceStats.push({
      platform,
      label,
      returned: res.leads.length,
      kept: keptForSource,
      warning: res.warning,
      timedOut: res.timedOut,
    });
  }

  // Verify emails (syntax, MX record, role address, disposable domain)
  const verifiedLeads: Lead[] = [];
  await mapLimit(rawQualified, 8, async (lead) => {
    if (lead.email?.trim()) {
      const verification = await verifyEmailAddress(lead.email);
      if (
        !verification.syntaxValid ||
        verification.isDisposable ||
        verification.mxValid === false
      ) {
        return;
      }
      lead.emailVerification = verification;
    } else if (
      !(
        lead.sourcePlatform === "linkedin" &&
        /^https?:\/\/(?:www\.)?linkedin\.com\/in\//i.test(
          lead.sourceUrl || ""
        )
      )
    ) {
      return;
    }
    lead.score = lead.qualificationCategory
      ? lead.score
      : computeLeadScore(lead, scoreCtx);
    const reasons = buildMatchReasons(lead, scoreCtx);
    lead.matchReasons = reasons;
    if (reasons.length > 0) {
      lead.whyThisLead = [
        reasons.join(", "),
        lead.qualificationExplanation,
      ]
        .filter(Boolean)
        .join(". ");
    }

    if (params.minScore && lead.score < params.minScore) {
      return;
    }

    verifiedLeads.push(lead);
  });

  // Deduplicate by email, domain, and normalized name
  const { unique: dedupedLeads, removedCount: batchDupes } = deduplicateLeads(verifiedLeads);

  // Pre-slice deduplication against existing CRM leads and pending leads for this user workspace
  let existingKeys = new Set<string>();
  let existingEmails = new Set<string>();
  let existingDomains = new Set<string>();
  let existingNames = new Set<string>();

  if (params.excludeExisting !== false && isMongoConfigured() && dedupedLeads.length > 0) {
    try {
      const candidateKeys = dedupedLeads.map((l) => l.dedupeKey).filter((k): k is string => Boolean(k));
      const candidateEmails = dedupedLeads.map((l) => l.email?.toLowerCase()).filter((v): v is string => Boolean(v));
      const candidateDomains = dedupedLeads.map((l) => l.domain).filter((v): v is string => Boolean(v));
      const candidateNames = dedupedLeads.map((l) => l.normalizedName).filter((v): v is string => Boolean(v));

      const [leadsCol, pendingCol] = await Promise.all([
        getLeadsCollection(),
        getPendingLeadsCollection(),
      ]);
      const [existingLeads, existingPending] = await Promise.all([
        leadsCol
          .find(
            {
              workspaceId,
              $or: [
                ...(candidateKeys.length ? [{ dedupeKey: { $in: candidateKeys } }] : []),
                ...(candidateEmails.length ? [{ email: { $in: candidateEmails } }] : []),
                ...(candidateDomains.length ? [{ domain: { $in: candidateDomains } }] : []),
                ...(candidateNames.length ? [{ normalizedName: { $in: candidateNames } }] : []),
              ],
            },
            { projection: { _id: 0, dedupeKey: 1, email: 1, domain: 1, normalizedName: 1 } }
          )
          .toArray(),
        pendingCol
          .find(
            { workspaceId },
            { projection: { _id: 0, "lead.dedupeKey": 1, "lead.email": 1, "lead.domain": 1, "lead.normalizedName": 1 } }
          )
          .toArray(),
      ]);

      for (const doc of existingLeads) {
        if (doc.dedupeKey) existingKeys.add(doc.dedupeKey);
        if (doc.email) existingEmails.add(doc.email.toLowerCase());
        if (doc.domain) existingDomains.add(doc.domain);
        if (doc.normalizedName) existingNames.add(doc.normalizedName);
      }
      for (const doc of existingPending) {
        if (doc.lead?.dedupeKey) existingKeys.add(doc.lead.dedupeKey);
        if (doc.lead?.email) existingEmails.add(doc.lead.email.toLowerCase());
        if (doc.lead?.domain) existingDomains.add(doc.lead.domain);
        if (doc.lead?.normalizedName) existingNames.add(doc.lead.normalizedName);
      }
    } catch {
      existingKeys = new Set<string>();
    }
  }

  const netNewCandidates = dedupedLeads.filter((l) => {
    const sig = extractDedupeSignals(l);
    if (l.dedupeKey && existingKeys.has(l.dedupeKey)) return false;
    if (sig.email && existingEmails.has(sig.email)) return false;
    if (sig.domain && existingDomains.has(sig.domain)) return false;
    if (sig.normalizedName && existingNames.has(sig.normalizedName)) return false;
    return true;
  });
  const duplicatesSkipped = batchDupes + (dedupedLeads.length - netNewCandidates.length);

  const sortedUnique = netNewCandidates
    .sort((a, b) => {
      if (allowedCountries.length > 0) {
        const av = a.countryVerified ? 1 : 0;
        const bv = b.countryVerified ? 1 : 0;
        if (av !== bv) return bv - av;
      }
      return b.score - a.score;
    })
    .slice(0, params.count);

  const uniqueLeads = await enrichLeadsWithGroq(sortedUnique, params.niche, {
    clientName: params.clientName,
    offer: params.offer,
  });

  // Preserve filter match reasons in whyThisLead when Groq runs
  for (const lead of uniqueLeads) {
    if (lead.matchReasons && lead.matchReasons.length > 0) {
      lead.whyThisLead = [
        lead.matchReasons.join(", "),
        lead.qualificationExplanation,
      ]
        .filter(Boolean)
        .join(". ");
    }
  }

  let insertedCount = 0;
  let updatedCount = 0;

  if (params.saveToCrm !== false && isMongoConfigured() && uniqueLeads.length > 0) {
    const saved = await saveLeadsToCrm(uniqueLeads, workspaceId);
    insertedCount = saved.insertedCount;
    updatedCount = saved.updatedCount;
    if (saved.skippedLimitCount > 0 && saved.leadLimit !== null) {
      warnings.push(
        `Demo workspace limit (${saved.leadLimit} leads max) reached: ${saved.skippedLimitCount} lead(s) were not saved.`
      );
    }
  }

  let searchRunId = params.searchRunId || `run-${Date.now()}`;
  if (isMongoConfigured()) {
    const runsCol = await getSearchRunsCollection();
    const runDoc: SearchRun = {
      id: searchRunId,
      niche: params.niche,
      clientTypes: params.clientTypes,
      platforms: requestedPlatforms,
      country: allowedCountries[0] || params.country || "all",
      countries: allowedCountries,
      excludedCountries,
      city: params.city,
      requestedCount: params.count,
      insertedCount,
      updatedCount,
      duplicatesSkipped,
      warnings,
      sourceStats,
      targetJobTitles: params.targetJobTitles,
      targetCities: params.targetCities,
      searchDepth: params.searchDepth,
      queriesUsed: params.queriesUsed,
      createdAt: new Date().toISOString(),
    };
    await runsCol.insertOne({ ...runDoc, workspaceId } as SearchRun).catch(() => {});
  }

  return {
    leads: uniqueLeads,
    warnings,
    sourceStats,
    insertedCount,
    updatedCount,
    duplicatesSkipped,
    searchRunId,
  };
}

/**
 * Upsert a list of discovered leads into the CRM (MongoDB) while preserving
 * existing status, notes, tags, and activity history.
 */
export async function saveLeadsToCrm(
  leads: Lead[],
  workspaceId = "default"
): Promise<{
  insertedCount: number;
  updatedCount: number;
  skippedLimitCount: number;
  limitReached: boolean;
  leadLimit: number | null;
}> {
  if (!isMongoConfigured() || leads.length === 0) {
    return {
      insertedCount: 0,
      updatedCount: 0,
      skippedLimitCount: 0,
      limitReached: false,
      leadLimit: null,
    };
  }

  const { allowedLeads, skippedLimitCount, quota } =
    await filterLeadsWithinWorkspaceQuota(workspaceId, leads);

  if (allowedLeads.length === 0) {
    return {
      insertedCount: 0,
      updatedCount: 0,
      skippedLimitCount,
      limitReached: quota.isDemo && skippedLimitCount > 0,
      leadLimit: quota.leadLimit,
    };
  }

  const col = await getLeadsCollection();
  const nowIso = new Date().toISOString();

  const ops = allowedLeads.map((lead) => {
    const dedupeKey = lead.dedupeKey || buildDedupeKey(lead);
    const targetWorkspaceId = lead.workspaceId || workspaceId;
    return {
      updateOne: {
        filter: { workspaceId: targetWorkspaceId, dedupeKey },
        update: {
          $set: {
            name: lead.name,
            type: lead.type,
            city: lead.city,
            country: lead.country,
            countryVerified: lead.countryVerified,
            followers: lead.followers,
            postsPerWeek: lead.postsPerWeek,
            email: lead.email,
            emailVerification: lead.emailVerification,
            whatsapp: lead.whatsapp,
            instagram: lead.instagram,
            website: lead.website,
            domain: lead.domain,
            normalizedName: lead.normalizedName,
            companySize: lead.companySize,
            score: lead.score,
            whyThisLead: lead.whyThisLead,
            matchReasons: lead.matchReasons,
            aiMessage: lead.aiMessage,
            sourcePlatform: lead.sourcePlatform,
            sourceUrl: lead.sourceUrl,
            sourceSnippet: lead.sourceSnippet,
            rawText: lead.rawText || lead.sourceSnippet,
            linkedinHeadline: lead.linkedinHeadline,
            linkedinCompany: lead.linkedinCompany,
            linkedinDescription: lead.linkedinDescription,
            linkedinDiscoveryQuery: lead.linkedinDiscoveryQuery,
            qualificationExplanation: lead.qualificationExplanation,
            qualificationCategory: lead.qualificationCategory,
            serviceOpportunity: lead.serviceOpportunity,
            outreachAngle: lead.outreachAngle,
            hiringSignal: lead.hiringSignal,
            budgetSignal: lead.budgetSignal,
            niche: lead.niche,
            lastSeenAt: nowIso,
          },
          $setOnInsert: {
            id: randomUUID(),
            dedupeKey,
            workspaceId: targetWorkspaceId,
            createdAt: lead.createdAt || nowIso,
            status: lead.status || "new",
            notes: lead.notes,
            tags: lead.tags ?? [],
            activity: [
              {
                id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: "created" as const,
                detail: `Discovered via ${lead.sourcePlatform || "search"}`,
                at: nowIso,
              },
            ],
          },
        },
        upsert: true,
      },
    };
  });

  const bulkRes = await col.bulkWrite(ops, { ordered: false });
  if (bulkRes.upsertedCount > 0 || bulkRes.matchedCount > 0) {
    invalidateOverviewCache(workspaceId);
  }
  return {
    insertedCount: bulkRes.upsertedCount,
    updatedCount: bulkRes.matchedCount,
    skippedLimitCount,
    limitReached: quota.isDemo && skippedLimitCount > 0,
    leadLimit: quota.leadLimit,
  };
}
