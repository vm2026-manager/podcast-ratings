import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const app = readFileSync("app.js", "utf8");
const catalogue = JSON.parse(readFileSync("data/podcasts.json")).rows;
const ids = ["den jyske vietnamveteran", "menneskedyret", "bakspejl-auto-v1-48eb64ad", "djaevlen-auto-v1-1139735b"];
const [b, d, newB, newD] = ids.map(id => {
  const row = catalogue.find(item => item["Podcast-ID"] === id);
  return { id, title: row.Titel, mainSeries: row.Hovedserie, publisher: row.Udgiver };
});
const mediano = { id: "m", mainSeries: "Sport", publisher: "Mediano" };
const podcasts = [b, d, mediano, { ...mediano, id: "m2" }];
const byId = Object.fromEntries(podcasts.map(p => [p.id, p]));
const sources = [];
const episodes = [newB, newD].map((p, i) => ({
  id: String(i), podcast_key: p.id, title: p.title,
  source: i ? "dr_lyd_djaevlen_full" : "dr_lyd_bakspejl_full"
}));
const noop = () => {};
let removed;
const query = {
  select() { return this; }, eq() { return this; }, delete() { return this; },
  in(field, values) {
    if (field === "subscription_key") { removed = values; return {}; }
    if (field === "source") sources.push(...values);
    return { gte: () => ({ order: () => ({ limit: () => ({
      data: episodes.filter(e => values.includes(e[field])).map(e => ({ ...e }))
    }) }) }), eq() { return this; } };
  }
};
const ctx = vm.createContext({
  state: { podcasts, podcastByKey: byId, podcastById: byId, authUser: { id: "user" }, supabase: { from: () => query } },
  elements: { pageIntroPanel: { querySelector: () => true } },
  normalizeText: x => String(x || "").trim(), normalizeMatchKey: x => x,
  getPublicDisplayPodcasts: () => podcasts, getPodcastKey: p => p.id,
  getEpisodePodcastConfig: () => null, getEpisodeDatabasePodcastKey: p => p.id,
  getEpisodeKey: e => e.id, getEpisodeIdsForQuery: () => [],
  EPISODE_FEED_MAX_AGE_MS: 432000000, EPISODE_FOLLOW_TABLE: "user_episode_follows",
  getUserScopedRequestContext: noop, isCurrentUserScopedRequest: () => true,
  renderEpisodeFeed: noop, updateEpisodeFollowButtons: noop, showInlineToast: noop,
  isLoggedIn: () => true, podcastSupportsEpisodes: () => true, console
});
const run = code => vm.runInContext(code, ctx);
for (const name of ["normalizeComparable", "isRateablePodcastEpisode", "toggleEpisodeFollow", "loadEpisodeFeed"]) {
  run(app.match(new RegExp("(?:async )?function " + name + "\\([\\s\\S]*?\\n\\}"))[0]);
}
run(app.slice(app.indexOf("function getMainSeriesPodcasts("), app.indexOf("async function fetchUserEpisodeFollows(")));
const stored = ["podcast:" + b.id, "podcast:" + d.id, "podcast:m"];
ctx.stored = stored;
run("userEpisodeFollowKeys = indexEpisodeFollows(stored)");
assert.equal(ctx.isPodcastEpisodeFollowed(b), true);
for (const p of [newB, newD]) { podcasts.push(p); byId[p.id] = p; }
stored.push("series:djaevlen i detaljen");
run("userEpisodeFollowKeys = indexEpisodeFollows(stored)");
assert.equal(run("userEpisodeFollowKeys.size"), 3);
assert.equal(ctx.isPodcastEpisodeFollowed(newB), true);
assert.equal(ctx.isPodcastEpisodeFollowed(newD), true);
assert.equal(ctx.isPodcastEpisodeFollowed(byId.m2), false);
await ctx.loadEpisodeFeed({ force: true });
assert.ok(sources.includes("dr_lyd_bakspejl_full") && sources.includes("dr_lyd_djaevlen_full"));
assert.deepEqual(Array.from(run("episodeFeedRows"), e => e.followDisplayPodcastKey), [newB.id, newD.id]);
await ctx.toggleEpisodeFollow(newD);
assert.deepEqual(Array.from(removed), ["podcast:" + d.id, "series:djaevlen i detaljen"]);
assert.equal(ctx.isPodcastEpisodeFollowed(d), false);
assert.equal(ctx.isPodcastEpisodeFollowed(newB), true);
console.log("Series follow inheritance, DR sources, deduplication and unfollow passed.");
