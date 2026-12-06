import assert from "node:assert/strict";
import test from "node:test";
import {
  buildYouTubeSearchSpecs,
  chunkArray,
  getYouTubeCandidateCap,
  inferYouTubeLeadType,
} from "./youtube-utils.ts";

test("scales YouTube candidate cap up to 200 based on requested count", () => {
  assert.equal(getYouTubeCandidateCap(10), 100);
  assert.equal(getYouTubeCandidateCap(50), 100);
  assert.equal(getYouTubeCandidateCap(100), 200);
});

test("builds both channel and contact-focused video search specs", () => {
  const specs = buildYouTubeSearchSpecs({
    niches: ["SaaS", "fitness"],
    countries: ["United States"],
    keywords: "product demo",
    requestedCount: 100,
    runIndex: 0,
  });

  assert.ok(specs.length >= 4 && specs.length <= 8);
  assert.ok(specs.some((s) => s.searchType === "channel"));
  assert.ok(specs.some((s) => s.searchType === "video"));
  assert.ok(specs.some((s) => s.query.includes("business inquiries")));
});

test("infers YouTube lead type from channel context and honors requested clientTypes", () => {
  assert.equal(
    inferYouTubeLeadType("Acme Growth Agency", "B2B marketing studio", ["agency", "youtuber"]),
    "agency"
  );
  assert.equal(
    inferYouTubeLeadType("FitCoach Sam", "Online fitness coaching", ["coach"]),
    "coach"
  );
  assert.equal(
    inferYouTubeLeadType("Daily Tech Vlogs", "Tech reviews and gadgets", ["creator"]),
    "creator"
  );
});

test("chunks channel IDs into batches of 50", () => {
  const ids = Array.from({ length: 120 }, (_, i) => `ch-${i}`);
  const chunks = chunkArray(ids, 50);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 50);
  assert.equal(chunks[1].length, 50);
  assert.equal(chunks[2].length, 20);
});
