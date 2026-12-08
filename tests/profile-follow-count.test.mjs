import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const renderStart = app.indexOf("function renderProfilePage() {");
const renderEnd = app.indexOf("\nfunction ", renderStart + 20);
const profile = app.slice(renderStart, renderEnd);
const updateStart = app.indexOf("function updateEpisodeFollowButtons() {");
const updateEnd = app.indexOf("\nfunction ", updateStart + 20);
const updater = app.slice(updateStart, updateEnd);

test("profile counts unique follow subscriptions, not expanded series titles", () => {
  assert.match(profile, /const followedPodcastCount = userEpisodeFollowKeys\.size;/);
  assert.equal((profile.match(/data-profile-followed-count/g) || []).length, 2);
  assert.match(updater, /const followedCount = userEpisodeFollowKeys\.size;/);
  assert.match(updater, /element\.textContent = String\(followedCount\)/);
});
