import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  FRIHEDSBREVET_SOURCE_REGISTRY,
  auditFrihedsbrevetCatalogue,
  classifyFeedEvidence,
  classifyRssItem,
  parseRssEvidence,
  summarizeFeedEvidence,
  validateFeedAssignments,
  validateSourceRegistry,
  verifyFrihedsbrevetSources
} from "./audit-frihedsbrevet-sources.mjs";
import { FRIHEDSBREVET_EDITORIAL_MASTER_SNAPSHOT } from "./fixtures/frihedsbrevet-editorial-master-snapshot.mjs";
import {
  FRIIS_DIPLOMATPOST_RSS,
  I_KRIG_MED_HA_RSS,
  MALFORMED_RSS,
  PET_EMPTY_CANDIDATE_RSS
} from "./fixtures/frihedsbrevet-rss-snapshots.mjs";

const catalogue = JSON.parse(await readFile(new URL("../data/podcasts.json", import.meta.url), "utf8"));
const before = structuredClone(catalogue);
function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

const report = auditFrihedsbrevetCatalogue(deepFreeze(catalogue));
assert.equal(report.dryRun, true);
assert.equal(report.writesPerformed, false);
assert.equal(report.supabaseCalls, 0);
assert.equal(report.expectedRows, 36);
assert.equal(report.matchedRows, 36);
assert.equal(report.editorialSnapshotRows, 36);
// Keep the November editorial snapshot immutable. These later feed assignments
// were checked against the exact Apple identities on 14 December.
const verifiedFeeds = {
  "ulven fra aalborg": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/19bee2a2-4df9-4377-9b3c-aecb0090dc4a/4927268d-b5aa-4ea9-bcce-aecb0095db35/podcast.rss",
  "en jihadist bliver til": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/64003c57-1bd6-4016-ae5f-af490085ce30/5f2c35b0-fd9a-4274-959e-af49009125df/podcast.rss",
  "kvinden som ikke ville kaldes bedrager": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/80f83e19-18df-46ef-a294-b03f00c99d40/2c43d359-55a4-469d-bcc8-b03f00cb9770/podcast.rss",
  "broder salsa": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/b49d5c56-cd72-4bad-82b5-b1a3009a6223/4625e732-8eae-4183-a5a0-b1a3009b0f3e/podcast.rss",
  "i krig med ha": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/879d776e-d2da-4b5d-ab5a-b3a300d9e56a/fab01a8e-6779-4615-a80c-b3a60056230b/podcast.rss",
  "sofies valg": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/6c682639-6fd7-49eb-a97c-b125017e4846/49393326-4d8b-4475-a534-b12d00dcc7df/podcast.rss",
  "du ma hellere ringe til bagge": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/95f15207-2e32-49c8-875d-b47300c5edaa/b6d5f2c6-4a92-44fc-96ff-b477016de887/podcast.rss",
  "prins henriks krig": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/2d09c0cf-f72e-43d8-95dd-b24b00ab1536/397b8a37-8a07-4516-8f7d-b24b00abf0f9/podcast.rss",
  "taskforce nord stream": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/62a5ec67-65dc-4451-9bc9-b34a0075c996/21bc2885-97ab-40ff-8761-b34a00775ae3/podcast.rss",
  "velfærdsbanderne": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/4972989d-b2c5-4363-b9ec-b42001305522/f2d7b279-3b93-4403-9b78-b42500a18da6/podcast.rss",
  "jeppe bentzen oplevelsen": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/b58490aa-e851-45ee-8b58-b25200d957cb/b9be30cb-adf5-4057-a2fa-b25200d95a7a/podcast.rss",
  "fri ukraine": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/179d6a5f-8f39-48ee-8cf3-ae4700be88c2/812645f5-29a3-4285-a42a-b07600e26902/podcast.rss",
  "amira smajic bandene": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/0df7c975-3368-4b49-afe4-b2f8016cd81b/03afc53f-4882-4324-be9d-b2f8016cde41/podcast.rss",
  "novoland": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/07e1eb43-8033-412f-a9a7-b14000f77d22/212982f3-2b88-49f1-b830-b14701580ba8/podcast.rss",
  "korea papirerne": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/e22e93de-0347-4a76-93a9-b0cc0121625a/d369a54f-6388-4e20-945e-b0cc0128c8a8/podcast.rss",
  "fields 3 juli": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/96af4e24-e3c7-411a-a599-af3400d46615/584c7cec-7015-411c-aaa4-af3400d6e9d4/podcast.rss",
  "mærsks mørke hemmelighed": "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/e166d1d1-2554-4267-84cf-ae4000c31ded/b14946d6-fe6d-4488-b676-aec100a39a20/podcast.rss"
};
const feedChanges = report.records.filter((row) => row.catalogFieldMismatches.length);
assert.equal(report.catalogFieldMismatchCount, Object.keys(verifiedFeeds).length);
for (const row of feedChanges) {
  assert.deepEqual(row.catalogFieldMismatches, ["Feed"]);
  assert.equal(catalogue.rows.find((item) => item["Podcast-ID"] === row.podcastId).Feed, verifiedFeeds[row.podcastId]);
}
const laterIdentities = [["fri bandit","catalogue-v1-b8fcd4c6"],
  ["fri finans","catalogue-v1-0cfa0a70"],
  ["fri forsvar","catalogue-v1-9bdf1792"],
  ["fri kultur","catalogue-v1-58ced320"],
  ["fri politik","catalogue-v1-a34e215e"],
  ["fri stat","catalogue-v1-35c249fe"],
  ["fri tænkning","catalogue-v1-74fdc1ea"],
  ["krigens pris","catalogue-v1-109b383c"]];
assert.deepEqual(report.unexpectedRows.map(({ podcastId }) =>
  [podcastId, catalogue.rows.find((row) => row["Podcast-ID"] === podcastId).catalogue_id]).sort(), laterIdentities);
assert.deepEqual(catalogue, before, "audit must not mutate the catalogue JSON");
assert.deepEqual(auditFrihedsbrevetCatalogue(catalogue), report, "second run is deterministic and idempotent");

const currentById = new Map(catalogue.rows.map((row) => [row["Podcast-ID"], row]));
for (const expected of FRIHEDSBREVET_SOURCE_REGISTRY) {
  const row = currentById.get(expected.podcastId);
  assert.ok(row, `preserved Podcast-ID: ${expected.podcastId}`);
  assert.equal(row.Titel, expected.title, `preserved title: ${expected.podcastId}`);
  assert.equal(row.catalogue_id, expected.catalogueId, `preserved catalogue UUID: ${expected.podcastId}`);
}
assert.equal(new Set(FRIHEDSBREVET_SOURCE_REGISTRY.map((entry) => entry.podcastId)).size, 36);
assert.equal(new Set(FRIHEDSBREVET_SOURCE_REGISTRY.map((entry) => entry.catalogueId)).size, 36);
assert.ok(currentById.has("huset færch sæson 1"));
assert.ok(currentById.has("huset færch sæson 2"));
assert.notEqual(currentById.get("huset færch sæson 1").catalogue_id, currentById.get("huset færch sæson 2").catalogue_id);

const friMads = report.records.find((entry) => entry.podcastId === "fri mads");
assert.equal(friMads.sourceKind, "article");
assert.equal(friMads.approvedLink, "https://frihedsbrevet.dk/nyhedsbrev/fri-mads/");
assert.equal(friMads.catalogueLink, "https://frihedsbrevet.dk/nyhedsbrev/fri-mads/");
assert.equal(friMads.linkMismatch, false);
assert.deepEqual(friMads.catalogFieldMismatches, []);
assert.equal(friMads.editorialMaster.link, "https://frihedsbrevet.dk/nyhedsbrev/fri-mads/");
assert.equal(friMads.editorialMaster.source, "https://frihedsbrevet.dk/fri-mads-140-verden-af-i-gaar/");
assert.equal(currentById.get("fri mads").accessEvidenceUrl, friMads.editorialMaster.source, "article #140 source history remains intact");
assert.equal(friMads.editorialMaster.series, "");
assert.equal(friMads.editorialMaster.access, "Delvist");
assert.equal(friMads.importAllowed, false, "article source cannot create rateable audio episodes");
assert.equal(report.records.find((entry) => entry.podcastId === "noter fra bruxelles").sourceKind, "article");
assert.equal(report.records.find((entry) => entry.podcastId === "hashpladeforbandelsen").importAllowed, false, "paid source fails closed");
assert.equal(report.records.find((entry) => entry.podcastId === "frihedsbrevets intranet").sourceStatus, "unresolved");

const ha = parseRssEvidence(I_KRIG_MED_HA_RSS, { expectedChannelTitle: "I krig med HA" });
assert.equal(ha.channelMatches, true);
assert.equal(ha.itemCount, 4);
assert.equal(ha.sampleGuid, "76138e02-3d02-4cf7-93ac-b3bc00dcdc16");
assert.equal(summarizeFeedEvidence(ha).verifiedGuids.length, 4, "the audit retains exact item GUID evidence");
assert.deepEqual(summarizeFeedEvidence(ha).classifications, {
  full_public_episode: 0, trailer: 4, paywalled: 0, unresolved: 0
});
assert.equal(classifyFeedEvidence(ha, { expectedChannelTitle: "I krig med PET" }), "wrong_feed");

const friis = parseRssEvidence(FRIIS_DIPLOMATPOST_RSS, { expectedChannelTitle: "Friis' diplomatpost" });
assert.equal(friis.itemCount, 3);
assert.equal(friis.sampleGuid, "52f9b062-feef-45b7-8555-b4f900ebb261");
assert.equal(summarizeFeedEvidence(friis).classifications.trailer, 3);

const emptyPetCandidate = parseRssEvidence(PET_EMPTY_CANDIDATE_RSS, { expectedChannelTitle: "I krig med PET" });
assert.equal(emptyPetCandidate.itemCount, 0);
assert.equal(classifyFeedEvidence(emptyPetCandidate, { expectedChannelTitle: "I krig med PET" }), "empty_feed");
assert.throws(() => parseRssEvidence(MALFORMED_RSS), /complete RSS XML document|malformed/u);
assert.throws(() => parseRssEvidence('<?xml version="1.0"?><rss><channel><title>Broken</channel></rss>'), /mismatched/u);

assert.equal(classifyRssItem({ title: "E6. En stat i staten – Teaser", guid: "g1", episodeType: "full", hasEnclosure: true }), "trailer");
assert.equal(classifyRssItem({ title: "Confirmed full item", guid: "g2", episodeType: "full", hasAudioEnclosure: true }), "full_public_episode");
assert.equal(classifyRssItem({ title: "Confirmed full item", guid: "g2", episodeType: "full", hasAudioEnclosure: true }, { access: "paid" }), "paywalled");
assert.equal(classifyRssItem({ title: "Unidentified item", guid: "", episodeType: "", hasAudioEnclosure: true }), "unresolved");
const sparseFeed = parseRssEvidence('<?xml version="1.0"?><rss version="2.0"><channel><title>Sparse</title><item><title>Undated entry</title><guid>stable-guid</guid></item></channel></rss>');
assert.equal(sparseFeed.items[0].publishedAt, "", "missing publication date stays empty");
assert.equal(sparseFeed.items[0].hasEnclosure, false, "missing image/audio metadata is not fabricated");
assert.equal(sparseFeed.items[0].classification, "unresolved");
assert.equal(classifyFeedEvidence(null), "unavailable", "missing source evidence fails closed");

const encodedText = parseRssEvidence('<?xml version="1.0"?><rss><channel><title>Literal &amp;lt;tag&amp;gt; &amp; &#38;</title><item><title><![CDATA[A &amp; B]]></title><guid>xml-entity-guid</guid></item></channel></rss>');
assert.equal(encodedText.channelTitle, "Literal &lt;tag&gt; & &", "XML entities decode once rather than recursively");
assert.equal(encodedText.items[0].title, "A &amp; B", "CDATA text is not entity-decoded");

const audioEnclosureFeed = parseRssEvidence('<?xml version="1.0"?><rss><channel><title>Audio</title><item><title>Full audio</title><guid>audio-guid</guid><itunes:episodeType>full</itunes:episodeType><enclosure url="https://cdn.example.test/episode.mp3" length="10" type="audio/mpeg"/></item></channel></rss>');
assert.equal(audioEnclosureFeed.items[0].hasAudioEnclosure, true);
assert.equal(audioEnclosureFeed.items[0].classification, "full_public_episode");
const imageEnclosureFeed = parseRssEvidence('<?xml version="1.0"?><rss><channel><title>Image</title><item><title>Not audio</title><guid>image-guid</guid><itunes:episodeType>full</itunes:episodeType><enclosure url="https://cdn.example.test/cover.jpg" length="10" type="image/jpeg"/></item></channel></rss>');
assert.equal(imageEnclosureFeed.items[0].hasEnclosure, true);
assert.equal(imageEnclosureFeed.items[0].hasAudioEnclosure, false);
assert.equal(imageEnclosureFeed.items[0].classification, "unresolved", "a non-audio enclosure cannot create a full episode classification");

const duplicateFeeds = validateFeedAssignments([
  { podcastId: "one", appleId: "111", feedUrl: "https://www.omnycontent.com/a/podcast.rss" },
  { podcastId: "two", appleId: "222", feedUrl: "https://www.omnycontent.com/a/podcast.rss" }
]);
assert.equal(duplicateFeeds.valid, false);
assert.equal(duplicateFeeds.duplicateFeeds.length, 1, "unrelated podcast identities cannot share a feed silently");
assert.equal(validateFeedAssignments([
  { podcastId: "huset færch sæson 1", appleId: "1700144386", sharedIdentity: "huset-faerch-seasons", feedUrl: "https://www.omnycontent.com/a/podcast.rss" },
  { podcastId: "huset færch sæson 2", appleId: "1700144386", sharedIdentity: "huset-faerch-seasons", feedUrl: "https://www.omnycontent.com/a/podcast.rss" }
]).valid, true, "two existing season identities may point to one exact Apple show");
assert.throws(() => validateFeedAssignments([{ feedUrl: "https://example.com/not-omny.rss" }]), /Untrusted RSS source URL/u);
assert.throws(() => validateSourceRegistry([...FRIHEDSBREVET_SOURCE_REGISTRY, {
  ...FRIHEDSBREVET_SOURCE_REGISTRY[0], podcastId: "wrong-id", catalogueId: "wrong-catalogue-id"
}]), /assigned to unrelated catalogue IDs/u);

const tokenLikeValue = [
  Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
  Buffer.from(JSON.stringify({ sub: "synthetic-test" })).toString("base64url"),
  "syntheticSignatureSegmentForTest"
].join(".");
const tokenLikeFeedUrl = `https://www.omnycontent.com/private/${tokenLikeValue}/podcast.rss`;
const sensitiveDuplicateFeeds = validateFeedAssignments([
  { podcastId: "private-one", appleId: "111", feedUrl: tokenLikeFeedUrl },
  { podcastId: "private-two", appleId: "222", feedUrl: tokenLikeFeedUrl }
]);
assert.equal(sensitiveDuplicateFeeds.duplicateFeeds[0].feedUrl, null);
assert.equal(sensitiveDuplicateFeeds.duplicateFeeds[0].feedUrlWithheld, true);
assert.equal(JSON.stringify(sensitiveDuplicateFeeds).includes(tokenLikeValue), false, "potential feed credentials never enter audit output");

const friMadsExpected = FRIHEDSBREVET_SOURCE_REGISTRY.find((entry) => entry.podcastId === "fri mads");
const friMadsEditorial = FRIHEDSBREVET_EDITORIAL_MASTER_SNAPSHOT.find((entry) => entry.podcastId === "fri mads");
const sensitiveCatalogueReport = auditFrihedsbrevetCatalogue({ rows: [{
  Titel: friMadsExpected.title,
  Udgiver: "Frihedsbrevet",
  "Podcast-ID": friMadsExpected.podcastId,
  catalogue_id: friMadsExpected.catalogueId,
  Link: friMadsEditorial.link,
  Feed: tokenLikeFeedUrl
}] }, { registry: [friMadsExpected], editorialSnapshot: [{ ...friMadsEditorial, feed: tokenLikeFeedUrl }] });
assert.equal(sensitiveCatalogueReport.records[0].feed, "");
assert.equal(sensitiveCatalogueReport.records[0].editorialMaster.feed, null);
assert.equal(sensitiveCatalogueReport.records[0].sensitiveUrlsWithheld, true);
assert.equal(JSON.stringify(sensitiveCatalogueReport).includes(tokenLikeValue), false, "catalogue output withholds token-like URLs");

const titleOnlySubstitute = {
  rows: [{ Titel: "Fri Mads", Udgiver: "Frihedsbrevet", "Podcast-ID": "new guessed id", catalogue_id: "new-uuid", Link: "https://frihedsbrevet.dk/nyhedsbrev/fri-mads/" }]
};
const exactIdentityAudit = auditFrihedsbrevetCatalogue(titleOnlySubstitute, {
  registry: [FRIHEDSBREVET_SOURCE_REGISTRY.find((entry) => entry.podcastId === "fri mads")],
  editorialSnapshot: FRIHEDSBREVET_EDITORIAL_MASTER_SNAPSHOT.filter((entry) => entry.podcastId === "fri mads")
});
assert.equal(exactIdentityAudit.matchedRows, 0, "same title never substitutes for an exact Podcast-ID");
assert.equal(exactIdentityAudit.records[0].identityStatus, "missing_catalogue_id");

assert.throws(() => auditFrihedsbrevetCatalogue({ rows: {} }), /actual \{ rows: \[\.\.\.\] \} structure/u);

let unavailableRequests = 0;
const unavailable = await verifyFrihedsbrevetSources({
  fetchImpl: async () => { unavailableRequests += 1; return new Response("blocked", { status: 503 }); },
  registry: [FRIHEDSBREVET_SOURCE_REGISTRY.find((entry) => entry.podcastId === "doctor no")]
});
assert.equal(unavailable.writesPerformed, false);
assert.equal(unavailable.supabaseCalls, 0);
assert.equal(unavailable.htmlRequests, 0);
assert.equal(unavailable.records[0].status, "unavailable");
assert.ok(unavailableRequests >= 1 && unavailableRequests <= 2, "failure handling keeps requests bounded");

const sensitiveSourceReport = await verifyFrihedsbrevetSources({
  fetchImpl: async () => { throw new Error(`blocked feed ${tokenLikeFeedUrl}`); },
  registry: [{
    podcastId: "private-source", title: "Private source", catalogueId: "catalogue-v1-private", access: "partial",
    appleId: "123", appleTitle: "Private source", artist: "Frihedsbrevet", candidateFeedUrl: tokenLikeFeedUrl,
    sourceStatus: "candidate"
  }]
});
assert.equal(sensitiveSourceReport.records[0].feedUrl, null);
assert.equal(sensitiveSourceReport.records[0].feedUrlWithheld, true);
assert.equal(JSON.stringify(sensitiveSourceReport).includes(tokenLikeValue), false, "live error output withholds token-like URLs");
console.log("Frihedsbrevet source audit tests passed (36 exact IDs, no writes, no fuzzy identity matching).");
