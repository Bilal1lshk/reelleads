type TavilySearchResult = {
  title?: string;
  url?: string;
  content?: string;
  raw_content?: string | null;
};

type TavilyResponse = {
  results?: TavilySearchResult[];
  detail?: string;
};

const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function searchTavily(
  query: string,
  searchDepth: "basic" | "advanced",
  signal: AbortSignal,
  apiKey: string,
  options: {
    fetcher?: typeof fetch;
    onRequest?: () => void;
    sleep?: (milliseconds: number) => Promise<void>;
  } = {}
): Promise<{ results: TavilySearchResult[] }> {
  const fetcher = options.fetcher || fetch;
  const sleep = options.sleep || delay;
  let lastError = "Tavily search failed";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (signal.aborted) throw new Error("Search cancelled");
    try {
      options.onRequest?.();
      const response = await fetcher("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          query,
          topic: "general",
          search_depth: searchDepth,
          max_results: 20,
          include_domains: ["linkedin.com"],
          include_raw_content: true,
          include_answer: false,
        }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      });

      const data = (await response.json().catch(() => ({}))) as TavilyResponse;
      if (response.ok) return { results: data.results || [] };

      lastError = data.detail || `Tavily returned HTTP ${response.status}`;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === 2) break;

      const retryAfterSeconds = Number(response.headers.get("retry-after"));
      const retryDelay = Number.isFinite(retryAfterSeconds)
        ? Math.min(5_000, Math.max(250, retryAfterSeconds * 1_000))
        : 300 * 2 ** attempt;
      await sleep(retryDelay);
    } catch (error) {
      if (signal.aborted) throw new Error("Search cancelled");
      lastError = error instanceof Error ? error.message : "Tavily request failed";
      if (attempt === 2) break;
      await sleep(300 * 2 ** attempt);
    }
  }

  throw new Error(lastError);
}
