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
assert.equal(routeLink("https://r8dio.dk/program/ponys-dagbog", true),
  "https://app.r8dio.dk/share/program/ponys-dagbog", "mobile R8dio program links use its app-associated share route");
assert.equal(routeLink("https://www.r8dio.dk/episode/bornholm-bornholm-bornholm-del-1?source=feed", true),
  "https://app.r8dio.dk/share/episode/bornholm-bornholm-bornholm-del-1?source=feed", "mobile R8dio episodes deep-link into the app");
assert.equal(routeLink("https://r8dio.dk/betingelser", true),
  "https://r8dio.dk/betingelser", "non-content R8dio pages remain web links");
assert.equal(routeLink("https://r8dio.dk/program/ponys-dagbog", false),
  "https://r8dio.dk/program/ponys-dagbog", "desktop retains the R8dio website URL");
assert.equal(routeLink("https://podimo.com/dk/episodes/current-episode", true),
  "https://podimo.app.link/", "mobile Podimo episode links use its iOS-associated app link");
assert.equal(routeLink("https://www.podimo.com/dk/shows/verdensklogesteland/episode/180ca00e-1190-49ee-b136-2da9faa00967", true),
  "https://podimo.app.link/", "mobile latest-episode links open the Podimo app");
assert.equal(routeLink("https://open.podimo.com/podcast/d0c2f206-9e2b-4ec6-9071-c5155c48accd", true),
  "https://podimo.app.link/", "mobile Podimo player links open the Podimo app");
assert.equal(routeLink("https://podimo.com/dk/shows/verdensklogesteland/episode/current", false),
  "https://podimo.com/dk/shows/verdensklogesteland/episode/current", "desktop retains the Podimo website URL");
assert.equal(routeLink("not a url", true), "not a url", "invalid source links remain unchanged");
assert.match(app, /mobileDevice \? "" : ' target="_blank"'/u,
  "mobile links navigate directly while desktop links open in a new tab");

console.log("Episode feed app-link routing passed.");
