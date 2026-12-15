import { readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

// Execute the site's own identity, display group and editorial rules without a DOM.
const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8").replace(/^\uFEFF/, "");
const data = file => JSON.parse(read("data/" + file + ".json"));
const app = { console, URL, URLSearchParams, location: { hostname: "", hash: "", search: "" } };
app.window = app;
runInNewContext(read("canonical-genres.js"), app);
runInNewContext(read("app.js"), app, { filename: "app.js" });
const { state, limit } = runInNewContext("({state, limit: HOME_HERO_POOL_LIMIT})", app);
const manifest = data("podcast-cover-manifest");
const lookup = app.normalizeCoverManifestEntries(manifest);
app.applyPodcastDataRefresh(app.extractRowsFromJsonPayload(data("podcasts")),
  app.extractRowsFromJsonPayload(data("featured-reviews")), lookup, data("podcast-display-groups").groups);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k => obj[k] != null).map(k => [k, obj[k]]));
const compact = { podcasts: manifest.podcasts.map(entry => ({
  ...pick(entry, [
    "podcastId", "Podcast-ID", "host", "publisher", "title", "podcastKey", "matchKey", "titleKey",
    "originalImageUrl", "sourceKind", "manualOverride", "manualSeriesOverride", "needsPlaceholder",
    "needs_placeholder", "qualityCategory", "quality_category", "category"
  ]),
  variants: app.getManifestVariantEntries(entry)
})) };
const reduced = app.normalizeCoverManifestEntries(compact);
for (const type of Object.keys(lookup)) {
  assert.deepEqual(Object.keys(reduced[type]), Object.keys(lookup[type]));
  for (const [key, entry] of Object.entries(lookup[type])) {
    assert.deepEqual(app.getManifestVariantEntries(reduced[type][key]), app.getManifestVariantEntries(entry));
  }
}

// Only public display records enter the preview. Detail, search and rating
// actions continue to resolve their keys against the complete catalogue.
const card = p => p && pick(p, [
  "podcastId", "legacyKey", "title", "genre", "publisher", "mainSeries", "ratingLabel",
  "accessType", "image", "imageFallbacks", "manualCoverOverride", "preferExternalCoverSource",
  "localCoverVariants"
]);
const preview = {
  version: 1,
  top: app.getPodcastlistenTopPodcasts(limit).map(card),
  anchors: state.podcasts.filter(p => ["genstart", "mørkeland"].includes(p.title.toLowerCase()) && p.image).map(card),
  reviews: app.getHomeFeaturedReviewQueue().map(review => ({
    ...review, previewPodcast: card(app.getPodcastForFeaturedReview(review))
  }))
};
assert.ok(preview.top.length);
const snapshot = () => Array.from({ length: 24 }, (_, i) =>
  app.getHomeHeroPodcasts("2026-01-01T" + String(i).padStart(2, "0")).map(p =>
    [app.getPodcastKey(p), app.getPodcastImageSources(p)[0], p.ratingLabel]));
const full = snapshot();
state.podcasts = [];
state.homePreview = JSON.parse(JSON.stringify(preview));
assert.deepEqual(snapshot(), full, "Preview and catalogue must agree across 24 rotations");

export const homeFiles = new Map();
const output = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2];
for (const [file, payload] of [["homepage", preview], ["podcast-covers", compact]]) {
  const json = JSON.stringify(payload);
  console.log(file, Buffer.byteLength(json), "bytes");
  homeFiles.set("data/" + file + ".json", json);
  if (output) writeFileSync(join(output, file + ".json"), json);
}
