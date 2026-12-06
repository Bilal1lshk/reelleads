import assert from "node:assert/strict";
import test from "node:test";
import {
  extractLinkedInProfileFields,
  generateLinkedInQueries,
  hasSaaSProductEvidence,
  normalizeLinkedInProfileUrl,
  rememberUniqueLinkedInProfile,
} from "./linkedin-search-utils.ts";
import { searchTavily } from "./linkedin-tavily-request.ts";

test("generates distinct job, industry, and city query combinations within budget", () => {
  const queries = generateLinkedInQueries({
    industries: ["SaaS", "Animation software"],
    jobTitles: ["Founder", "CEO"],
    countries: ["United States"],
    cities: ["Austin", "New York"],
    keywords: ["product demo", "animation"],
    maxQueries: 5,
  });

  assert.equal(queries.length, 5);
  assert.equal(new Set(queries.map((item) => item.query.toLowerCase())).size, 5);
  assert.match(queries[0].query, /site:linkedin\.com\/in/);
  assert.match(queries[0].query, /Founder/);
  assert.match(queries[0].query, /SaaS/);
  assert.match(queries[0].query, /Austin/);
  assert.match(queries[0].query, /United States/);
  assert.match(queries[0].query, /product demo/);
});

test("normalizes LinkedIn profile urls and rejects non-profile urls", () => {
  assert.equal(
    normalizeLinkedInProfileUrl(
      "https://linkedin.com/in/Jane-Doe/?trk=public_profile"
    ),
    "https://www.linkedin.com/in/jane-doe"
  );
  assert.equal(
    normalizeLinkedInProfileUrl("https://www.linkedin.com/company/acme"),
    undefined
  );
  assert.equal(normalizeLinkedInProfileUrl("https://example.com/in/jane"), undefined);
});

test("deduplicates LinkedIn profiles by their canonical URL", () => {
  const seen = new Set();
  assert.equal(
    rememberUniqueLinkedInProfile(
      "linkedin.com/in/Jane-Doe?trk=public",
      seen
    ),
    "https://www.linkedin.com/in/jane-doe"
  );
  assert.equal(
    rememberUniqueLinkedInProfile(
      "https://www.linkedin.com/in/jane-doe/",
      seen
    ),
    undefined
  );
  assert.equal(seen.size, 1);
});

test("requires product evidence for SaaS-focused searches", () => {
  assert.equal(hasSaaSProductEvidence(["Cloud software for product teams"]), true);
  assert.equal(hasSaaSProductEvidence(["Food coaching and nutrition plans"]), false);
  assert.equal(hasSaaSProductEvidence(["Fashion design and retail"]), false);
});

test("extracts only fields supported by a public LinkedIn result", () => {
  const result = extractLinkedInProfileFields({
    title: "Jane Doe - Founder at Acme - LinkedIn",
    content: "Jane builds animation software for product teams.",
    url: "https://linkedin.com/in/jane-doe",
    query: 'site:linkedin.com/in "Founder" "SaaS"',
  });

  assert.ok(result);
  assert.equal(result.fullName, "Jane Doe");
  assert.equal(result.headline, "Founder at Acme");
  assert.equal(result.currentCompany, "Acme");
  assert.equal(result.discoveryQuery, 'site:linkedin.com/in "Founder" "SaaS"');
  assert.equal(
    extractLinkedInProfileFields({
      title: "LinkedIn Member",
      url: "https://linkedin.com/in/member",
      query: "test",
    }),
    undefined
  );
});

test("searches Tavily with LinkedIn restrictions and retries rate limits", async () => {
  const calls = [];
  const responses = [
    new Response(JSON.stringify({ detail: "Rate limited" }), {
      status: 429,
      headers: { "retry-after": "0" },
    }),
    new Response(
      JSON.stringify({
        results: [{ url: "https://linkedin.com/in/jane-doe" }],
      }),
      { status: 200 }
    ),
  ];
  const result = await searchTavily(
    'site:linkedin.com/in "Founder"',
    "advanced",
    new AbortController().signal,
    "test-key",
    {
      fetcher: async (url, init) => {
        calls.push({ url, init });
        return responses.shift();
      },
      sleep: async () => {},
    }
  );

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://api.tavily.com/search");
  assert.deepEqual(result.results, [
    { url: "https://linkedin.com/in/jane-doe" },
  ]);
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.search_depth, "advanced");
  assert.deepEqual(body.include_domains, ["linkedin.com"]);
  assert.equal(body.include_raw_content, true);
});
