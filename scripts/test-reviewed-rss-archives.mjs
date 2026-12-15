import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";
import { selectNormalFeedKeys, readRssArchive, mapEpisodes, classifyEpisodes } from "../supabase/functions/import-podcast-episodes/core.ts";
import { runRssDryRun } from "../supabase/functions/import-podcast-episodes/dry-run.ts";

const catalogue = JSON.parse(readFileSync("data/podcasts.json", "utf8"));
const { configs } = mergeSheetFeedConfigs(catalogue);
const scheduled = selectNormalFeedKeys(configs);
const cases = [
  ["cramerhuset", "catalogue-v1-4df0ebee", "bf9c23a2-a97b-4e19-9ac0-ab34d66bf545"],
  ["radio4_tar_jeg_fejl", "catalogue-v1-29531f93", "6112ecc4-f231-4ee2-95c0-b51d00baced0"],
  ["dr_maa_jeg_leve_mens_du_forsvinder", "catalogue-v1-84c458c4", "16122697106"],
  ["cepos_bag_om_nyhederne", "catalogue-v1-fed807c1", "3e580aee-6fd6-4350-a796-9c13383d5336"],
  ["divaernes_dilemmaer", "catalogue-v1-6688fff8", "6afb1e49317d98139af3892f"],
  ["poej_poej", "catalogue-v1-fbacd2f6", "6502d91a7d0cbe0011ec80cd"],
  ["anders_grau_anmelder_alt", "catalogue-v1-6dd85c9c", "c89e7ed9-354d-4fc9-980e-00e5c0f0d117"],
  ["dr_p1_debat", "catalogue-v1-07006e1e", "11162601505"],
  ["til_volden_os_skiller", "catalogue-v1-f36820bc", "6abcdfe958bacc11cb808c66"],
];
const repository = {
  loadAutoFeedGuidOwners: async () => [],
  loadAutoFeedIdentityInventory: async () => ({ episodes: [], rated_episode_ids: [], manual_episode_ids: [] })
};
function page(c, guid, next = "", title = "Episode") {
  return `<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel>
    <title>${c.expected_rss_channel_title}</title><link>${c.expected_rss_channel_link}</link>
    <copyright>${c.expected_rss_publisher.replaceAll("&", "&amp;")}</copyright>
    <atom:link rel="self" href="${c.expected_rss_self_url}"/>
    ${next ? `<atom:link rel="next" href="${next}"/>` : ""}
    <item><title>${title}</title><guid>${guid}</guid><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
    <itunes:duration>1800</itunes:duration><enclosure url="https://example.org/${guid}.mp3" type="audio/mpeg"/></item>
    </channel></rss>`;
}
for (const [key, id, guid] of cases) {
  const c = configs[key];
  const row = catalogue.rows.find(r => r.catalogue_id === id);
  assert.equal(row["Podcast-ID"], c.podcast_key);
  assert.equal(row.Feed, c.feed_url);
  assert.equal(row.Titel, c.expected_rss_channel_title);
  assert.deepEqual(scheduled.filter(k => configs[k].feed_url === row.Feed), [key]);
  const dry = async (xml, repo = repository) => runRssDryRun(c, async () => xml, undefined, { repository: repo, feedConfigs: configs });
  const result = await dry(page(c, guid));
  assert.equal(result.status, "success");
  assert.equal(result.identity_preflight.status, "safe");
  assert.equal(result.valid_count, 1);
  await assert.rejects(dry(page(c, "other")), /GUID/);
  await assert.rejects(dry(page({ ...c, expected_rss_self_url: "https://example.org/other" }, guid)), /identity mismatch/);
  const conflict = await dry(page(c, guid), { ...repository,
    loadAutoFeedGuidOwners: async () => [{ external_guid: guid, podcast_key: "other", source: c.source }] });
  assert.equal(conflict.identity_preflight.reason, "historical_guid_collision");
}
const c = configs.radio4_tar_jeg_fejl;
const [first, second, third] = ["6112ecc4-f231-4ee2-95c0-b51d00baced0","2e8c8fa4-7ba4-445d-a64f-b3e200bdc8b1","f5702224-b7c6-4664-a79e-b2a600bae0ef"];
const next = c.feed_url + "?page=2";
const start = page(c, first, next);
const chain = await readRssArchive(start, c, async url => {
  if (url === next) return page(c, second, c.feed_url + "?page=3");
  assert.equal(url, c.feed_url + "?page=3");
  return page(c, third);
});
const { episodes } = mapEpisodes(chain, c, new Date().toISOString());
assert.deepEqual(episodes.map(e => e.external_guid), [first, second, third]);
assert.equal(classifyEpisodes(episodes, structuredClone(episodes)).skipped_count, 3);
await assert.rejects(readRssArchive(start, c, async () => page(c, first)), /duplicate GUID/);
await assert.rejects(readRssArchive(start, c, async () => page(configs.cramerhuset, second)), /identity mismatch/);
for (const bad of ["https://example.org/other", c.feed_url + "?page=3"]) {
  await assert.rejects(readRssArchive(page(c, first, bad), c, async () => assert.fail()), /pagination/);
}
const limited = { ...c, reviewed_rss_archive: { ...c.reviewed_rss_archive, max_pages: 1 } };
await assert.rejects(readRssArchive(start, limited, async () => assert.fail()), /pagination/);
const anders = configs.anders_grau_anmelder_alt;
const teaser = await readRssArchive(page(anders, cases[6][2], "", "#0 – Teaser"), anders, async () => assert.fail());
assert.equal(mapEpisodes(teaser, anders, new Date().toISOString()).episodes[0].is_active, false);
console.log("Nine reviewed RSS archives passed identity, scheduling, pagination and conflict tests.");
