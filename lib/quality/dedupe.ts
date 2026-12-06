import { FREE_EMAIL_DOMAINS } from "@/lib/quality/email-verify";
import { normalizeLinkedInProfileUrl } from "@/lib/connectors/linkedin-search-utils";
import type { Lead } from "@/types/lead";

const LEGAL_SUFFIX_RE =
  /\b(llc|inc|incorporated|ltd|limited|corp|corporation|gmbh|sarl|pty|co|company|plc|ag|bv)\b/gi;

export function normalizeDomain(input?: string | null): string {
  if (!input) return "";
  let s = input.trim().toLowerCase();
  if (!s) return "";
  if (s.includes("@") && !s.includes("://")) {
    const domain = s.split("@")[1] || "";
    return FREE_EMAIL_DOMAINS.has(domain) ? "" : domain.replace(/^www\./, "");
  }
  s = s.replace(/^https?:\/\//, "").replace(/^www\./, "");
  s = s.split("/")[0]?.split("?")[0]?.split("#")[0]?.split(":")[0] || "";
  return s;
}

export function normalizeCompanyName(name?: string | null): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(LEGAL_SUFFIX_RE, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractDedupeSignals(lead: Partial<Lead>): {
  email?: string;
  domain?: string;
  normalizedName?: string;
  instagram?: string;
  sourceUrl?: string;
  linkedinUrl?: string;
} {
  const email = lead.email?.trim().toLowerCase() || undefined;
  const domain =
    normalizeDomain(lead.website) ||
    (email ? normalizeDomain(email) : "") ||
    undefined;
  const normName = normalizeCompanyName(lead.name);
  const normalizedName = normName.length >= 3 ? normName : undefined;
  const instagram = lead.instagram
    ?.trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/^https?:\/\/(www\.)?instagram\.com\//, "")
    .replace(/\/+$/, "") || undefined;
  const sourceUrl = lead.sourceUrl?.trim().toLowerCase() || undefined;
  const linkedinUrl =
    lead.sourcePlatform === "linkedin" ||
    /linkedin\.com\/in\//i.test(lead.sourceUrl || "")
      ? normalizeLinkedInProfileUrl(lead.sourceUrl)
      : undefined;

  return { email, domain, normalizedName, instagram, sourceUrl, linkedinUrl };
}

/**
 * Deduplicates an array of leads in-memory by email, domain, and normalized name.
 * Keeps the highest-scoring / most complete record when duplicates collide.
 */
export function deduplicateLeads(leads: Lead[]): {
  unique: Lead[];
  removedCount: number;
} {
  const seenEmails = new Set<string>();
  const seenDomains = new Set<string>();
  const seenNames = new Set<string>();
  const seenLinkedIn = new Set<string>();
  const unique: Lead[] = [];
  let removedCount = 0;

  // Process higher-scored / more complete leads first
  const ordered = [...leads].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  for (const lead of ordered) {
    const signals = extractDedupeSignals(lead);
    const isDup =
      (signals.email && seenEmails.has(signals.email)) ||
      (signals.domain && seenDomains.has(signals.domain)) ||
      (signals.normalizedName && seenNames.has(signals.normalizedName)) ||
      (signals.linkedinUrl && seenLinkedIn.has(signals.linkedinUrl));

    if (isDup) {
      removedCount++;
      continue;
    }

    if (signals.email) seenEmails.add(signals.email);
    if (signals.domain) seenDomains.add(signals.domain);
    if (signals.normalizedName) seenNames.add(signals.normalizedName);
    if (signals.linkedinUrl) seenLinkedIn.add(signals.linkedinUrl);
    unique.push(lead);
  }

  return { unique, removedCount };
}
