import { seOgHorCandidates, selectNormalFeedKeys, fetchPodimoEpisodes } from "../supabase/functions/import-podcast-episodes/core.ts";
import assert from "node:assert/strict";
import { FEED_CONFIGS } from "../supabase/functions/import-podcast-episodes/feed-config.ts";
import { dryRunConfigError, runRssDryRun } from "../supabase/functions/import-podcast-episodes/dry-run.ts";

const config = FEED_CONFIGS.se_og_hor_lige_her;
const makeFeed = ({ channel = "SE OG HØR LIGE HER (2026)", selfUrl = config.expected_rss_self_url, items = [] } = {}) =>
  `<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${channel}</title><atom:link href="${selfUrl}" rel="self" type="application/rss+xml"/><link>https://www.spreaker.com/podcast/se-og-hor-lige-her-2026--7077680</link>${items.join("")}</channel></rss>`;
const makeItem = ({ guid, title = "SE OG HØR LIGE HER: test", date = "Mon, 02 Nov 2026 14:50:19 +0000", link = "https://www.seoghoer.dk/reality", audio = "https://api.spreaker.com/download/episode/1/test.mp3" }) =>
  `<item><guid>${guid}</guid><title>${title}</title><pubDate>${date}</pubDate><link>${link}</link><enclosure url="${audio}" type="audio/mpeg"/></item>`;

assert.equal(dryRunConfigError("se_og_hor_lige_her", config), null);
assert.match(dryRunConfigError("all", config), /single feed/);

const guid = `${config.expected_external_guid_prefix}12345`;
const oneItem = makeItem({ guid });
const positive = await runRssDryRun(config, async (url) => {
  assert.equal(url, "https://www.spreaker.com/show/7077680/episodes/feed");
  return makeFeed({ items: [oneItem] });
}, "2026-11-03T00:00:00.000Z");
assert.equal(positive.status, "success");
assert.equal(positive.podcast_key, "se og hor lige her");
assert.equal(positive.fetched_count, 1);
assert.equal(positive.valid_count, 1);
assert.equal(positive.episodes[0].external_guid, guid);
assert.equal(positive.episodes[0].published_at, "2026-11-02T14:50:19.000Z");
assert.equal(positive.episodes[0].episode_url, "https://www.seoghoer.dk/reality");
assert.equal(positive.episodes[0].audio_url, "https://api.spreaker.com/download/episode/1/test.mp3");

const stable = await runRssDryRun(config, async () => makeFeed({ items: [oneItem] }), "2026-11-03T00:00:00.000Z");
assert.deepEqual(stable.episodes, positive.episodes);

const renamedChannel = await runRssDryRun(config, async () =>
  makeFeed({ channel: "Sladderministeriet", items: [oneItem] }));
assert.equal(renamedChannel.status, "success", "channel title changes do not break a pinned RSS source");
await assert.rejects(
  runRssDryRun(config, async () => makeFeed({
    selfUrl: "https://www.spreaker.com/show/9999999/episodes/feed",
    items: [oneItem]
  })),
  /RSS self URL identity mismatch/
);
await assert.rejects(
  runRssDryRun(config, async () => makeFeed({ items: [makeItem({ guid: "https://example.com/episode/12345" })] })),
  /RSS external GUID identity mismatch/
);

const duplicate = await runRssDryRun(config, async () => makeFeed({ items: [oneItem, oneItem] }));
assert.equal(duplicate.status, "partial");
assert.equal(duplicate.fetched_count, 2);
assert.equal(duplicate.valid_count, 1);
assert.equal(duplicate.duplicate_guid_count, 1);
assert.equal(duplicate.episodes.length, 1);

assert.equal(config.podcast_key, "se og hor lige her");
assert.equal(config.enabled, true, "the already deployed SE og HØR importer remains active");
assert.equal(config.supersedes_sheet_feed, true);
console.log("SE OG HØR RSS identity, mapping, date, link, duplicate, negative, and repeatability checks passed.");

const extra = FEED_CONFIGS.sladderministeriet_se_og_hor;
assert.ok(selectNormalFeedKeys(FEED_CONFIGS).includes("sladderministeriet_se_og_hor"));
assert.equal(extra.podcast_id, "391e0989-ed2f-469c-b2eb-45b84a135689");
assert.equal(extra.podcast_key, config.podcast_key);
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => Response.json({ data: { show: {
    id: extra.podcast_id, title: "Wrong show", authorName: "SE og HØR"
  }, episodes: [] } });
  await assert.rejects(fetchPodimoEpisodes(extra), /show identity changed/);
} finally {
  globalThis.fetch = originalFetch;
}
const gap = {
  source: extra.source, external_guid: "df5f2416-3442-51d9-a7f1-f96a4118635d",
  title: "SE og HØR LIGE HER (5): Er Emili Sindlev og Mads Emil færdige?",
  published_at: "2026-03-05T13:19:06Z", duration_seconds: 2415, is_active: true,
  metadata: { play_available: true }
};
const future = { ...gap, external_guid: "2f9fcd18-75c5-48ed-974e-2612571d38f4",
  title: "SE OG HØR LIGE HER: Ny historie", published_at: "2027-01-01T10:00:00Z" };
const inventory = [];
const repo = { loadPodcastEpisodes: async () => inventory, loadAutoFeedGuidOwners: async () => [] };
const check = (rows, source = extra, entries = [oneItem]) => seOgHorCandidates(source, rows, repo,
  "2027-01-05T10:00:00Z", async () => makeFeed({ items: entries }));
assert.deepEqual(await check([gap, future]), [gap, future]);
for (const change of [
  { title: "Sille Nimholm (164)" }, { title: "Om SE og HØR LIGE HER: Ny historie" },
  { published_at: "2027-01-04T10:00:00Z" }, { duration_seconds: 45 },
  { published_at: gap.published_at }, { metadata: { play_available: false } }, { is_active: false }
]) assert.deepEqual(await check([{ ...future, ...change }]), []);
assert.deepEqual(await check([future], extra, [makeItem({ guid, title: "SE og HØR LIGE HER (2027): Ny historie" })]), []);
await assert.rejects(check([gap], extra, []), /Feed contains no items/);
await assert.rejects(check([gap], { ...extra, podcast_id: "different" }), /Invalid Sladderministeriet/);
repo.loadAutoFeedGuidOwners = async () => [gap];
await assert.rejects(check([gap]), /GUID already owned/);
repo.loadAutoFeedGuidOwners = async () => [];
inventory.push(gap);
assert.deepEqual(await check([gap]), []);
const late = { ...gap, source: config.source, external_guid: guid, title: gap.title.replace("(5)", "(2026)") };
assert.deepEqual(await check([late], config), []);
assert.deepEqual(await check([{ ...late, title: "SE og HØR LIGE HER: Retitled" }], config), []);
console.log("Sladderministeriet supplement, ownership and late RSS checks passed.");
