import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const manifestStart = app.indexOf("function applyLocalCoverManifest(");
const featuredStart = app.indexOf("function renderHomeFeatured(");

assert.notEqual(manifestStart, -1, "the local cover manifest loader must exist");
assert.notEqual(featuredStart, -1, "the homepage recommendation renderer must exist");

const manifestLoader = app.slice(manifestStart, featuredStart);
assert.match(
  manifestLoader,
  /podcast\.manualCoverOverride\s*=\s*Boolean\(manualOverride\s*\|\|\s*hasExactManualSeriesCover\)/u,
  "manifest manual covers and exact-ID uploaded series covers must survive loading"
);
assert.match(
  manifestLoader,
  /const hasExactManualSeriesCover\s*=\s*Boolean\(FLASHBACK_UPLOADED_COVER_BY_ID\[podcastId\]\)/u,
  "the custom Flashback artwork must be recognized as a manual override even without a manifest entry"
);

const featuredRendererEnd = app.indexOf("\nfunction ", featuredStart + 1);
const featuredRenderer = app.slice(featuredStart, featuredRendererEnd);
assert.match(
  featuredRenderer,
  /const podcastImageSources\s*=\s*podcast\s*\?\s*getPodcastImageSources\(podcast\)\s*:\s*\[\]/u,
  "the recommendation must resolve the catalogue's local cover variants"
);
assert.match(
  featuredRenderer,
  /const preferManualPodcastCover\s*=\s*Boolean\(podcast\?\.manualCoverOverride\s*&&\s*podcastImageSources\.length\)/u,
  "only podcasts with an explicit manual override and available local assets take priority"
);
assert.match(
  featuredRenderer,
  /const imageSources\s*=\s*preferManualPodcastCover\s*\?\s*podcastImageSources\s*:\s*review\.image\s*\|\|\s*podcastImageSources/u,
  "manual catalogue artwork must win on the homepage while other recommendations retain review-image precedence"
);
assert.match(
  featuredRenderer,
  /preferManualPodcastCover\s*\|\|\s*!review\.image\s*\?\s*getPodcastCoverRevision\(podcast\)/u,
  "manual-cover cache revisions must be applied so restored artwork is not hidden by stale browser cache"
);

console.log("Homepage manual cover priority checks passed.");
