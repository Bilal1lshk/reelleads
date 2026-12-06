import {
  buildPersonalizedPitch,
  buildWhyThisLead,
  computeLeadScore,
  extractContactsFromText,
} from "@/lib/connectors/scoring";
import { mapLimit, splitNiches, type SourceContext } from "@/lib/connectors/source-utils";
import {
  buildYouTubeSearchSpecs,
  chunkArray,
  getYouTubeCandidateCap,
  inferYouTubeLeadType,
} from "@/lib/connectors/youtube-utils";
import {
  getIso2,
  inferLocationFromText,
  normalizeCountry,
  resolveCountryFilters,
} from "@/lib/countries";
import { buildDedupeKey } from "@/lib/mongodb";
import type { Lead, SearchLeadsParams } from "@/types/lead";

interface YouTubeSearchItem {
  id?: { channelId?: string; videoId?: string };
  snippet?: {
    channelId?: string;
    channelTitle?: string;
    title?: string;
  };
}

interface YouTubeChannelItem {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    customUrl?: string;
    country?: string;
  };
  statistics?: {
    subscriberCount?: string;
    videoCount?: string;
  };
  contentDetails?: {
    relatedPlaylists?: {
      uploads?: string;
    };
  };
}

interface YouTubePlaylistItem {
  snippet?: {
    title?: string;
    description?: string;
  };
}

const MAX_PLAYLIST_ENRICHMENTS = 60;

async function fetchRecentUploadDescriptions(
  uploadsPlaylistId: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<string> {
  const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("playlistId", uploadsPlaylistId);
  url.searchParams.set("maxResults", "3");
  url.searchParams.set("key", apiKey);

  const fetchSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(3500)])
    : AbortSignal.timeout(3500);

  const res = await fetch(url.toString(), { signal: fetchSignal });
  if (!res.ok) return "";
  const json = (await res.json()) as { items?: YouTubePlaylistItem[] };
  return (json.items ?? [])
    .map((item) => [item.snippet?.title, item.snippet?.description].filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n");
}

export async function fetchYouTubeLeads(
  params: SearchLeadsParams,
  ctx?: SourceContext
): Promise<{ leads: Lead[]; warning?: string }> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    return {
      leads: [],
      warning: "YouTube: Set YOUTUBE_API_KEY in .env to enable channel discovery.",
    };
  }

  try {
    const niches = splitNiches(params.niche);
    const { allowed } = resolveCountryFilters(params);
    const targetCountries = allowed.length > 0 ? allowed : [""];
    const candidateCap = getYouTubeCandidateCap(params.count);

    const specs = buildYouTubeSearchSpecs({
      niches,
      countries: targetCountries,
      keywords: params.keywords,
      city: params.city,
      runIndex: params.runIndex,
      requestedCount: params.count,
    });

    const channelIds: string[] = [];
    const seenIds = new Set<string>();
    let firstErrorStatus: number | null = null;
    let quotaExceeded = false;

    // Run search specs with bounded concurrency; paginate only when needed.
    await mapLimit(specs, 3, async (spec) => {
      if (ctx?.signal.aborted || channelIds.length >= candidateCap || quotaExceeded) {
        return;
      }

      let pageToken: string | undefined;
      for (let page = 0; page < 2 && channelIds.length < candidateCap; page++) {
        if (ctx?.signal.aborted || quotaExceeded) break;

        const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
        searchUrl.searchParams.set("part", "snippet");
        searchUrl.searchParams.set("type", spec.searchType);
        searchUrl.searchParams.set("q", spec.query);
        if (spec.order !== "relevance") {
          searchUrl.searchParams.set("order", spec.order);
        }
        if (params.sinceIso) {
          searchUrl.searchParams.set("publishedAfter", params.sinceIso);
        }
        const regionCode = spec.country ? getIso2(spec.country) : undefined;
        if (regionCode) {
          searchUrl.searchParams.set("regionCode", regionCode);
        }
        searchUrl.searchParams.set("maxResults", "50");
        if (pageToken) {
          searchUrl.searchParams.set("pageToken", pageToken);
        }
        searchUrl.searchParams.set("key", apiKey);

        const fetchSignal = ctx?.signal
          ? AbortSignal.any([ctx.signal, AbortSignal.timeout(8000)])
          : AbortSignal.timeout(8000);

        const searchRes = await fetch(searchUrl.toString(), { signal: fetchSignal });
        if (!searchRes.ok) {
          if (firstErrorStatus === null) {
            firstErrorStatus = searchRes.status;
          }
          if (searchRes.status === 403) {
            const errText = await searchRes.text().catch(() => "");
            if (errText.toLowerCase().includes("quota")) {
              quotaExceeded = true;
            }
          }
          break;
        }

        const searchJson = (await searchRes.json()) as {
          items?: YouTubeSearchItem[];
          nextPageToken?: string;
        };

        for (const item of searchJson.items ?? []) {
          const cid = item.id?.channelId || item.snippet?.channelId;
          if (cid && !seenIds.has(cid) && channelIds.length < candidateCap) {
            seenIds.add(cid);
            channelIds.push(cid);
          }
        }

        pageToken = searchJson.nextPageToken;
        if (!pageToken || channelIds.length >= candidateCap) break;
      }
    });

    const cappedIds = channelIds.slice(0, candidateCap);
    if (cappedIds.length === 0) {
      return {
        leads: [],
        ...(firstErrorStatus !== null
          ? {
              warning: quotaExceeded
                ? "YouTube API daily quota exceeded."
                : `YouTube search failed (HTTP ${firstErrorStatus})`,
            }
          : {}),
      };
    }

    // YouTube channels.list accepts up to 50 IDs per call (1 quota unit each).
    const idBatches = chunkArray(cappedIds, 50);
    const channelItems: YouTubeChannelItem[] = [];
    let channelsErrorStatus: number | null = null;

    await mapLimit(idBatches, 4, async (batch) => {
      if (ctx?.signal.aborted) return;
      const channelsUrl = new URL("https://www.googleapis.com/youtube/v3/channels");
      channelsUrl.searchParams.set("part", "snippet,statistics,contentDetails");
      channelsUrl.searchParams.set("id", batch.join(","));
      channelsUrl.searchParams.set("key", apiKey);

      const channelsSignal = ctx?.signal
        ? AbortSignal.any([ctx.signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000);

      const channelsRes = await fetch(channelsUrl.toString(), { signal: channelsSignal });
      if (!channelsRes.ok) {
        if (channelsErrorStatus === null) {
          channelsErrorStatus = channelsRes.status;
        }
        return;
      }

      const channelsJson = (await channelsRes.json()) as {
        items?: YouTubeChannelItem[];
      };
      for (const item of channelsJson.items ?? []) {
        channelItems.push(item);
      }
    });

    if (channelItems.length === 0) {
      return {
        leads: [],
        ...(channelsErrorStatus !== null
          ? { warning: `YouTube channels lookup failed (HTTP ${channelsErrorStatus})` }
          : {}),
      };
    }

    // Enrich channels lacking a channel-bio email from their latest 3 video descriptions (1 quota unit/channel).
    const enrichedTextByChannelId = new Map<string, string>();
    const channelsNeedingVideoContacts = channelItems
      .filter((ch) => {
        const contacts = extractContactsFromText(ch.snippet?.description || "");
        return !contacts.email && Boolean(ch.contentDetails?.relatedPlaylists?.uploads);
      })
      .sort(
        (a, b) =>
          Number(b.statistics?.subscriberCount || 0) -
          Number(a.statistics?.subscriberCount || 0)
      )
      .slice(0, MAX_PLAYLIST_ENRICHMENTS);

    await mapLimit(channelsNeedingVideoContacts, 10, async (ch) => {
      if (ctx?.signal.aborted) return;
      const uploadsId = ch.contentDetails?.relatedPlaylists?.uploads;
      if (!uploadsId) return;
      try {
        const videoText = await fetchRecentUploadDescriptions(
          uploadsId,
          apiKey,
          ctx?.signal
        );
        if (videoText) {
          enrichedTextByChannelId.set(ch.id, videoText);
        }
      } catch {
        // best-effort enrichment
      }
    });

    const leads: Lead[] = [];
    for (const ch of channelItems) {
      const title = ch.snippet?.title || "YouTube Creator";
      const desc = ch.snippet?.description || "";
      const videoDesc = enrichedTextByChannelId.get(ch.id) || "";
      const combinedText = [desc, videoDesc].filter(Boolean).join("\n\n");
      const subs = Number(ch.statistics?.subscriberCount || 0) || undefined;
      const contacts = extractContactsFromText(combinedText);
      const sourceUrl = ch.snippet?.customUrl
        ? `https://www.youtube.com/${ch.snippet.customUrl}`
        : `https://www.youtube.com/channel/${ch.id}`;

      const apiCountry = normalizeCountry(ch.snippet?.country);
      const inferred = apiCountry ? undefined : inferLocationFromText(combinedText);
      const resolvedCountry = apiCountry || inferred?.country || "Unknown";
      const countryVerified = Boolean(apiCountry || inferred?.verified);
      const leadType = inferYouTubeLeadType(title, combinedText, params.clientTypes);

      const partial: Partial<Lead> = {
        name: title,
        type: leadType,
        city: inferred?.city || "",
        country: resolvedCountry,
        countryVerified,
        followers: subs,
        email: contacts.email,
        whatsapp: contacts.whatsapp,
        instagram: contacts.instagram,
        website: contacts.website || sourceUrl,
        sourcePlatform: "youtube",
        sourceUrl,
        sourceSnippet: (desc || videoDesc).slice(0, 220) || title,
        niche: params.niche,
      };

      const lead: Lead = {
        id: `yt-${ch.id}`,
        name: title,
        type: leadType,
        city: partial.city!,
        country: resolvedCountry,
        countryVerified,
        score: computeLeadScore(partial),
        whyThisLead: buildWhyThisLead({
          name: title,
          type: leadType,
          platform: "youtube",
          followers: subs,
          niche: params.niche,
        }),
        email: contacts.email,
        whatsapp: contacts.whatsapp,
        instagram: contacts.instagram,
        website: partial.website,
        followers: subs,
        aiMessage: buildPersonalizedPitch({
          name: title,
          type: leadType,
          niche: params.niche,
          platform: "youtube",
          signalText: (desc || videoDesc).slice(0, 120) || title,
          clientName: params.clientName,
          offer: params.offer,
        }),
        status: "new",
        notes: (desc || videoDesc).slice(0, 280) || undefined,
        createdAt: new Date().toISOString(),
        sourcePlatform: "youtube",
        sourceUrl,
        sourceSnippet: (desc || videoDesc).slice(0, 220) || title,
        niche: params.niche,
      };
      lead.dedupeKey = buildDedupeKey(lead);
      leads.push(lead);
      ctx?.partial.push(lead);
    }

    return {
      leads,
      ...(quotaExceeded
        ? { warning: "YouTube API quota limit reached; returned partial channels." }
        : {}),
    };
  } catch (err) {
    if (ctx?.signal.aborted) {
      return { leads: ctx.partial };
    }
    return {
      leads: [],
      warning: `YouTube: ${err instanceof Error ? err.message : "unknown error"}`,
    };
  }
}
