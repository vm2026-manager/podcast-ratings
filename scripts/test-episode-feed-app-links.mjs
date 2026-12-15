import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const app = await readFile(fileURLToPath(new URL("../app.js", import.meta.url)), "utf8");
const helper = app.match(/function getEpisodeFeedLinkForDevice\(link, mobile = isMobileDevice\(\)\) \{[\s\S]*?\n\}/u)?.[0];
assert.ok(helper, "episode feed defines a device-aware link router");

const routeLink = new Function("isMobileDevice", `${helper}; return getEpisodeFeedLinkForDevice;`)(() => false);
const frihedsbrevetRootLink = "https://frihedsbrevet.dk/hun-mener-ikke-at-rusland-udgr-en-fare-for-danmark-nu-har-kontroversiel-lsgnger-sendt-en-byge-af-sprgsml-om-ukrainsk-forsvarsvirksomhed-mod-minister/";

assert.equal(
  routeLink(frihedsbrevetRootLink, true),
  "https://frihedsbrevet.dk/articles/hun-mener-ikke-at-rusland-udgr-en-fare-for-danmark-nu-har-kontroversiel-lsgnger-sendt-en-byge-af-sprgsml-om-ukrainsk-forsvarsvirksomhed-mod-minister/",
  "mobile Frihedsbrevet article links use the app-associated /articles path"
);
assert.equal(routeLink(frihedsbrevetRootLink, false), frihedsbrevetRootLink,
  "desktop retains the canonical website URL");
assert.equal(routeLink("https://frihedsbrevet.dk/articles/current-story/", true),
  "https://frihedsbrevet.dk/articles/current-story/", "existing app article routes stay unchanged");
assert.equal(routeLink("https://frihedsbrevet.dk/podcasts/current-show/", true),
  "https://frihedsbrevet.dk/podcasts/current-show/", "existing app podcast routes stay unchanged");
assert.equal(routeLink("https://frihedsbrevet.dk/articles", true),
  "https://frihedsbrevet.dk/articles", "the app article index is not rewritten");
assert.equal(routeLink("https://www.frihedsbrevet.dk/story/?campaign=feed", true),
  "https://www.frihedsbrevet.dk/articles/story/?campaign=feed", "www links and query parameters are preserved");
// A generic Podimo app link drops the episode ID and can redirect to the App Store.
for (const [link, id] of [
  ["https://open.podimo.com/podcast/e340d4b5-6e16-488b-961e-3624a058c077/episode/e36540a8-957e-4f34-ba5f-e25082b389ae", "e36540a8-957e-4f34-ba5f-e25082b389ae"],
  ["https://podimo.com/dk/shows/verdensklogesteland/episode/180ca00e-1190-49ee-b136-2da9faa00967", "180ca00e-1190-49ee-b136-2da9faa00967"],
  ["https://www.podimo.com/dk/shows/verdensklogesteland/episode/5a7d3240-7763-4d3f-bf85-bff504ca8aa5/?utm_shared=true", "5a7d3240-7763-4d3f-bf85-bff504ca8aa5"]
]) {
  const share = `https://share.podimo.com/dk/episode/${id}`;
  assert.equal(routeLink(link, true), share, "mobile uses the exact episode without referral data");
  assert.equal(routeLink(share, true), share, "existing app links stay unchanged");
  assert.equal(routeLink(link, false), link, "desktop retains the original episode URL");
}
for (const link of [
  "https://podimo.com/dk/episodes/current-episode",
  "https://podimo.com/dk/shows/verdensklogesteland",
  "https://podimo.com/dk/shows/verdensklogesteland/episode/not-a-uuid",
  "https://example.org/dk/shows/verdensklogesteland/episode/180ca00e-1190-49ee-b136-2da9faa00967",
  "https://open.podimo.com/podcast/d0c2f206-9e2b-4ec6-9071-c5155c48accd"
]) {
  assert.equal(routeLink(link, true), link, "mobile preserves the specific Podimo destination");
  assert.equal(routeLink(link, false), link, "desktop preserves the specific Podimo destination");
}
assert.equal(routeLink("not a url", true), "not a url", "invalid source links remain unchanged");
assert.match(app, /mobileDevice \? "" : ' target="_blank"'/u,
  "mobile links navigate directly while desktop links open in a new tab");

console.log("Episode feed app-link routing passed.");
