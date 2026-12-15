import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseFeed, validateExpectedRssIdentity, mapEpisodes, classifyEpisodes, selectNormalFeedKeys, preflightAutoFeedIdentity } from "../supabase/functions/import-podcast-episodes/core.ts";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";
import { runRssDryRun } from "../supabase/functions/import-podcast-episodes/dry-run.ts";

const catalogue = JSON.parse(readFileSync("data/podcasts.json", "utf8"));
const { configs } = mergeSheetFeedConfigs(catalogue);
const config = configs.radio4_krimiland;
const row = catalogue.rows.find(row => row.catalogue_id === "catalogue-v1-20bff67a");
assert.equal(row["Podcast-ID"], config.podcast_key);
assert.equal(row.Feed, config.feed_url);
assert.ok(selectNormalFeedKeys(configs).includes("radio4_krimiland"));
assert.equal(Object.values(configs).filter(c => c.feed_url === row.Feed && c.enabled !== false).length, 1);
const manual = config.reviewed_rss_archive.manual_guids;
assert.equal(new Set(manual).size, 20);
const ids = [...manual, "35c43d4b-5b4b-4e22-b53f-b5210041fab9",
  ...Array.from({ length: 51 }, (_, i) => (202101010000 + i) + "_krimiland")];
const xml = process.argv[2] ? readFileSync(process.argv[2], "utf8") :
  `<rss><channel><title>Krimiland</title><link>https://www.radio4.dk/program/krimiland/</link>
  <atom:link rel="self" href="${row.Feed}"/><itunes:author>RADIO IIII</itunes:author>
  ${ids.map(id => `<item><title>Afsnit</title><guid>${id}</guid><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
  <itunes:duration>1800</itunes:duration><enclosure url="https://example.org/${id}.mp3" type="audio/mpeg"/></item>`).join("")}</channel></rss>`;
const feed = parseFeed(xml);
validateExpectedRssIdentity(feed, config);
for (const key of ["title", "self_url", "link", "publisher"]) {
  assert.throws(() => validateExpectedRssIdentity({ ...feed, channel: { ...feed.channel, [key]: "other" } }, config), /mismatch/);
}
for (const guid of ["", "202101010000_other", feed.items[0].guid]) {
  assert.throws(() => validateExpectedRssIdentity({ ...feed, items: [...feed.items, { guid }] }, config), /GUID/);
}
const { episodes } = mapEpisodes(feed, config, new Date().toISOString());
assert.equal(episodes.length, feed.items.length - 20);
assert.ok(episodes.every(e => e.podcast_key === "krimiland" && !manual.includes(e.external_guid)));
assert.equal(classifyEpisodes(episodes, structuredClone(episodes)).skipped_count, episodes.length);
const repository = {
  loadAutoFeedGuidOwners: async () => [],
  loadAutoFeedIdentityInventory: async () => ({ episodes: [], rated_episode_ids: [], manual_episode_ids: [] })
};
const result = await runRssDryRun(config, async () => xml, undefined, { repository, feedConfigs: configs });
console.log(result.status, result.fetched_count, result.valid_count, result.error_count, result.warning_count,
  episodes.filter(e => e.is_active).length, result.earliest_published_at, result.latest_published_at);
assert.equal(result.status, "success");
assert.equal(result.identity_preflight.status, "safe");
assert.equal((await runRssDryRun(config, async () => xml)).identity_preflight.status, "blocked");
const conflict = await preflightAutoFeedIdentity(config, episodes, { ...repository,
  loadAutoFeedGuidOwners: async () => [{ ...episodes[0], podcast_key: "charles manson" }] });
assert.equal(conflict.reason, "historical_guid_collision");
