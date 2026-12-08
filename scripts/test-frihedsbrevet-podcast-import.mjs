import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { FRIHEDSBREVET_PODCASTS, parseFrihedsbrevetPodcastArchive, buildFrihedsbrevetPodcastSidecar, parseFrihedsbrevetPodcastSidecar } from "../supabase/functions/import-podcast-episodes/frihedsbrevet-podcasts.mjs";
import { FEED_CONFIGS } from "../supabase/functions/import-podcast-episodes/feed-config.ts";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";
import { runEpisodeImport, selectAppleFeedKeys, selectNormalFeedKeys } from "../supabase/functions/import-podcast-episodes/core.ts";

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
assert.match(workflow, /05:0\*\|05:1\*\|05:2\[0-9\]\|11:0\*\|11:1\*\|11:2\[0-9\]\|17:0\*\|17:1\*\|17:2\[0-9\]/u);
assert.match(workflow, /node scripts\/update-frihedsbrevet-newsletters\.mjs/u);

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
  fetchText: async () => payload,
  now: () => "2026-12-08T00:00:00.000Z"
});
assert.equal(importResult.status, "success");
assert.equal(importResult.inserted_count, 2);
assert.equal(importResult.updated_count, 0);
assert.deepEqual(writes.map(({ external_episode_id }) => external_episode_id), ["1310", "1304"]);
assert.ok(writes.every(({ source }) => source === podcast.source));
assert.equal(JSON.stringify(existingHistory), historyBefore, "existing Apple identities and their rating-bearing UUIDs remain untouched");
assert.equal(updatedRuns[0].status, "success");
console.log("Frihedsbrevet Eksterne Affærer source identity, handoff, metadata classification, and reciprocal dedupe passed");
