export interface LinkedInQueryInput {
  industries: string[];
  jobTitles: string[];
  countries: string[];
  cities: string[];
  keywords: string[];
  maxQueries: number;
}

export interface LinkedInQuery {
  query: string;
  industry: string;
  jobTitle: string;
  location: string;
}

function uniqueClean(values: string[]): string[] {
  const result = new Map<string, string>();
  for (const raw of values) {
    const value = raw.trim().replace(/\s+/g, " ");
    const key = value.toLocaleLowerCase();
    if (value && !result.has(key)) result.set(key, value);
  }
  return [...result.values()];
}

export function generateLinkedInQueries(
  input: LinkedInQueryInput
): LinkedInQuery[] {
  const industries = uniqueClean(input.industries);
  const jobTitles = uniqueClean(input.jobTitles);
  const countries = uniqueClean(input.countries);
  const cities = uniqueClean(input.cities);
  const cityCountryPairs = cities.flatMap((city) =>
    countries.map((country) => `${city}, ${country}`)
  );
  const locations = uniqueClean([
    ...cityCountryPairs,
    ...cities,
    ...countries,
  ]);
  const keywords = uniqueClean(input.keywords);
  const titles = jobTitles.length
    ? jobTitles
    : ["Founder", "Co-Founder", "CEO", "Owner", "Head of Marketing", "Growth Lead"];
  const places = locations.length ? locations : [""];
  const searchTerms = keywords.length ? keywords : [""];
  const budget = Math.max(1, Math.min(30, Math.floor(input.maxQueries) || 12));
  const candidates: LinkedInQuery[] = [];

  for (const industry of industries.length ? industries : [""]) {
    for (const jobTitle of titles) {
      for (const location of places) {
        for (const keyword of searchTerms) {
          const terms = [
            "site:linkedin.com/in",
            `"${jobTitle}"`,
            industry ? `"${industry}"` : "",
            location ? `"${location}"` : "",
            keyword ? `"${keyword}"` : "",
          ].filter(Boolean);
          candidates.push({
            query: terms.join(" "),
            industry,
            jobTitle,
            location,
          });
        }
      }
    }
  }

  const seen = new Set<string>();
  const prioritizedQueries = candidates.filter((candidate) => {
    const key = candidate.query.toLocaleLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const broaderQueries: LinkedInQuery[] = [];
  if (prioritizedQueries.length < budget) {
    for (const jobTitle of titles) {
      for (const location of places) {
        for (const industry of industries) {
          const query = [
            "site:linkedin.com/in",
            `"${jobTitle}"`,
            industry ? `"${industry}"` : "",
            location ? `"${location}"` : "",
          ]
            .filter(Boolean)
            .join(" ");
          const key = query.toLocaleLowerCase().replace(/\s+/g, " ").trim();
          if (seen.has(key)) continue;
          seen.add(key);
          broaderQueries.push({ query, industry, jobTitle, location });
        }
      }
    }
  }

  return [...prioritizedQueries, ...broaderQueries].slice(0, budget);
}

export function normalizeLinkedInProfileUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    if (!/(^|\.)linkedin\.com$/i.test(url.hostname)) return undefined;
    const match = url.pathname.match(/^\/in\/([^/]+)\/?$/i);
    if (!match) return undefined;
    const slug = decodeURIComponent(match[1]).trim().toLowerCase();
    if (!slug || slug === "me") return undefined;
    return `https://www.linkedin.com/in/${encodeURIComponent(slug)}`;
  } catch {
    return undefined;
  }
}

export function rememberUniqueLinkedInProfile(
  value: string | undefined,
  seen: Set<string>
): string | undefined {
  const profileUrl = normalizeLinkedInProfileUrl(value);
  if (!profileUrl || seen.has(profileUrl)) return undefined;
  seen.add(profileUrl);
  return profileUrl;
}

export function hasSaaSProductEvidence(
  fields: Array<string | undefined>
): boolean {
  return /\b(saas|software(?:\s+as\s+a\s+service)?|developer tools?|devtools|cloud (?:software|platform)|software platform|api platform|web app|mobile app)\b/i.test(
    fields.filter(Boolean).join(" ")
  );
}

export function extractLinkedInProfileFields(input: {
  title?: string;
  content?: string;
  rawContent?: string;
  url?: string;
  query: string;
}): {
  profileUrl: string;
  fullName: string;
  headline?: string;
  currentCompany?: string;
  description?: string;
  sourceUrl: string;
  discoveryQuery: string;
} | undefined {
  const profileUrl = normalizeLinkedInProfileUrl(input.url);
  if (!profileUrl) return undefined;

  const title = (input.title || "")
    .replace(/\s*(?:\||-)\s*LinkedIn.*$/i, "")
    .trim();
  const titleParts = title
    .split(/\s+[|–—-]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const fullName = titleParts[0] || "";
  if (
    fullName.length < 2 ||
    /^(linkedin member|linkedin|profile|home)$/i.test(fullName)
  ) {
    return undefined;
  }

  const text = [input.content, input.rawContent]
    .filter((part): part is string => Boolean(part?.trim()))
    .join("\n")
    .trim();
  const headline = titleParts.slice(1).join(" - ") || undefined;
  const companyMatch = headline?.match(/\b(?:at|@)\s+([^|,;]+)/i);
  const description =
    text.length > 0 ? text.slice(0, 1200).trim() : undefined;

  return {
    profileUrl,
    fullName: fullName.slice(0, 120),
    headline: headline?.slice(0, 300),
    currentCompany: companyMatch?.[1]?.trim().slice(0, 160),
    description,
    sourceUrl: profileUrl,
    discoveryQuery: input.query,
  };
}
