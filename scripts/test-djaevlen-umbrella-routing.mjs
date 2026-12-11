import assert from "node:assert/strict";
import { buildMedianoPublicFeedRoutes, routeMedianoPublicTitle } from "../supabase/functions/import-podcast-episodes/mediano-routing.mjs";
import { buildDjaevlenRoutes, DJAEVLEN_FEED_KEY, DJAEVLEN_FEED_URL, DJAEVLEN_SOURCE } from "../supabase/functions/import-podcast-episodes/djaevlen-routing.mjs";
import { mapEpisodes, parseFeed, routeEpisodes, runEpisodeImport } from "../supabase/functions/import-podcast-episodes/core.ts";
import { FEED_CONFIGS } from "../supabase/functions/import-podcast-episodes/feed-config.ts";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";

const rows = [
  { Titel: "Manden der mistede sit ansigt", Hovedserie: "Djævlen i detaljen", "Podcast-ID": "manden der mistede sit ansigt" },
  { Titel: "Agent Frank", Hovedserie: "Djævlen i detaljen", "Podcast-ID": "agent frank" },
  { Titel: "Ålen på Ærø", Hovedserie: "Djævlen i detaljen", "Podcast-ID": "ålen på ærø" },
  { Titel: "Ægte udenfor", Hovedserie: "Anden serie", "Podcast-ID": "outside" },
  { Titel: "Mangler nøgle", Hovedserie: "Djævlen i detaljen", "Podcast-ID": "" }
];
const registry = buildDjaevlenRoutes(rows);
assert.equal(registry.routes.length, 3);
assert.equal(registry.skipped.missing_podcast_id, 1);
assert.equal(registry.routes[0].podcast_key, "manden der mistede sit ansigt");
assert.equal(registry.routes.some((route) => route.podcast_key === "outside"), false);

const merged = mergeSheetFeedConfigs({ rows: [...rows, { Titel: "Legacy owner", Hovedserie: "Djævlen i detaljen", "Podcast-ID": "danmarks vaerste massemorder", Feed: DJAEVLEN_FEED_URL }] });
const config = merged.configs[DJAEVLEN_FEED_KEY];
assert.equal(config.source, DJAEVLEN_SOURCE);
assert.equal(config.enabled, true);
assert.equal(Object.values(merged.configs).filter((entry) => entry.feed_url === DJAEVLEN_FEED_URL).length, 1);
assert.equal(merged.configs.danmarks_vaerste_massemorder, undefined);

const xml = `<rss><channel><title>Djævlen i detaljen</title>
<item><guid>face</guid><title>Teaser: Manden, der mistede sit ansigt 1:5 - Sporet</title></item>
<item><guid>agent</guid><title>Agent Frank 1:3 - Starten</title></item>
<item><guid>danish</guid><title>Ålen på Ærø 1:2 - Ægte spor</title></item>
<item><guid>unknown</guid><title>Ukendt ny serie 1:2</title></item></channel></rss>`;
const mapped = mapEpisodes(parseFeed(xml), config, "2026-09-30T00:00:00.000Z");
const routed = routeEpisodes(mapped.episodes, config);
assert.equal(routed.episodes.length, 3);
assert.equal(routed.episodes.find((episode) => episode.external_guid === "face").podcast_key, "manden der mistede sit ansigt");
assert.equal(routed.episodes.find((episode) => episode.external_guid === "danish").podcast_key, "ålen på ærø");
assert.equal(routed.report.unmatched.length, 1);
assert.equal(routed.report.ambiguous.length, 0);

const zeroRoute = mergeSheetFeedConfigs({ rows: [{ Titel: "Ikke Djævlen", Hovedserie: "Anden serie", "Podcast-ID": "ikke-djaevlen" }] });
assert.ok(zeroRoute.configs[DJAEVLEN_FEED_KEY]);
assert.equal(zeroRoute.configs[DJAEVLEN_FEED_KEY].enabled, false);
assert.deepEqual(zeroRoute.configs[DJAEVLEN_FEED_KEY].routes, []);
assert.equal(zeroRoute.audit.djaevlen_route_count, 0);

const ambiguous = routeEpisodes(mapped.episodes, { ...config, routes: [config.routes[0], { ...config.routes[0], key: "duplicate", podcast_key: "other" }] });
assert.equal(ambiguous.episodes.some((episode) => episode.external_guid === "face"), false);
assert.equal(ambiguous.report.ambiguous.length, 1);

const writes = [];
const repository = {
  createImportRun: async () => ({ id: "run" }),
  loadExistingEpisodes: async () => [{ ...routed.episodes[0], podcast_key: "danmarks vaerste massemorder" }],
  upsertEpisodes: async (items) => writes.push(...items),
  updateImportRun: async () => undefined
};
const result = await runEpisodeImport({ feedKey: DJAEVLEN_FEED_KEY, feedConfigs: merged.configs, repository, fetchText: async () => xml, now: () => "2026-09-30T00:00:00.000Z" });
assert.equal(result.details.routing.routing_conflict_count, 1);
assert.equal(writes.some((episode) => episode.external_guid === "face"), false);
assert.equal(result.details.routing.unmatched_count, 1);
assert.equal(FEED_CONFIGS[DJAEVLEN_FEED_KEY].source, DJAEVLEN_SOURCE);

const stotTitle = "Mediano Special: Farvel, Christian - fra stortalent til storspiller";
const stotMatch = routeMedianoPublicTitle(stotTitle);
assert.equal(stotMatch.status, "known_no_destination");
assert.equal(stotMatch.route.key, "stot_mediano");
assert.equal(stotMatch.route.podcastKey, null);
assert.equal(routeMedianoPublicTitle("Mediano Special: En anden udsendelse").status, "unmatched",
  "generic Mediano Special episodes must not be sent to the subscriber feed");
const stotRoute = buildMedianoPublicFeedRoutes().find((route) => route.key === "stot_mediano");
assert.equal(stotRoute.podcast_key, null);
assert.deepEqual(stotRoute.categories, ["Støt Mediano"]);


const publicEpisode = {
  source: "mediano_public_rss",
  external_guid: "spreaker-eriksen",
  podcast_key: "mediano superliga",
  title: stotTitle,
  description: null,
  published_at: "2026-12-10T13:45:00.000Z",
  duration_seconds: 1140,
  episode_url: "https://www.mediano.nu/oversigt/farvelchristian",
  audio_url: "https://audio.example.test/member-episode.mp3",
  image_url: null,
  is_active: true,
  metadata: {}
};
const verifiedMediano = mergeSheetFeedConfigs({
  rows: [{ Titel: "Støt Mediano", "Podcast-ID": "stot mediano" }]
}).configs;
const publicStot = routeEpisodes([publicEpisode], verifiedMediano.mediano_public);
assert.equal(publicStot.episodes[0].podcast_key, "stot mediano");
assert.equal(publicStot.episodes[0].audio_url, publicEpisode.audio_url,
  "the routed Spreaker row retains its playable subscriber-feed audio");
assert.equal(routeEpisodes([{
  ...publicEpisode,
  title: "Mediano Special: En anden udsendelse"
}], verifiedMediano.mediano_public).episodes.length, 0,
"generic Mediano Special episodes stay out of the subscriber feed");

const siteEpisode = {
  ...publicEpisode,
  source: "mediano_site_rss",
  audio_url: null,
  metadata: { rss_categories: ["Podcast", "Støt Mediano"] }
};
const siteStot = routeEpisodes([siteEpisode], verifiedMediano.mediano_site);
assert.equal(siteStot.episodes[0].podcast_key, "stot mediano");

console.log("Djævlen and Mediano umbrella routing tests passed");
