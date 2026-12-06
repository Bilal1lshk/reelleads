import crypto from "node:crypto";
import {
  buildPersonalizedPitch,
  buildWhyThisLead,
  computeLeadScore,
  extractContactsFromText,
} from "@/lib/connectors/scoring";
import {
  getCached,
  setCached,
  splitNiches,
  type SourceContext,
  type SourceResult,
} from "@/lib/connectors/source-utils";
import {
  getHubCity,
  inferLocationFromText,
  resolveCountryFilters,
} from "@/lib/countries";
import { buildDedupeKey } from "@/lib/mongodb";
import type { Lead, LeadType, SearchLeadsParams } from "@/types/lead";
import { fetchAdvancedLinkedInLeads } from "@/lib/connectors/linkedin-tavily";

interface TavilyResultItem {
  title?: string;
  url?: string;
  content?: string;
  score?: number;
}

interface TavilySearchResponse {
  results?: TavilyResultItem[];
  detail?: string;
}

const MAX_QUERIES_PER_RUN = 6;
const TAVILY_CAP = 60;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const EXCLUDED_DOMAINS = [
  "yelp.com",
  "yellowpages.com",
  "bbb.org",
  "mapquest.com",
  "tripadvisor.com",
  "indeed.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "wikipedia.org",
];

interface TavilyQuerySpec {
  query: string;
  targetCountry?: string;
  niche: string;
}

const CLIENT_TYPE_HINTS: Record<LeadType, string> = {
  local_brand: "local business brand shop",
  agency: "agency studio",
  coach: "coach clinic practice",
  creator: "creator studio",
  youtuber: "studio media",
};

function buildTavilyQueries(params: SearchLeadsParams): TavilyQuerySpec[] {
  const niches = splitNiches(params.niche);
  const { allowed } = resolveCountryFilters(params);
  const countries = allowed.length > 0 ? allowed : [""];
  const types =
    params.clientTypes.length > 0
      ? params.clientTypes
      : (["local_brand"] as LeadType[]);
  const queries: TavilyQuerySpec[] = [];
  const kw = params.keywords?.trim() || "";

  // Focus heavily on keywords + niches + countries: one pass per country (or global) then per niche.
  const locationTargets = allowed.length > 0 ? allowed : (params.city?.trim() ? [params.city.trim()] : [""]);

  for (const niche of niches) {
    for (const loc of locationTargets) {
      if (queries.length >= MAX_QUERIES_PER_RUN) break;
      const location = params.city?.trim() || (loc ? getHubCity(loc) || loc : "");
      const typeHint = CLIENT_TYPE_HINTS[types[queries.length % types.length]] || "business";

      queries.push({
        query: [niche, kw, typeHint, location, "official website contact email"].filter(Boolean).join(" "),
        targetCountry: loc || undefined,
        niche,
      });

      if (queries.length < MAX_QUERIES_PER_RUN) {
        queries.push({
          query: [niche, kw, location, "company website founder contact"].filter(Boolean).join(" "),
          targetCountry: loc || undefined,
          niche,
        });
      }

      if (queries.length < MAX_QUERIES_PER_RUN && (kw || params.count >= 25)) {
        queries.push({
          query: [niche, kw, location, "LinkedIn profile website email"].filter(Boolean).join(" "),
          targetCountry: loc || undefined,
          niche,
        });
      }
    }
    if (queries.length >= MAX_QUERIES_PER_RUN) break;
  }

  return queries.slice(0, MAX_QUERIES_PER_RUN);
}

function cleanBusinessName(title: string, url: string): string {
  const cleaned = title
    .replace(/\s*[|–—-]\s*(Home|Contact|About|Official Site).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length >= 2) return cleaned.slice(0, 80);
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Local Business";
  }
}

async function scrapeWebsiteContacts(url: string, parentSignal?: AbortSignal) {
  try {
    const signal = parentSignal
      ? AbortSignal.any([parentSignal, AbortSignal.timeout(3500)])
      : AbortSignal.timeout(3500);
    const res = await fetch(url, {
      headers: { "User-Agent": "NicheleadsBot/1.0" },
      signal,
    });
    if (!res.ok) return {};
    const html = await res.text();
    return extractContactsFromText(html.slice(0, 60_000));
  } catch {
    return {};
  }
}

export async function fetchTavilyLeads(
  params: SearchLeadsParams,
  ctx?: SourceContext
): Promise<SourceResult> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    return {
      leads: [],
      warning: "Tavily: Set TAVILY_API_KEY in .env to enable local business research.",
    };
  }

  const rawQueries = buildTavilyQueries(params);
  const runIdx = params.runIndex ?? 0;
  const queries =
    runIdx > 0 && rawQueries.length > 1
      ? [
          ...rawQueries.slice(runIdx % rawQueries.length),
          ...rawQueries.slice(0, runIdx % rawQueries.length),
        ]
      : rawQueries;

  let days: number | undefined;
  if (params.sinceIso) {
    const ageMs = Date.now() - new Date(params.sinceIso).getTime();
    if (Number.isFinite(ageMs) && ageMs > 0) {
      days = Math.max(1, Math.min(30, Math.ceil(ageMs / (24 * 60 * 60 * 1000))));
    }
  }

  const searchDepth = params.count >= 25 ? "advanced" : "basic";
  const targetType: LeadType = params.clientTypes.includes("local_brand")
    ? "local_brand"
    : params.clientTypes[0] || "local_brand";

  const seenUrls = new Set<string>();
  const collected: Lead[] = [];
  const errors: string[] = [];

  for (const q of queries) {
    if (ctx?.signal.aborted || collected.length >= TAVILY_CAP) break;

    const cacheKey = `tavily:v1:${searchDepth}:d=${days ?? ""}:r=${runIdx % 4}:${crypto
      .createHash("sha256")
      .update(q.query.toLowerCase())
      .digest("hex")
      .slice(0, 16)}`;

    let results = await getCached<TavilyResultItem[]>(cacheKey, CACHE_TTL_MS);

    if (!results) {
      try {
        const fetchSignal = ctx?.signal
          ? AbortSignal.any([ctx.signal, AbortSignal.timeout(12_000)])
          : AbortSignal.timeout(12_000);

        const res = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            api_key: apiKey,
            query: q.query,
            search_depth: searchDepth,
            max_results: params.count >= 25 ? 15 : 10,
            include_answer: false,
            include_raw_content: false,
            exclude_domains: EXCLUDED_DOMAINS,
            ...(days ? { days } : {}),
          }),
          signal: fetchSignal,
        });

        const data = (await res.json()) as TavilySearchResponse;
        if (!res.ok) {
          errors.push(`Tavily: ${data.detail || `HTTP ${res.status}`}`);
          continue;
        }

        results = data.results ?? [];
        if (results.length > 0) {
          await setCached(cacheKey, results);
        }
      } catch (err) {
        errors.push(
          `Tavily: ${err instanceof Error ? err.message : "Search request failed"}`
        );
        continue;
      }
    }

    for (const item of results) {
      if (ctx?.signal.aborted || collected.length >= TAVILY_CAP) break;
      const url = item.url?.trim();
      if (!url) continue;

      const urlKey = url.toLowerCase();
      if (seenUrls.has(urlKey)) continue;
      seenUrls.add(urlKey);

      const title = item.title?.trim() || "";
      const snippet = (item.content || "").trim();
      const combined = `${title}\n${snippet}\n${url}`;

      let contacts = extractContactsFromText(combined);
      if (!contacts.email && !contacts.whatsapp && !contacts.instagram) {
        const scraped = await scrapeWebsiteContacts(url, ctx?.signal);
        contacts = {
          email: contacts.email || scraped.email,
          whatsapp: contacts.whatsapp || scraped.whatsapp,
          instagram: contacts.instagram || scraped.instagram,
          website: contacts.website || url,
        };
      }

      const name = cleanBusinessName(title, url);
      const inferredLoc = inferLocationFromText(combined);
      const country = inferredLoc.country || q.targetCountry || "Unknown";
      const city = inferredLoc.city || params.city || "";
      const countryVerified = Boolean(inferredLoc.country);

      const baseLead: Omit<Lead, "score"> = {
        id: `tv-${crypto
          .createHash("sha1")
          .update(urlKey)
          .digest("hex")
          .slice(0, 12)}`,
        name,
        type: targetType,
        city,
        country,
        countryVerified,
        whyThisLead: buildWhyThisLead({
          name,
          type: targetType,
          platform: "tavily",
          niche: q.niche,
        }),
        email: contacts.email,
        whatsapp: contacts.whatsapp,
        instagram: contacts.instagram,
        website: contacts.website || url,
        aiMessage: buildPersonalizedPitch({
          name,
          type: targetType,
          niche: q.niche,
          platform: "tavily",
          clientName: params.clientName,
          offer: params.offer,
          signalText: snippet,
        }),
        status: "new",
        createdAt: new Date().toISOString(),
        sourcePlatform: "tavily",
        sourceUrl: url,
        sourceSnippet: snippet.slice(0, 260) || undefined,
        rawText: combined.slice(0, 500),
        niche: q.niche,
      };

      const lead: Lead = {
        ...baseLead,
        score: computeLeadScore(baseLead),
      };
      lead.dedupeKey = buildDedupeKey(lead);

      collected.push(lead);
      ctx?.partial.push(lead);
    }
  }

  return {
    leads: collected,
    warning: errors.length > 0 ? errors[0] : undefined,
  };
}

function cleanLinkedInName(title: string): string {
  const t = (title || "")
    .replace(/\s*\|\s*LinkedIn.*$/i, "")
    .replace(/\s*-\s*LinkedIn.*$/i, "")
    .trim();
  const parts = t.split(/\s+[|\-–—]\s+/).map((p) => p.trim()).filter(Boolean);
  const name = parts[0] || t;
  return name.replace(/\s+/g, " ").slice(0, 80) || "LinkedIn lead";
}

function extractLinkedInRole(title: string, snippet: string): string | undefined {
  const t = (title || "").replace(/\s*\|\s*LinkedIn.*$/i, "").trim();
  const parts = t.split(/\s+[|\-–—]\s+/).map((p) => p.trim()).filter(Boolean);
  const role = parts.slice(1).join(" - ");
  const combined = role || snippet;
  const m = combined.match(/\b(founder|co[- ]?founder|ceo|cto|owner|head of growth|head of marketing|growth lead|product marketing|vp marketing|cmo|developer|indie hacker)\b/i);
  return m ? m[0] : (role ? role.slice(0, 80) : undefined);
}

function buildLinkedInTavilyQueries(params: SearchLeadsParams): TavilyQuerySpec[] {
  const niches = splitNiches(params.niche);
  const { allowed } = resolveCountryFilters(params);
  const hasLocationFilter = allowed.length > 0 || Boolean(params.city?.trim());
  const locations = allowed.length > 0 ? allowed : (params.city?.trim() ? [params.city.trim()] : [""]);
  const kw = params.keywords?.trim() || "";
  const queries: TavilyQuerySpec[] = [];

  // Focus on keywords + niches + countries completely.
  for (const niche of niches) {
    for (const loc of locations) {
      if (queries.length >= MAX_QUERIES_PER_RUN) break;
      const location = params.city?.trim() || loc || "";
      const locText = location ? `"${location}"` : "";
      queries.push({
        query: [`site:linkedin.com/in`, `"${niche}"`, kw, locText, '(founder OR co-founder OR CEO OR CTO OR "head of growth" OR "head of marketing")', "email website"].filter(Boolean).join(" "),
        targetCountry: location || undefined,
        niche,
      });
      if (queries.length < MAX_QUERIES_PER_RUN) {
        queries.push({
          query: [`site:linkedin.com/company`, `"${niche}"`, kw, locText, "founder contact email website SaaS"].filter(Boolean).join(" "),
          targetCountry: location || undefined,
          niche,
        });
      }
    }
    if (queries.length >= MAX_QUERIES_PER_RUN) break;
  }

  if (!hasLocationFilter && queries.length < MAX_QUERIES_PER_RUN) {
    const niche = niches[0] || "SaaS";
    queries.push({
      query: [`site:linkedin.com/in`, `"${niche}"`, kw, "(building in public OR product hunt OR launched beta) founder"].filter(Boolean).join(" "),
      targetCountry: undefined,
      niche,
    });
  }

  return queries.slice(0, MAX_QUERIES_PER_RUN);
}

export async function fetchLinkedInLeadsViaTavily(
  params: SearchLeadsParams,
  ctx?: SourceContext
): Promise<SourceResult> {
  const controller = new AbortController();
  const signal = ctx?.signal || controller.signal;
  const progressContext: SourceContext = ctx || { signal, partial: [] };
  return fetchAdvancedLinkedInLeads(params, progressContext);
}

async function fetchLegacyLinkedInLeadsViaTavily(
  params: SearchLeadsParams,
  ctx?: SourceContext
): Promise<SourceResult> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    return { leads: [], warning: "LinkedIn (Tavily): Set TAVILY_API_KEY in .env to enable LinkedIn search." };
  }
  const rawQueries = buildLinkedInTavilyQueries(params);
  const runIdx = params.runIndex ?? 0;
  const queries = runIdx > 0 && rawQueries.length > 1
    ? [...rawQueries.slice(runIdx % rawQueries.length), ...rawQueries.slice(0, runIdx % rawQueries.length)]
    : rawQueries;
  const seenUrls = new Set<string>();
  const collected: Lead[] = [];
  const errors: string[] = [];
  const targetType: LeadType = params.clientTypes[0] || "local_brand";

  for (const q of queries) {
    if (ctx?.signal.aborted || collected.length >= TAVILY_CAP) break;
    const cacheKey = `tavily-li:v1:r=${runIdx % 4}:${crypto.createHash("sha256").update(q.query.toLowerCase()).digest("hex").slice(0, 16)}`;
    let results = await getCached<TavilyResultItem[]>(cacheKey, CACHE_TTL_MS);
    if (!results) {
      try {
        const fetchSignal = ctx?.signal ? AbortSignal.any([ctx.signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000);
        const res = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ api_key: apiKey, query: q.query, search_depth: params.count >= 25 ? "advanced" : "basic", max_results: params.count >= 25 ? 15 : 10, include_answer: false, include_raw_content: false }),
          signal: fetchSignal,
        });
        const data = (await res.json()) as TavilySearchResponse;
        if (!res.ok) { errors.push(`LinkedIn (Tavily): ${data.detail || `HTTP ${res.status}`}`); continue; }
        results = data.results ?? [];
        if (results.length > 0) await setCached(cacheKey, results);
      } catch (err) {
        errors.push(`LinkedIn (Tavily): ${err instanceof Error ? err.message : "Search request failed"}`);
        continue;
      }
    }
    for (const item of results) {
      if (ctx?.signal.aborted || collected.length >= TAVILY_CAP) break;
      const url = item.url?.trim();
      if (!url) continue;
      const urlKey = url.toLowerCase();
      if (seenUrls.has(urlKey)) continue;
      if (!/linkedin\.com\/(in|company)\//i.test(url)) continue;
      seenUrls.add(urlKey);
      const title = item.title?.trim() || "";
      const snippet = (item.content || "").trim();
      const combined = `${title}\n${snippet}\n${url}`;
      const contacts = extractContactsFromText(combined);
      const name = cleanLinkedInName(title);
      const role = extractLinkedInRole(title, snippet);
      const inferredLoc = inferLocationFromText(combined);
      const country = inferredLoc.country || q.targetCountry || "Unknown";
      const city = inferredLoc.city || params.city || "";
      const countryVerified = Boolean(inferredLoc.country);
      const website = contacts.website && !/linkedin\.com/i.test(contacts.website) ? contacts.website : undefined;
      const baseLead: Omit<Lead, "score"> = {
        id: `li-${crypto.createHash("sha1").update(urlKey).digest("hex").slice(0, 12)}`,
        name,
        type: targetType,
        city,
        country,
        countryVerified,
        whyThisLead: buildWhyThisLead({ name, type: targetType, platform: "linkedin", niche: q.niche, hiringSignal: role }),
        email: contacts.email,
        whatsapp: contacts.whatsapp,
        instagram: contacts.instagram,
        website,
        aiMessage: buildPersonalizedPitch({ name, type: targetType, niche: q.niche, platform: "linkedin", clientName: params.clientName, offer: params.offer, signalText: snippet }),
        status: "new",
        createdAt: new Date().toISOString(),
        sourcePlatform: "linkedin",
        sourceUrl: url,
        sourceSnippet: snippet.slice(0, 260) || undefined,
        rawText: combined.slice(0, 500),
        hiringSignal: role,
        niche: q.niche,
      };
      const lead: Lead = { ...baseLead, score: computeLeadScore(baseLead) };
      lead.dedupeKey = buildDedupeKey(lead);
      collected.push(lead);
      ctx?.partial.push(lead);
    }
  }
  return { leads: collected, warning: errors.length > 0 && collected.length === 0 ? errors[0] : undefined };
}

function cleanXName(title: string, url: string): string {
  const t = (title || "")
    .replace(/\s+on X:.*$/i, "")
    .replace(/\s*\(@[^)]+\)\s*\/\s*X.*$/i, "")
    .replace(/\s*\|\s*X.*$/i, "")
    .replace(/\s*-\s*X.*$/i, "")
    .trim();
  if (t && t.length >= 2) return t.slice(0, 80);
  const m = url.match(/(?:x\.com|twitter\.com)\/([^/?#]+)/i);
  return m ? m[1] : "X lead";
}

function buildXTavilyQueries(params: SearchLeadsParams): TavilyQuerySpec[] {
  const niches = splitNiches(params.niche);
  const { allowed } = resolveCountryFilters(params);
  const hasLocationFilter = allowed.length > 0 || Boolean(params.city?.trim());
  const locations = allowed.length > 0 ? allowed : (params.city?.trim() ? [params.city.trim()] : [""]);
  const kw = params.keywords?.trim() || "";
  const queries: TavilyQuerySpec[] = [];
  for (let i = 0; i < niches.length && queries.length < MAX_QUERIES_PER_RUN; i++) {
    const niche = niches[i];
    const location = locations[i % locations.length] || "";
    const locText = location ? `"${location}"` : "";
    queries.push({ query: [`site:x.com`, `"${niche}" founder OR SaaS OR "building in public"`, kw, locText, "email OR website"].filter(Boolean).join(" "), targetCountry: location || undefined, niche });
    if (queries.length < MAX_QUERIES_PER_RUN) {
      queries.push({ query: [`site:twitter.com`, `"${niche}"`, kw, locText, "SaaS founder launched beta demo"].filter(Boolean).join(" "), targetCountry: location || undefined, niche });
    }
    if (!hasLocationFilter && queries.length < MAX_QUERIES_PER_RUN) {
      queries.push({ query: [`site:x.com`, `"${niche}"`, kw, "indie hacker product hunt launched SaaS"].filter(Boolean).join(" "), targetCountry: undefined, niche });
    }
  }
  return queries.slice(0, MAX_QUERIES_PER_RUN);
}

export async function fetchXLeadsViaTavily(
  params: SearchLeadsParams,
  ctx?: SourceContext
): Promise<SourceResult> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return { leads: [], warning: "X (Tavily): Set TAVILY_API_KEY in .env to enable X/Twitter search." };
  const rawQueries = buildXTavilyQueries(params);
  const runIdx = params.runIndex ?? 0;
  const queries = runIdx > 0 && rawQueries.length > 1 ? [...rawQueries.slice(runIdx % rawQueries.length), ...rawQueries.slice(0, runIdx % rawQueries.length)] : rawQueries;
  const seenUrls = new Set<string>();
  const collected: Lead[] = [];
  const errors: string[] = [];
  const targetType: LeadType = params.clientTypes[0] || "local_brand";

  for (const q of queries) {
    if (ctx?.signal.aborted || collected.length >= TAVILY_CAP) break;
    const cacheKey = `tavily-x:v1:r=${runIdx % 4}:${crypto.createHash("sha256").update(q.query.toLowerCase()).digest("hex").slice(0, 16)}`;
    let results = await getCached<TavilyResultItem[]>(cacheKey, CACHE_TTL_MS);
    if (!results) {
      try {
        const fetchSignal = ctx?.signal ? AbortSignal.any([ctx.signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000);
        const res = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ api_key: apiKey, query: q.query, search_depth: params.count >= 25 ? "advanced" : "basic", max_results: params.count >= 25 ? 15 : 10, include_answer: false, include_raw_content: false }),
          signal: fetchSignal,
        });
        const data = (await res.json()) as TavilySearchResponse;
        if (!res.ok) { errors.push(`X (Tavily): ${data.detail || `HTTP ${res.status}`}`); continue; }
        results = data.results ?? [];
        if (results.length > 0) await setCached(cacheKey, results);
      } catch (err) {
        errors.push(`X (Tavily): ${err instanceof Error ? err.message : "Search request failed"}`);
        continue;
      }
    }
    for (const item of results) {
      if (ctx?.signal.aborted || collected.length >= TAVILY_CAP) break;
      const url = item.url?.trim();
      if (!url) continue;
      const urlKey = url.toLowerCase();
      if (seenUrls.has(urlKey)) continue;
      if (!/(x\.com|twitter\.com)\//i.test(url)) continue;
      seenUrls.add(urlKey);
      const title = item.title?.trim() || "";
      const snippet = (item.content || "").trim();
      const combined = `${title}\n${snippet}\n${url}`;
      const contacts = extractContactsFromText(combined);
      const name = cleanXName(title, url);
      const inferredLoc = inferLocationFromText(combined);
      const country = inferredLoc.country || q.targetCountry || "Unknown";
      const city = inferredLoc.city || params.city || "";
      const countryVerified = Boolean(inferredLoc.country);
      const website = contacts.website && !/(x\.com|twitter\.com|linkedin\.com)/i.test(contacts.website) ? contacts.website : undefined;
      const baseLead: Omit<Lead, "score"> = {
        id: `x-${crypto.createHash("sha1").update(urlKey).digest("hex").slice(0, 12)}`,
        name,
        type: targetType,
        city,
        country,
        countryVerified,
        whyThisLead: buildWhyThisLead({ name, type: targetType, platform: "x", niche: q.niche }),
        email: contacts.email,
        whatsapp: contacts.whatsapp,
        instagram: contacts.instagram,
        website,
        aiMessage: buildPersonalizedPitch({ name, type: targetType, niche: q.niche, platform: "x", clientName: params.clientName, offer: params.offer, signalText: snippet }),
        status: "new",
        createdAt: new Date().toISOString(),
        sourcePlatform: "x",
        sourceUrl: url,
        sourceSnippet: snippet.slice(0, 260) || undefined,
        rawText: combined.slice(0, 500),
        niche: q.niche,
      };
      const lead: Lead = { ...baseLead, score: computeLeadScore(baseLead) };
      lead.dedupeKey = buildDedupeKey(lead);
      collected.push(lead);
      ctx?.partial.push(lead);
    }
  }
  return { leads: collected, warning: errors.length > 0 && collected.length === 0 ? errors[0] : undefined };
}
