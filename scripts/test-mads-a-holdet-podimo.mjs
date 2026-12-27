import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { FEED_CONFIGS } from "../supabase/functions/import-podcast-episodes/feed-config.ts";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";
import { runEpisodeImport, selectNormalFeedKeys, selectNormalFeedShard, selectAppleFeedKeys } from "../supabase/functions/import-podcast-episodes/core.ts";
import { runPodimoDryRun } from "../supabase/functions/import-podcast-episodes/dry-run.ts";

const key = "podimo_mads_og_a_holdet";
const staticConfig = FEED_CONFIGS[key];
const bridge = staticConfig.podimo_legacy_bridge;
const sheetRow = { "Podcast-ID": staticConfig.podcast_key, catalogue_id: staticConfig.podimo_catalogue_id,
  Titel: bridge.show.title, Udgiver: "Podimo", Feed: staticConfig.podimo_show_url, Link: staticConfig.podimo_show_url };
const configs = mergeSheetFeedConfigs({ rows: [sheetRow] }).configs;
const config = configs[key];
assert.equal(config.enabled, true);
assert.equal(FEED_CONFIGS.apple_1575533784, undefined);
assert.ok(!selectAppleFeedKeys(configs).includes("apple_1575533784"));
assert.deepEqual(selectNormalFeedKeys(configs).filter(k => configs[k].podcast_key === config.podcast_key), [key]);
assert.equal(Array.from({ length: 12 }, (_, i) => selectNormalFeedShard(configs, i, 12).includes(key)).filter(Boolean).length, 1);
for (const row of [{ ...sheetRow, Feed: "apple:1575533784" }, { ...sheetRow, catalogue_id: "different" },
  { ...sheetRow, Link: "https://example.test/other" }, { ...sheetRow, Feed: config.podimo_show_url.replace(config.podcast_id, randomUUID()) }]) {
  assert.equal(mergeSheetFeedConfigs({ rows: [row] }).configs[key].enabled, false);
}
assert.equal(mergeSheetFeedConfigs({ rows: [sheetRow, sheetRow] }).configs[key].enabled, false);
assert.equal(staticConfig.enabled, false, "catalogue read failure must not activate the source");

const legacy = bridge.links.map((link, index) => ({ id: link.id, podcast_key: config.podcast_key,
  source: bridge.historical_source, external_guid: link.legacy_guid, external_episode_id: link.legacy_guid,
  title: `Historical ${index}`, published_at: "2026-12-11T03:02:08Z", duration_seconds: 1200,
  description: "Historical description", episode_url: `https://podcasts.apple.com/dk/podcast/id1575533784?i=${link.legacy_guid}`,
  audio_url: null, image_url: null, is_active: true, metadata: { rateable: true } }));
const historicalItems = bridge.links.map((link, index) => ({ id: link.podimo_guid, title: legacy[index].title,
  publishedOn: "2026-12-11T03:02:08.842Z", duration: 1200 }));
const newItems = [15, 18, 22, 25].map((day, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`,
  title: i % 2 ? `${307 + i} - Panel` : `Følger op med gæst ${i}`, duration: 1200,
  publishedOn: `2026-12-${day}T03:02:00Z`, playAvailable: false }));
const initialItems = [...newItems, ...historicalItems];
let rows, manualIds, foreignOwners, upstream, show, writes;
const ratings = [{ id: "rating", episode_id: legacy[0].id, rating: 9 }];
const ratingsBefore = structuredClone(ratings);
const reset = () => { rows = structuredClone(legacy); manualIds = []; foreignOwners = [];
  upstream = structuredClone(initialItems); show = { id: config.podcast_id, title: bridge.show.title, authorName: bridge.show.author }; writes = 0; };
reset();
const repository = {
  async loadAutoFeedIdentityInventory(id) { assert.equal(id, config.podcast_key);
    return { episodes: structuredClone(rows), rated_episode_ids: [legacy[0].id], manual_episode_ids: manualIds }; },
  async loadAutoFeedGuidOwners(guids) { return [...rows, ...foreignOwners].filter(row => guids.includes(row.external_guid)); },
  async loadExistingEpisodes(source, guids) { return structuredClone(rows.filter(row => row.source === source && guids.includes(row.external_guid))); },
  async createImportRun() { return { id: randomUUID() }; },
  async updateImportRun() {},
  async updateEpisodeMetadata() { assert.fail("historical rows must never be updated"); },
  async upsertEpisodes(incoming) { writes += incoming.length; for (const row of incoming) {
    assert.equal(row.source, config.source);
    const current = rows.find(r => r.source === row.source && r.external_guid === row.external_guid);
    if (current) Object.assign(current, row); else rows.push({ ...row, id: randomUUID() });
  } }
};
const invoke = () => runEpisodeImport({ feedKey: key, feedConfigs: configs, repository });
const dryRun = () => runPodimoDryRun({ config, repository });
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = async (url, init) => { requests++; assert.equal(url, config.feed_url);
  const body = JSON.parse(init.body); assert.equal(body.variables.podcastId, config.podcast_id);
  assert.equal(body.variables.offset, 0); assert.match(body.query, /openPodcastById/);
  return Response.json({ data: { show, episodes: upstream } }); };
try {
  const dry = await dryRun();
  assert.equal(dry.status, "success");
  assert.deepEqual(dry.legacy_bridge_plan.insert_guids, newItems.map(x => x.id));
  assert.equal(dry.legacy_bridge_plan.preserved_episode_ids.length, 32);
  assert.equal(writes, 0);
  const first = await invoke();
  assert.equal(first.status, "success"); assert.equal(first.inserted_count, 4); assert.equal(first.updated_count, 0);
  assert.deepEqual(rows.slice(0, 32), legacy); assert.deepEqual(ratings, ratingsBefore);
  const after = structuredClone(rows);
  const repeat = await invoke();
  assert.equal(repeat.inserted_count + repeat.updated_count, 0); assert.deepEqual(rows, after);
  upstream.unshift({ ...newItems[0], id: randomUUID(), title: "309 - Future panel", publishedOn: "2027-01-01T03:00:00Z" });
  assert.equal((await invoke()).inserted_count, 1);
  // The rolling window eventually loses historical items; the pinned database
  // identities still protect them and do not require re-fetching the archive.
  upstream = upstream.filter(x => !bridge.links.some(l => l.podimo_guid === x.id));
  assert.equal((await invoke()).inserted_count, 0);
  reset(); upstream.push({ id: randomUUID(), title: "Unreviewed old archive", duration: 1200, publishedOn: "2026-08-01T03:00:00Z" });
  assert.equal((await invoke()).inserted_count, 4);
  for (const mutate of [
    () => { rows.pop(); },
    () => { rows[0].external_guid = "changed"; },
    () => { rows[0].id = randomUUID(); },
    () => { rows[0].source = "foreign"; },
    () => { manualIds.push("unreviewed-manual"); },
    () => { foreignOwners.push({ ...rows[0], external_guid: newItems[0].id }); },
    () => { rows.push({ ...rows[0], id: randomUUID(), external_guid: historicalItems[0].id, source: config.source }); },
    () => { upstream.push({ ...newItems[0] }); },
    () => { upstream[0].id = "not-a-uuid"; },
    () => { upstream[0].publishedOn = "invalid"; },
    () => { upstream[0].duration = null; },
    () => { upstream[0].title = legacy[0].title; },
    () => { upstream[0].publishedOn = newItems[1].publishedOn; },
    () => { show.id = randomUUID(); },
    () => { show.title = "Other show"; },
    () => { show.authorName = "Other author"; }
  ]) {
    reset(); mutate(); const before = structuredClone(rows);
    await assert.rejects(dryRun()); assert.equal((await invoke()).status, "failed");
    assert.equal(writes, 0); assert.deepEqual(rows, before); assert.deepEqual(ratings, ratingsBefore);
  }
  reset(); const noInventory = { ...repository, loadAutoFeedIdentityInventory: undefined };
  await assert.rejects(runPodimoDryRun({ config, repository: noInventory }), /inventory unavailable/);
  assert.equal(writes, 0);
  // Bounded first-page fetch even when the upstream has a larger archive.
  reset(); upstream = Array.from({ length: 100 }, (_, i) => ({ id: randomUUID(), title: `Old ${i}`, duration: 1200,
    publishedOn: "2026-01-01T00:00:00Z" })); requests = 0;
  await dryRun(); assert.equal(requests, 1);
} finally { globalThis.fetch = originalFetch; }
console.log("Mads og A-holdet Podimo identity, ratings, idempotency, scheduling and conflict guards passed");
