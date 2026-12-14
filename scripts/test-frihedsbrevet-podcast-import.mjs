import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { FRIHEDSBREVET_PODCASTS, parseFrihedsbrevetPodcastArchive, buildFrihedsbrevetPodcastSidecar, parseFrihedsbrevetPodcastSidecar } from "../supabase/functions/import-podcast-episodes/frihedsbrevet-podcasts.mjs";
import { FEED_CONFIGS } from "../supabase/functions/import-podcast-episodes/feed-config.ts";
import { FRIHEDSBREVET_ARTICLE_ARCHIVE_URL, FRIHEDSBREVET_NEWSLETTERS, parseFrihedsbrevetNewsletterArchivePage } from "../supabase/functions/import-podcast-episodes/frihedsbrevet-newsletters.mjs";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";
import { runEpisodeImport, selectAppleFeedKeys, selectNormalFeedKeys } from "../supabase/functions/import-podcast-episodes/core.ts";
import { runFrihedsbrevetNewsletterDryRun, runFrihedsbrevetPodcastDryRun } from "../supabase/functions/import-podcast-episodes/dry-run.ts";

const podcast = FRIHEDSBREVET_PODCASTS[0];
const card = ({ id, uuid, title, number, date, path, podcastId = podcast.podcastId }) => `
<li class="c-podcast__episode show" data-episode="${id}">
  <a href="${path}"><img src="https://www.omnycontent.com/d/clips/88c335ba-6520-4de0-97b0-ad3a00d192cf/${podcast.showUuid}/${uuid}/image.jpg?size=Medium"></a>
  <span class="c-podcast__episode__title">${title}</span>
  <span class="c-podcast__episode__number">Afsnit ${number}</span>
  <span class="c-podcast__episode__date">${date}</span>
  <div data-posthog-event="podcast_play" data-posthog-attr-podcast-id="${podcastId}">
    <div class="c-podcast__episode__duration">61 min</div>
  </div>
  <div class="c-podcast__episode--body"><p>Beskrivelse</p></div>
</li>`;
const newCard = card({
  id: "1310", uuid: "26bd3636-8883-481c-bb72-b51600fcbddb", title: "Antennerne ude", number: 10,
  date: "05 december 2026", path: "/podcasts/eksterne-affaerer/antennerne-ude"
});
const oldCard = card({
  id: "1290", uuid: "16bd3636-8883-481c-bb72-b51600fcbddb", title: "Statscertificerede radioamatører", number: 8,
  date: "21 november 2026", path: "/podcasts/eksterne-affaerer/statscertificerede-radioamatoerer"
});
const middleCard = card({
  id: "1304", uuid: "36bd3636-8883-481c-bb72-b51600fcbddb", title: "Krogs Fiskerestaurant goes Gonzo", number: 9,
  date: "28 november 2026", path: "/podcasts/eksterne-affaerer/krogs-fiskerestaurant-goes-gonzo"
});
const parsedArchive = parseFrihedsbrevetPodcastArchive(newCard + middleCard + oldCard, podcast);
assert.equal(parsedArchive.length, 3);
const config = FEED_CONFIGS.frihedsbrevet_eksterne_affaerer;
assert.ok(config);
const mapped = parseFrihedsbrevetPodcastSidecar(JSON.stringify(buildFrihedsbrevetPodcastSidecar(parsedArchive, podcast)), config, podcast, "2026-12-08T00:00:00.000Z");
assert.equal(mapped.fetched_count, 2, "handoff imports only episodes after the last stored Apple episode");
assert.equal(mapped.episodes[0].title, "Antennerne ude");
assert.equal(mapped.episodes[0].external_episode_id, "1310");
assert.equal(mapped.episodes[0].duration_seconds, 3660);
assert.equal(mapped.episodes[0].audio_url, null, "private paid audio is never inferred from image metadata");
assert.equal(mapped.episodes[0].metadata.rateable, true);
assert.equal(mapped.episodes[0].metadata.playable, false);

assert.throws(() => parseFrihedsbrevetPodcastArchive(card({
  id: "1310", uuid: "26bd3636-8883-481c-bb72-b51600fcbddb", title: "Wrong owner", number: 10,
  date: "05 december 2026", path: "/podcasts/eksterne-affaerer/wrong", podcastId: "48"
}), podcast), /invalid or conflicting episode/u);
assert.throws(() => parseFrihedsbrevetPodcastArchive(newCard + newCard, podcast), /invalid or conflicting episode/u);
assert.throws(() => parseFrihedsbrevetPodcastSidecar(JSON.stringify(buildFrihedsbrevetPodcastSidecar(parsedArchive, podcast)),
  { ...config, podcast_key: "different show" }, podcast), /identity or access classification mismatch/u);

const runtime = mergeSheetFeedConfigs({ rows: [{
  Titel: "Eksterne affærer", "Podcast-ID": podcast.podcastKey, Feed: "apple:6818511364"
}] });
assert.deepEqual(runtime.configs.apple_6818511364?.dedupe_by_episode_url_with_sources, [podcast.source]);
assert.deepEqual(runtime.configs.frihedsbrevet_eksterne_affaerer?.dedupe_by_episode_url_with_sources, ["apple_podcasts_6818511364"]);
assert.equal(runtime.configs.frihedsbrevet_eksterne_affaerer?.dedupe_by_episode_url_globally, true);
assert.equal(selectNormalFeedKeys(runtime.configs).includes("frihedsbrevet_eksterne_affaerer"), true);
assert.equal(selectAppleFeedKeys(runtime.configs).includes("apple_6818511364"), true);
assert.equal(selectNormalFeedKeys(runtime.configs).includes("apple_6818511364"), false);
const workflow = await readFile(new URL("../.github/workflows/sync-sheet-data.yml", import.meta.url), "utf8");
assert.ok(workflow.includes("key: frihedsbrevet-v1-${{ steps.fri.outputs.slot }}"));
assert.match(workflow, /Update Frihedsbrevet article and podcast archives[^\n]*\n +if: .*fri-cache.*\r?\n +run: node scripts\/update-frihedsbrevet-newsletters/u);
assert.match(workflow, /cron: "7,30 \* \* \* \*"/u);
assert.match(workflow, /node scripts\/update-frihedsbrevet-newsletters\.mjs/u);
assert.match(workflow, /node scripts\/discover-fri-mads-releases\.mjs --dry-run --report-file/u);
assert.match(workflow, /data\/fri-mads-articles\.json/u);

const existingHistory = Array.from({ length: 8 }, (_, index) => ({
  id: `existing-${index}`,
  podcast_key: podcast.podcastKey,
  source: "apple_podcasts_6818511364",
  external_guid: `apple-guid-${index}`,
  external_episode_id: `apple-episode-${index}`,
  title: `Preserved episode ${index}`,
  published_at: `2026-11-${String(21 - index * 2).padStart(2, "0")}T00:00:00.000Z`,
  episode_url: `https://frihedsbrevet.dk/podcasts/eksterne-affaerer/archive-${index}`,
  audio_url: null,
  is_active: true,
  metadata: { rateable: true }
}));
const historyBefore = JSON.stringify(existingHistory);
const writes = [];
const updatedRuns = [];
const fetchedUrls = [];
const repository = {
  createImportRun: async () => ({ id: "dry-local-run" }),
  loadExistingEpisodes: async () => existingHistory,
  upsertEpisodes: async (rows) => { writes.push(...rows); },
  updateImportRun: async (_id, update) => { updatedRuns.push(update); }
};
const payload = JSON.stringify(buildFrihedsbrevetPodcastSidecar(parsedArchive, podcast));
const importResult = await runEpisodeImport({
  feedKey: "frihedsbrevet_eksterne_affaerer",
  repository,
  feedConfigs: FEED_CONFIGS,
  fetchText: async (url) => { fetchedUrls.push(url); return newCard + middleCard + oldCard; },
  now: () => "2026-12-08T00:00:00.000Z"
});
assert.equal(importResult.status, "success");
assert.equal(importResult.inserted_count, 2);
assert.equal(importResult.updated_count, 0);
assert.deepEqual(writes.map(({ external_episode_id }) => external_episode_id), ["1310", "1304"]);
assert.ok(writes.every(({ source }) => source === podcast.source));
assert.deepEqual(fetchedUrls, [podcast.overviewUrl], "production import reads the official live overview instead of an unpublished sidecar URL");
assert.equal(JSON.stringify(existingHistory), historyBefore, "existing Apple identities and their rating-bearing UUIDs remain untouched");
assert.equal(updatedRuns[0].status, "success");
const dryRunUrls = [];
const dryRun = await runFrihedsbrevetPodcastDryRun(config, podcast, async (url) => {
  dryRunUrls.push(url);
  return newCard + middleCard + oldCard;
}, "2026-12-08T00:00:00.000Z");
assert.deepEqual(dryRunUrls, [podcast.overviewUrl], "dry run also validates the same official live source");
assert.equal(dryRun.status, "success");
assert.equal(dryRun.valid_count, 2);

const friPolitik = FRIHEDSBREVET_NEWSLETTERS.find(({ slug }) => slug === "fri-politik");
const friPolitikConfig = FEED_CONFIGS.frihedsbrevet_fri_politik;
const articleHtml = `<a class="post-card" href="/ny-test-artikel/"><p class="post-card-category--title">Fri Politik</p><h3 class="post-card-headline">Ny artikel med Mette</h3><span>8. december 2026</span><img class="post-card__image" src="/app/uploads/2026/12/test.jpg" /></a>`;
const liveArticle = parseFrihedsbrevetNewsletterArchivePage(articleHtml, friPolitikConfig, friPolitik, "2026-12-09T00:00:00.000Z");
assert.equal(liveArticle.episodes.length, 1);
assert.equal(liveArticle.episodes[0].external_guid, "https://frihedsbrevet.dk/ny-test-artikel/");
assert.equal(liveArticle.episodes[0].title, "Ny artikel med Mette");
const articleUrls = [];
const articleDryRun = await runFrihedsbrevetNewsletterDryRun(friPolitikConfig, friPolitik, async (url) => {
  articleUrls.push(url);
  return articleHtml;
}, "2026-12-09T00:00:00.000Z");
assert.deepEqual(articleUrls, [FRIHEDSBREVET_ARTICLE_ARCHIVE_URL]);
assert.equal(articleDryRun.valid_count, 1);
const articleWrites = [];
const articleImport = await runEpisodeImport({
  feedKey: "frihedsbrevet_fri_politik",
  repository: {
    createImportRun: async () => ({ id: "fri-politik-run" }),
    loadExistingEpisodes: async () => [],
    upsertEpisodes: async (rows) => { articleWrites.push(...rows); },
    updateImportRun: async () => {}
  },
  feedConfigs: FEED_CONFIGS,
  fetchText: async (url) => { articleUrls.push(url); return articleHtml; },
  now: () => "2026-12-09T00:00:00.000Z"
});
assert.equal(articleImport.status, "success");
assert.equal(articleImport.inserted_count, 1);
assert.deepEqual(articleWrites.map(({ external_guid }) => external_guid), ["https://frihedsbrevet.dk/ny-test-artikel/"]);
assert.ok(articleUrls.every((url) => url === FRIHEDSBREVET_ARTICLE_ARCHIVE_URL), "live article importer and dry run read the official article archive");
const friBandit = FRIHEDSBREVET_NEWSLETTERS.find(({ slug }) => slug === "fri-bandit");
const friBanditConfig = FEED_CONFIGS.frihedsbrevet_fri_bandit;
const banditHtml = `<a class="post-card" href="/ny-fri-bandit-artikel/"><p class="post-card-category--title">Fri Bandit</p><h3 class="post-card-headline">Ny fri bandit artikel</h3><span>8. december 2026</span><img src="/app/uploads/2026/12/bandit.jpg" /></a>`;
const archivePages = [];
const banditDryRun = await runFrihedsbrevetNewsletterDryRun(friBanditConfig, friBandit, async (url) => {
  archivePages.push(url);
  return url === FRIHEDSBREVET_ARTICLE_ARCHIVE_URL ? "<html></html>" : banditHtml;
}, "2026-12-09T00:00:00.000Z");
assert.deepEqual(archivePages, [FRIHEDSBREVET_ARTICLE_ARCHIVE_URL, `${FRIHEDSBREVET_ARTICLE_ARCHIVE_URL}page/2/`]);
assert.equal(banditDryRun.valid_count, 1, "formats outside the first archive page are found by bounded pagination");
console.log("Frihedsbrevet Eksterne Affærer source identity, handoff, metadata classification, and reciprocal dedupe passed");
