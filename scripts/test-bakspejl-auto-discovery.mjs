import assert from "node:assert/strict";
import { discoverBakspejlChildren, mergeAutoDiscoveredBakspejlRows } from "./bakspejl-auto-discovery.mjs";
import { buildBakspejlRoutes } from "../supabase/functions/import-podcast-episodes/bakspejl-routing.mjs";
const base={version:1,baseline_published_at:"2026-10-06T20:32:20.000Z",processed_guids:[],records:[]},rated={Titel:"Rated","Podcast-ID":"rated-key",Hovedserie:"Bakspejl i detaljen"};
const old=discoverBakspejlChildren({catalogueRows:[rated],registry:base,episodeItems:[{guid:"old",title:"Old series 1:3",published_at:"2026-10-06T20:32:20.000Z"}]});assert.equal(old.report.created.length,0);assert.equal(old.report.baseline_ignored.length,1);assert.equal(discoverBakspejlChildren({catalogueRows:[rated],registry:base,episodeItems:[{guid:"after",title:"After baseline 1:3",published_at:"2026-10-06T20:32:21.000Z"}]}).report.created.length,1);
const first=discoverBakspejlChildren({catalogueRows:[rated],registry:base,episodeItems:[{guid:"new",title:"Ny dansk Bakspejl-serie 1:3",published_at:"2026-10-07T00:00:00Z"},{guid:"hist",title:"Coke i containeren",published_at:"2026-10-07T00:00:00Z"}]});assert.equal(first.report.created.length,1);assert.equal(first.report.unsafe.length,1);const again=discoverBakspejlChildren({catalogueRows:[rated],registry:first.registry,episodeItems:[{guid:"new",title:"Ny dansk Bakspejl-serie 1:3",published_at:"2026-10-07T00:00:00Z"},{guid:"next",title:"Ny dansk Bakspejl-serie 2:3",published_at:"2026-10-08T00:00:00Z"}]});assert.equal(again.registry.records.length,1);assert.equal(again.report.duplicate_guid_ignored.length,1);
assert.equal(discoverBakspejlChildren({catalogueRows:[rated],registry:base,episodeItems:[{guid:"bad",title:"Broken 1:3",published_at:"not-a-date"},{guid:"good",title:"Good child 1:3",published_at:"2026-10-07T00:00:00Z"}]}).report.created.length,1);
const dk=discoverBakspejlChildren({catalogueRows:[rated],registry:base,episodeItems:[{guid:"dk",title:"Åben Ærø-serie 1:2",published_at:"2026-10-07T00:00:00Z"}]});const merged=mergeAutoDiscoveredBakspejlRows([rated],dk.registry);assert.equal(merged.at(-1).Titel,"Åben Ærø-serie");assert.equal(buildBakspejlRoutes(merged).routes.at(-1).podcast_key,dk.registry.records[0].podcast_id);
assert.equal(discoverBakspejlChildren({catalogueRows:[{Titel:"Ny dansk Bakspejl-serie","Podcast-ID":"other",Hovedserie:"Other"}],registry:base,episodeItems:[{guid:"c",title:"Ny dansk Bakspejl-serie 1:3",published_at:"2026-10-07T00:00:00Z"}]}).report.collisions.length,1);assert.equal(discoverBakspejlChildren({catalogueRows:[rated],registry:base,aliases:{"legacy rated title":"rated-key"},episodeItems:[{guid:"l",title:"Legacy rated title 1:3",published_at:"2026-10-07T00:00:00Z"}]}).report.created.length,0);console.log("Bakspejl auto-discovery tests passed");
import { buildStagingRow, STAGING_HEADERS } from "./google-sheets-staging.mjs";
const episode = {
  title: "Testserie 1:3", guid: "11162611023", description: "Beskrivelse fra DR",
  link: "https://www.dr.dk/lyd/special-radio/bakspejl/bakspejl-2026/mandag-14-december-2026-11162611023",
  published_at: "2026-12-14T04:00:00Z"
};
const discover = (item, registry = base) => discoverBakspejlChildren({ catalogueRows: [], registry, episodeItems: [item] });
const verified = discover(episode);
const proposal = buildStagingRow(verified.report.created[0]);
assert.equal(proposal[STAGING_HEADERS.indexOf("DR source GUID")], episode.guid);
assert.equal(proposal[STAGING_HEADERS.indexOf("Link")], episode.link);
assert.equal(proposal[STAGING_HEADERS.indexOf("DR source description")], episode.description);
assert.deepEqual(discover(episode, verified.registry).registry, verified.registry);
for (const invalid of [{ guid: "1162611023" }, { link: episode.link + "?x" },
  { link: episode.link.replace("www.dr.dk", "example.org") }, { description: " " }]) {
  assert.equal(discover({ ...episode, ...invalid }).report.created[0].source_url, undefined);
}
const labels = ["Testserie 1:3", "Testserie 2:3", "Testserie 3:3"];
assert.equal(proposal[STAGING_HEADERS.indexOf("Antal afsnit")], "3");
assert.equal(proposal[STAGING_HEADERS.indexOf("Episoder")], labels.join("; "));
const [generated] = mergeAutoDiscoveredBakspejlRows([], verified.registry);
assert.deepEqual(generated.seriesEpisodeTitles, labels);
assert.equal(generated.manualEpisodes, undefined);
const sheetSeries = { Titel: episode.title.split(" ")[0], Hovedserie: "Bakspejl", "Podcast-ID": generated["Podcast-ID"] };
const mergeTitles = manualEpisodes => mergeAutoDiscoveredBakspejlRows([{ ...sheetSeries, manualEpisodes }], verified.registry)[0];
assert.equal(mergeTitles(labels).manualEpisodes, undefined);
assert.deepEqual(mergeTitles(["Individuel titel"]).manualEpisodes, ["Individuel titel"]);
for (const title of ["Testserie 1:3 - Undertitel", "Testserie 4:3", "Testserie 1:0"]) {
  const item = discover({ ...episode, title }).report.created[0];
  assert.equal(buildStagingRow(item)[STAGING_HEADERS.indexOf("Episoder")], "");
}
