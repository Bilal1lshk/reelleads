import crypto from "node:crypto";
import {
  buildPersonalizedPitch,
  computeLeadScore,
  extractContactsFromText,
} from "@/lib/connectors/scoring";
import { inferLocationFromText, resolveCountryFilters } from "@/lib/countries";
import { buildDedupeKey } from "@/lib/mongodb";
import {
  extractLinkedInProfileFields,
  generateLinkedInQueries,
  hasSaaSProductEvidence,
  rememberUniqueLinkedInProfile,
} from "@/lib/connectors/linkedin-search-utils";
import { searchTavily } from "@/lib/connectors/linkedin-tavily-request";
import { qualifyLinkedInLeads } from "@/lib/connectors/linkedin-qualification";
import type {
  Lead,
  LeadType,
  SearchLeadsParams,
} from "@/types/lead";
import type { SourceContext, SourceResult } from "@/lib/connectors/source-utils";

type TavilySearchResult = {
  title?: string;
  url?: string;
  content?: string;
  raw_content?: string | null;
};

function companySizeFromText(text: string): Lead["companySize"] {
  const range = text.match(/\b(\d+)\s*[-–]\s*(\d+)\s+employees\b/i);
  const count = text.match(/\b(\d+)\+?\s+employees\b/i);
  const lower = range ? Number(range[1]) : undefined;
  const upper = range ? Number(range[2]) : count ? Number(count[1]) : undefined;
  if (upper === undefined) return undefined;
  if ((lower ?? upper) <= 10) return "solo";
  if (upper <= 50) return "small";
  if (upper <= 250) return "medium";
  return "large";
}

function inferLeadType(text: string, fallback: LeadType): LeadType {
  if (/\b(agency|studio|consultancy)\b/i.test(text)) return "agency";
  if (/\b(coach|coaching|consultant)\b/i.test(text)) return "coach";
  if (/\b(youtuber|youtube channel)\b/i.test(text)) return "youtuber";
  if (/\b(creator|influencer)\b/i.test(text)) return "creator";
  return fallback;
}

function splitList(value?: string): string[] {
  return (value || "")
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function createLead(
  result: TavilySearchResult,
  query: string,
  industry: string,
  fallbackType: LeadType,
  params: SearchLeadsParams
): Lead | undefined {
  const profile = extractLinkedInProfileFields({
    title: result.title,
    content: result.content,
    rawContent: result.raw_content || undefined,
    url: result.url,
    query,
  });
  if (!profile) return undefined;

  const description =
    profile.description ||
    [result.content, result.raw_content].filter(Boolean).join("\n").trim() ||
    "";
  const evidence = [profile.headline, profile.currentCompany, description]
    .filter(Boolean)
    .join("\n");
  const location = inferLocationFromText(evidence);
  const country = location.country || "Unknown";
  const city = location.city || "";
  const type = inferLeadType(evidence, fallbackType);
  const contacts = extractContactsFromText(evidence);
  const id = `li-${crypto
    .createHash("sha1")
    .update(profile.profileUrl)
    .digest("hex")
    .slice(0, 16)}`;

  const baseLead: Omit<Lead, "score"> = {
    id,
    name: profile.fullName,
    type,
    city,
    country,
    countryVerified: Boolean(location.country),
    companySize: companySizeFromText(evidence),
    whyThisLead: "LinkedIn profile found; qualification pending.",
    email: contacts.email,
    whatsapp: contacts.whatsapp,
    website: contacts.website,
    sourcePlatform: "linkedin",
    sourceUrl: profile.profileUrl,
    sourceSnippet: (result.content || profile.headline || "").slice(0, 500) || undefined,
    rawText: evidence.slice(0, 2000) || undefined,
    linkedinHeadline: profile.headline,
    linkedinCompany: profile.currentCompany,
    linkedinDescription: description.slice(0, 1200) || undefined,
    linkedinDiscoveryQuery: query,
    hiringSignal: profile.headline,
    niche: industry || params.niche,
    aiMessage: buildPersonalizedPitch({
      name: profile.fullName,
      type,
      niche: industry || params.niche,
      platform: "linkedin",
      offer: params.offer,
      signalText: profile.headline || description,
    }),
    status: "new",
    createdAt: new Date().toISOString(),
  };
  const lead: Lead = { ...baseLead, score: computeLeadScore(baseLead) };
  lead.dedupeKey = buildDedupeKey(lead);
  return lead;
}

export async function fetchAdvancedLinkedInLeads(
  params: SearchLeadsParams,
  ctx: SourceContext
): Promise<SourceResult> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    return {
      leads: [],
      warning: "LinkedIn search requires TAVILY_API_KEY in the server environment.",
    };
  }

  const { allowed: countries } = resolveCountryFilters(params);
  const jobTitles = params.targetJobTitles?.length
    ? params.targetJobTitles
    : ["Founder", "Co-Founder", "CEO", "Owner", "Head of Marketing", "Growth Lead"];
  const cities = params.targetCities?.length
    ? params.targetCities
    : params.city?.trim()
      ? [params.city.trim()]
      : [];
  const keywords = splitList(params.keywords);
  const requestedBudget =
    params.maxQueries ||
    Number(process.env.TAVILY_LINKEDIN_MAX_QUERIES) ||
    12;
  const maxQueries = Math.max(1, Math.min(30, Math.floor(requestedBudget)));
  const concurrency = Math.max(
    1,
    Math.min(4, Number(process.env.TAVILY_LINKEDIN_CONCURRENCY) || 2)
  );
  const queries = generateLinkedInQueries({
    industries: params.niche.split(/[,;|/]+/).map((value) => value.trim()).filter(Boolean),
    jobTitles,
    countries,
    cities,
    keywords,
    maxQueries,
  });
  const searchDepth = params.searchDepth || (params.count >= 25 ? "advanced" : "basic");
  const seenProfiles = new Set<string>();
  const leads: Lead[] = [];
  const errors: string[] = [];
  let queryUsage = 0;
  let queriesCompleted = 0;
  let duplicateLeadsRemoved = 0;

  ctx.onLinkedInProgress?.({
    status: "running",
    totalQueries: queries.length,
    queriesCompleted,
    queryUsage,
    leadsDiscovered: 0,
    duplicateLeadsRemoved,
    qualifiedLeads: 0,
  });

  for (let offset = 0; offset < queries.length && leads.length < params.count; offset += concurrency) {
    if (ctx.signal.aborted) {
      return {
        leads,
        warning: "LinkedIn search cancelled before all query variations completed.",
      };
    }
    const batch = queries.slice(offset, offset + concurrency);
    const outcomes = await Promise.all(
      batch.map(async (query) => {
        try {
          const result = await searchTavily(
            query.query,
            searchDepth,
            ctx.signal,
            apiKey,
            {
              onRequest: () => {
                queryUsage += 1;
              },
            }
          );
          return { query, ...result };
        } catch (error) {
          return {
            query,
            results: [] as TavilySearchResult[],
            error: error instanceof Error ? error.message : "Search failed",
          };
        }
      })
    );

    for (const outcome of outcomes) {
      queriesCompleted += 1;
      if (outcome.error) {
        errors.push(outcome.error);
        continue;
      }
      const freshLeads: Lead[] = [];
      for (const result of outcome.results) {
        const lead = createLead(
          result,
          outcome.query.query,
          outcome.query.industry,
          params.clientTypes[0] || "local_brand",
          params
        );
        if (!lead) {
          continue;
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
        const profileUrl = rememberUniqueLinkedInProfile(lead.sourceUrl, seenProfiles);
        if (!profileUrl) {
          duplicateLeadsRemoved += 1;
          continue;
        }
        lead.sourceUrl = profileUrl;
        leads.push(lead);
        freshLeads.push(lead);
        ctx.partial.push(lead);
        if (leads.length >= params.count) break;
      }
      ctx.onLinkedInProgress?.({
        status: "running",
        totalQueries: queries.length,
        queriesCompleted,
        queryUsage,
        leadsDiscovered: leads.length,
        duplicateLeadsRemoved,
        qualifiedLeads: 0,
        currentQuery: outcome.query.query,
        leads: freshLeads,
      });
      if (leads.length >= params.count) break;
    }
  }

  const qualification = await qualifyLinkedInLeads(leads, {
    industries: params.niche.split(/[,;|/]+/).map((value) => value.trim()).filter(Boolean),
    jobTitles,
    countries,
    cities,
    companySize: params.companySize,
    businessContext: params.offer,
  });
  const qualifiedByUrl = new Map(
    qualification.leads.map((lead) => [lead.sourceUrl?.toLowerCase(), lead])
  );
  const finalLeads = leads.map(
    (lead) => qualifiedByUrl.get(lead.sourceUrl?.toLowerCase()) || lead
  );
  const warningMessages = [
    ...errors,
    ...(qualification.warning ? [qualification.warning] : []),
    finalLeads.length < params.count
      ? `Search budget exhausted after ${queriesCompleted} of ${queries.length} queries; found ${finalLeads.length} of ${params.count} requested profiles.`
      : undefined,
  ].filter((message): message is string => Boolean(message));

  ctx.onLinkedInProgress?.({
    status: ctx.signal.aborted
      ? "cancelled"
      : errors.length > 0 && finalLeads.length === 0
        ? "failed"
        : "completed",
    totalQueries: queries.length,
    queriesCompleted,
    queryUsage,
    leadsDiscovered: leads.length,
    duplicateLeadsRemoved,
    qualifiedLeads: finalLeads.length,
    message: warningMessages.join(" "),
  });

  return {
    leads: finalLeads,
    warning: warningMessages.length ? warningMessages.join(" ") : undefined,
  };
}
