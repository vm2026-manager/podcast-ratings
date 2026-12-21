import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { runEpisodeImport, selectNormalFeedKeys } from "../supabase/functions/import-podcast-episodes/core.ts";
import { runPodimoDryRun } from "../supabase/functions/import-podcast-episodes/dry-run.ts";
import { FEED_CONFIGS } from "../supabase/functions/import-podcast-episodes/feed-config.ts";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";

const feedKey = "podimo_gennembrud";
const config = FEED_CONFIGS[feedKey];
const replacement = config.podimo_replacement;
const podcastKey = config.podcast_key;
const show = { id: config.podcast_id, title: replacement.show.title, authorName: replacement.show.author };
const date = replacement.latest_historical_publication;
const newGuid = "0663e598-ed35-5f76-855b-5fc0ae16fda7";
const items = replacement.links.map((link, index) => ({
  id: link.podimo_guid, title: `EP${index + 1}: Test episode`,
  publishedOn: date, duration: 1200, playAvailable: true
}));
items.push({ id: newGuid, title: "EP13: New episode", publishedOn: "2026-12-21T03:00:00Z", duration: 1300, playAvailable: true });

const legacy = replacement.links.map((link, index) => ({
  id: link.id, podcast_key: podcastKey,
  source: index < 3 ? "manual_catalogue_v1" : replacement.historical_source,
  external_guid: link.legacy_guid,
  external_episode_id: index < 3 ? `manual-catalogue-v1:${link.id}` : null,
  title: items[index].title, published_at: date, duration_seconds: 1200,
  episode_url: "https://gennembrud.simplecast.com/episodes/example",
  audio_url: "https://cdn.simplecast.com/audio/example", image_url: null, description: null, is_active: true,
  metadata: index < 3 ? { manual_catalogue: true, rateable: true } : { rateable: true }
}));
const snapshot = () => structuredClone(legacy);
let rows = snapshot();
let foreignOwner = null;
const ratings = [{ episode_id: legacy[0].id, rating: 8 }];
const originalRatings = structuredClone(ratings);
const repository = {
  async loadPodcastEpisodes(key) { assert.equal(key, podcastKey); return structuredClone(rows); },
  async loadAutoFeedGuidOwners(guids) {
    return [...rows, ...(foreignOwner ? [foreignOwner] : [])].filter(row => guids.includes(row.external_guid));
  },
  async createImportRun() { return { id: "run" }; },
  async updateImportRun() {},
  async updateEpisodeMetadata(current, next) {
    const index = rows.findIndex(row => row.id === current.id);
    assert.deepEqual(rows[index], current);
    for (const key of ["id", "source", "external_guid", "external_episode_id", "podcast_key", "is_active"]) {
      assert.equal(next[key], current[key]);
    }
    rows[index] = next;
  },
  async upsertEpisodes(newRows) {
    for (const row of newRows) {
      assert.ok(!rows.some(other => other.external_guid === row.external_guid));
      rows.push({ ...row, id: "new-episode" });
    }
  }
};

const runtime = mergeSheetFeedConfigs({ rows: [{
  "Podcast-ID": podcastKey, catalogue_id: "catalogue-v1-4a1cbb1c",
  Feed: "https://feeds.simplecast.com/example",
  manualEpisodes: items.slice(0, 3).map(row => row.title)
}] });
assert.deepEqual(selectNormalFeedKeys(runtime.configs).filter(key => runtime.configs[key].podcast_key === podcastKey), [feedKey]);

const invoke = () => runEpisodeImport({ feedKey, repository, feedConfigs: runtime.configs });
const dryRun = () => runPodimoDryRun({ config, repository });
let upstream = items;
let upstreamShow = show;
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  assert.equal(url, config.feed_url);
  assert.match(JSON.parse(init.body).query, /openPodcastById/);
  assert.equal(JSON.parse(init.body).variables.podcastId, config.podcast_id);
  return Response.json({ data: { show: upstreamShow, episodes: upstream } });
};

try {
  const dry = await dryRun();
  assert.equal(dry.status, "success");
  assert.deepEqual(dry.replacement_plan.update_episode_ids, legacy.map(row => row.id));
  assert.deepEqual(dry.replacement_plan.insert_guids, [newGuid]);
  assert.deepEqual(rows, legacy);

  const first = await invoke();
  assert.equal(first.status, "success");
  assert.equal(first.updated_count, 12);
  assert.equal(first.inserted_count, 1);
  assert.deepEqual(ratings, originalRatings);
  assert.equal(rows.find(row => row.id === ratings[0].episode_id).metadata.podimo_episode_id, items[0].id);
  assert.equal(rows[0].metadata.manual_catalogue, true);
  assert.equal(rows[0].metadata.original_episode_url, legacy[0].episode_url);
  assert.match(rows[0].episode_url, /podimo\.com/);
  assert.equal(rows[0].audio_url, null);
  const updated = structuredClone(rows);
  const repeat = await invoke();
  assert.equal(repeat.status, "success");
  assert.equal(repeat.updated_count + repeat.inserted_count, 0);
  assert.deepEqual(rows, updated);

  const future = { ...items.at(-1), id: "abacd49d-2fb5-42ec-849b-a03b06415ec5", title: "EP14: Future",
    publishedOn: "2026-12-28T03:00:00Z" };
  upstream = [...items, future];
  assert.equal((await invoke()).inserted_count, 1);

  rows = snapshot();
  upstream = items.slice(1);
  await assert.rejects(dryRun(), /missing reviewed Podimo episode/);
  assert.equal((await invoke()).status, "failed");
  assert.deepEqual(rows, legacy);

  upstream = [...items, { ...future, title: items[0].title }];
  await assert.rejects(dryRun(), /duplicate episode identity/);
  assert.deepEqual(rows, legacy);

  upstream = items;
  foreignOwner = { ...legacy[0], podcast_key: "another show", external_guid: newGuid };
  await assert.rejects(dryRun(), /GUID already owned/);
  foreignOwner = null;

  upstreamShow = { ...show, id: newGuid };
  await assert.rejects(dryRun(), /show identity changed/);
  assert.deepEqual(rows, legacy);
} finally {
  globalThis.fetch = fetchOriginal;
}

console.log("Gennembrud Podimo source, rating identity and scheduled import verified");

const app = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
const start = app.indexOf('  "gennembrud": {', app.indexOf("const EPISODE_PODCAST_CONFIG"));
assert.ok(start > 0);
const uiConfig = vm.runInNewContext(`({${app.slice(start, app.indexOf("\n  },", start) + 4)}})`).gennembrud;
assert.equal(uiConfig.databasePodcastKey, podcastKey);
assert.equal(uiConfig.persistence, "supabase");
assert.equal(uiConfig.includeManualEpisodes, false);
