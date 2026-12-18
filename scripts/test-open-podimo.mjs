import assert from "node:assert/strict";
import { verifyOpenPodimo } from "./verify-open-podimo.mjs";
import { verifyCatalogueFeeds } from "./verify-rss-feed-catalogue.mjs";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";
import { runEpisodeImport, selectNormalFeedShard, fetchPodimoEpisodes } from "../supabase/functions/import-podcast-episodes/core.ts";
import { runPodimoDryRun } from "../supabase/functions/import-podcast-episodes/dry-run.ts";

const id = "7fb65d2b-2af5-4ea6-be08-93de468698d8";
const row = { "Podcast-ID": "han og hun", catalogue_id: "catalogue-v1-45b5c8f4", Titel: "Han & Hun",
  Feed: "https://open.podimo.com/podcast/" + id, Udgiver: "Podimo Studios", Link: "https://podcasts.apple.com/dk/podcast/han-hun/id1889485186" };
const show = { id, title: row.Titel, authorName: row.Udgiver };
const key = "podimo_auto_" + id.replaceAll("-", "");
const configFor = (...rows) => mergeSheetFeedConfigs({ rows }).configs[key];
assert.equal(configFor(row), undefined);
for (const previous of [[], [row], [{ ...row, Feed: "" }]]) {
  const candidate = [{ ...row }];
  await verifyCatalogueFeeds(candidate, previous, { fetchText: async () => { throw Error("http_status_403"); } });
  assert.equal(await verifyOpenPodimo(candidate, previous, async () => show), 1);
  assert.equal(configFor(...candidate).podcast_id, id);
  const next = [{ ...row }];
  await verifyCatalogueFeeds(next, candidate);
  assert.deepEqual(next, candidate);
}
for (const mismatch of [{ id: "wrong" }, { title: "Dårligdommerne" }, { authorName: "Else" }]) {
  const candidate = [{ ...row }];
  await verifyOpenPodimo(candidate, [], async () => ({ ...show, ...mismatch }));
  assert.equal(configFor(...candidate), undefined);
}
assert.equal(await verifyOpenPodimo([{ ...row }], [{ ...row, Feed: "https://example.org/old" }], async () => show), 0);
await verifyOpenPodimo([row], [], async () => show);
for (const drift of [{ Feed: row.Feed + "?foo" }, { Titel: "different" }, { Udgiver: "Someone" },
  { catalogue_id: "wrong" }, { "Podcast-ID": "wrong" }, { manualEpisodes: ["First"] }]) {
  assert.equal(configFor({ ...row, ...drift }), undefined);
}
assert.equal(configFor(row, { ...row, Feed: row.Feed + "/", "Podcast-ID": "duplicate", catalogue_id: "other" }), undefined);
assert.equal(configFor(row, { ...row, Feed: "" }), undefined);
const config = configFor(row);
const feedConfigs = { [key]: config };
assert.equal(Array.from({ length: 6 }, (_, i) => selectNormalFeedShard(feedConfigs, i, 6)).flat().filter(k => k === key).length, 1);
const episodes = [{ id: "aaaa1111-1111-4111-8111-111111111111", title: "Samtale", duration: 600, publishedOn: "2026-12-01T10:00:00Z" }];
const fetchPodimo = async () => ({ data: { episodes } });
const saved = [];
const repository = {
  async createImportRun() { return { id: "run" }; }, async updateImportRun() {},
  async loadAutoFeedGuidOwners() { return saved; },
  async loadAutoFeedIdentityInventory() { return { episodes: saved, rated_episode_ids: saved.map(e => e.id), manual_episode_ids: [] }; },
  async loadExistingEpisodes() { return saved; },
  async upsertEpisodes(items) { for (const item of items) saved.push({ ...item, id: "stable" }); }
};
const original = globalThis.fetch;
try {
  globalThis.fetch = async () => Response.json({ data: { episodes, show: { ...show, title: "Wrong" } } });
  await assert.rejects(fetchPodimoEpisodes(config), /identity changed/);
} finally { globalThis.fetch = original; }
const run = () => runEpisodeImport({ feedKey: key, feedConfigs, repository, fetchPodimo });
assert.equal((await runPodimoDryRun({ config, fetchPodimo, repository })).status, "success");
assert.equal(saved.length, 0);
assert.equal((await run()).inserted_count, 1);
assert.equal((await run()).inserted_count, 0);
assert.deepEqual(saved.map(e => e.id), ["stable"]);
saved[0].source = "different";
await assert.rejects(runPodimoDryRun({ config, fetchPodimo, repository }), /collision/);
assert.equal((await run()).status, "failed");
assert.equal(saved.length, 1);
console.log("Open Podimo verified discovery, schedule, identity locks and repeat import passed");
