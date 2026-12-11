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
  /podcast\.manualCoverOverride\s*=\s*Boolean\(manualOverride\)/u,
  "the manifest's explicit manual-cover identity must survive loading"
);
assert.match(
  app,
  /"tsunamien i 2004":\s*"assets\/podcast-covers\/manual-originals\/series\/flashback_tsunamien_i_2004\.jpg"/u,
  "the dedicated Tsunamien i 2004 original remains mapped by its exact catalogue ID"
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
  /const preferManualPodcastCover\s*=\s*Boolean\(\s*\(podcast\?\.manualCoverOverride\s*\|\|\s*FLASHBACK_UPLOADED_COVER_BY_ID\[getPodcastId\(podcast\)\]\)\s*&&\s*podcastImageSources\.length\s*\)/u,
  "manifest covers and exact-ID uploaded Flashback covers with local assets take priority"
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
