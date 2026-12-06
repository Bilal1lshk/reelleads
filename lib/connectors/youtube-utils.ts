import type { LeadType } from "../../types/lead.ts";

export interface YouTubeSearchSpec {
  query: string;
  searchType: "channel" | "video";
  country: string;
  order: "relevance" | "date" | "viewCount";
}

export function getYouTubeCandidateCap(requestedCount?: number): number {
  const base = typeof requestedCount === "number" && requestedCount > 0 ? requestedCount : 50;
  return Math.min(200, Math.max(100, base * 2));
}

export function buildYouTubeSearchSpecs(params: {
  niches: string[];
  countries: string[];
  keywords?: string;
  city?: string;
  runIndex?: number;
  requestedCount?: number;
}): YouTubeSearchSpec[] {
  const niches = params.niches.length > 0 ? params.niches : ["business"];
  const countries = params.countries.length > 0 ? params.countries : [""];
  const kw = params.keywords?.trim() || "";
  const city = params.city?.trim() || "";
  const orders: Array<"relevance" | "date" | "viewCount"> = [
    "relevance",
    "viewCount",
    "date",
  ];
  const primaryOrder = orders[(params.runIndex ?? 0) % orders.length];
  const secondaryOrder = orders[((params.runIndex ?? 0) + 1) % orders.length];

  const specs: YouTubeSearchSpec[] = [];
  const seen = new Set<string>();
  const maxSpecs = (params.requestedCount ?? 50) >= 50 ? 8 : 6;

  const pushSpec = (spec: YouTubeSearchSpec) => {
    if (specs.length >= maxSpecs) return;
    const key = `${spec.searchType}|${spec.country}|${spec.order}|${spec.query.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    specs.push(spec);
  };

  const comboCount = Math.max(niches.length, countries.length);
  for (let i = 0; i < comboCount && specs.length < maxSpecs; i++) {
    const niche = niches[i % niches.length];
    const country = countries[i % countries.length];
    const baseQuery = [niche, kw, city, country].filter(Boolean).join(" ");

    pushSpec({
      query: baseQuery,
      searchType: "channel",
      country,
      order: primaryOrder,
    });

    // Video search with contact intent discovers active creators who put email/website in video descriptions
    pushSpec({
      query: [niche, kw, city, country, '"business inquiries" OR "email"']
        .filter(Boolean)
        .join(" "),
      searchType: "video",
      country,
      order: primaryOrder,
    });
  }

  // Add broader fallback / alternate sort specs if budget remains
  for (let i = 0; i < niches.length && specs.length < maxSpecs; i++) {
    const niche = niches[i];
    const country = countries[i % countries.length];
    pushSpec({
      query: [niche, kw, city, country].filter(Boolean).join(" "),
      searchType: "video",
      country,
      order: secondaryOrder,
    });
    pushSpec({
      query: [niche, kw, country, "contact OR @gmail.com"]
        .filter(Boolean)
        .join(" "),
      searchType: "channel",
      country,
      order: "relevance",
    });
  }

  return specs;
}

export function inferYouTubeLeadType(
  title: string,
  description: string,
  requestedClientTypes: LeadType[] = []
): LeadType {
  const text = `${title} ${description}`.toLowerCase();

  let detected: LeadType = "youtuber";
  if (/\b(agency|studio|marketing team|media group|creative studio)\b/i.test(text)) {
    detected = "agency";
  } else if (/\b(coach|coaching|mentor|consultant|consulting|training)\b/i.test(text)) {
    detected = "coach";
  } else if (
    /\b(brand|shop|store|ecommerce|e-commerce|saas|software|platform|company|startup|official channel)\b/i.test(
      text
    )
  ) {
    detected = "local_brand";
  } else if (/\b(creator|influencer|reels|shorts|vlog|content creator)\b/i.test(text)) {
    detected = "creator";
  }

  if (
    requestedClientTypes.length === 0 ||
    requestedClientTypes.includes(detected)
  ) {
    return detected;
  }

  if (requestedClientTypes.includes("youtuber")) {
    return "youtuber";
  }

  if (requestedClientTypes.includes("creator")) {
    return "creator";
  }

  return detected;
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  if (size <= 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
