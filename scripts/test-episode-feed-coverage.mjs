import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { checkEpisodeFeedCoverage } from "./monitor-episode-feed-coverage.mjs";
import { APPROVED_SHEET_FEED_BASELINE } from "../supabase/functions/import-podcast-episodes/sheet-feed-approval-baseline.ts";
import { FEED_CONFIGS } from "../supabase/functions/import-podcast-episodes/feed-config.ts";

const row = (id, feed, title = id) => ({ "Podcast-ID": id, Titel: title, Feed: feed });
const podimoUrl = "https://open.podimo.com/podcast/0db490b8-907e-4f35-bd48-60eae9f8805b";
const podimo = {
  podcast_key: "smat brændbart", source: "podimo_smat_braendbart",
  format: "podimo_graphql", feed_url: "https://graphql.podimo.com/graphql",
  podcast_id: "0db490b8-907e-4f35-bd48-60eae9f8805b"
};
const catalogue = { rows: [
  row("smat brændbart", podimoUrl),
  row("another podimo", "https://open.podimo.com/podcast/a0b490b8-907e-4f35-bd48-60eae9f8805b"),
  row("ordinary rss", "https://example.test/rss.xml"),
  row("apple only", "apple:1896920078"),
  row("non feed", ""),
  { Titel: "Missing ID", Feed: "https://example.test/other.xml" }
]};
const check = checkEpisodeFeedCoverage(catalogue, { podimo_smat_braendbart: podimo });
assert.equal(check.catalogue_rows, 6);
assert.equal(check.catalogue_rows_with_feed, 5);
assert.equal(check.findings.length, 4);
assert.deepEqual(new Set(check.findings.map(x => x.cause)),
  new Set(["podimo_adapter_review_required", "missing_or_disabled_import_adapter", "missing_podcast_id"]));
assert.equal(check.findings.find(x => x.podcast_key === "another podimo")?.cause,
  "podimo_adapter_review_required");
assert.equal(check.findings.find(x => x.podcast_key === "ordinary rss")?.cause, "missing_or_disabled_import_adapter",
  "new RSS metadata remains inactive until code explicitly approves it");
const newRssFinding = check.findings.find(x => x.podcast_key === "ordinary rss");
assert.equal(newRssFinding?.feed_url, "https://example.test/rss.xml");
assert.equal(newRssFinding?.source, "sheet_ordinary_rss_rss");
assert.equal(newRssFinding?.blocking, "explicit_activation_required");
assert.equal(newRssFinding?.required_approval, "automatic_source_verification_pending",
  "new ordinary RSS is evaluated automatically; only failed evidence needs review");
const sourceReview = checkEpisodeFeedCoverage({ rows: [{
  ...row("network-error", "https://example.test/rss.xml"),
  episodeFeedVerification: { version: 1, status: "review_required", feed_url: "https://example.test/rss.xml", reason: "dns_lookup_failed" }
}] }).findings[0];
assert.equal(sourceReview.blocking, "source_verification_dns_lookup_failed");
assert.equal(sourceReview.required_approval, "automatic_retry_after_24_hours_no_manual_approval");
const identityReview = checkEpisodeFeedCoverage({ rows: [{
  ...row("false-channel", "https://example.test/rss.xml"),
  episodeFeedVerification: { version: 1, status: "review_required", feed_url: "https://example.test/rss.xml", reason: "rss_publisher_mismatch" }
}] }).findings[0];
assert.equal(identityReview.required_approval, "human_source_identity_review_required");
const coverageWorkflow = await readFile(new URL("../.github/workflows/episode-feed-coverage.yml", import.meta.url), "utf8");
for (const marker of ["--verify-active-sources", "source: ", "feed: ", "blocking: ", "required approval: "]) {
  assert.ok(coverageWorkflow.includes(marker), "the deduplicated #288 workflow reports " + marker.trim());
}
const newPodimoFinding = check.findings.find(x => x.podcast_key === "another podimo");
assert.equal(newPodimoFinding?.feed_url, "https://open.podimo.com/podcast/a0b490b8-907e-4f35-bd48-60eae9f8805b");
assert.equal(newPodimoFinding?.podimo_show_id, "a0b490b8-907e-4f35-bd48-60eae9f8805b");
assert.equal(newPodimoFinding?.blocking, "podimo_adapter_review_required");
assert.ok(!check.findings.some(x => x.podcast_key === "smat brændbart"), "matching Podimo show is covered");
const [approvedId, approvedFeed] = APPROVED_SHEET_FEED_BASELINE[0];
const approvedCoverage = checkEpisodeFeedCoverage({ rows: [row(approvedId, approvedFeed)] });
assert.equal(approvedCoverage.findings.length, 0, "an existing approved feed remains covered");
assert.equal(APPROVED_SHEET_FEED_BASELINE.find(([id]) => id === "hvid røg")?.[1],
  "https://omny.fm/shows/hvid-rog/playlists/podcast.rss",
  "Hvid Røg is pinned to the verified official Omny RSS feed, not its HTML show page");
assert.equal(APPROVED_SHEET_FEED_BASELINE.find(([id]) => id === "skønlitteratur")?.[1],
  "https://api.dr.dk/podcasts/v1/feeds/skoenlitteratur-pa-p1.xml?format=podcast&limit=100",
  "Skønlitteratur is pinned to the verified official DR feed rather than its retired URL");
assert.equal(APPROVED_SHEET_FEED_BASELINE.find(([id]) => id === "verdens bedste film")?.[1],
  "https://api.dr.dk/podcasts/v1/feeds/verdens-bedste-film-radio.xml?format=podcast",
  "Verdens bedste film is pinned to the verified official DR feed rather than its retired URL");
assert.equal(APPROVED_SHEET_FEED_BASELINE.find(([id]) => id === "torsdagskoncerten")?.[1],
  "https://www.dr.dk/lyd/p2/torsdagskoncerten-4012849570000",
  "Torsdagskoncerten is pinned to its verified official DR Lyd programme page");
assert.equal(FEED_CONFIGS.torsdagskoncerten.format, "dr_lyd_next_data",
  "Torsdagskoncerten uses the existing DR Lyd importer rather than an empty RSS feed");
const mismatch = checkEpisodeFeedCoverage({ rows: [row("smat brændbart", 
  "https://open.podimo.com/podcast/ffffffff-ffff-ffff-ffff-ffffffffffff")] },
  { podimo_smat_braendbart: podimo });
assert.equal(mismatch.findings[0].cause, "podimo_show_id_mismatch");
const malformedPodimo = checkEpisodeFeedCoverage({ rows: [row("unverified",
  "https://open.podimo.com/podcast/0db490b8-907e-4f35-bd48-60eae9f8805b?redirect=rss")] }, {});
assert.equal(malformedPodimo.findings[0].cause, "missing_or_disabled_import_adapter");
const disabled = checkEpisodeFeedCoverage({ rows: [row("archived", "https://example.test/feed.xml")] },
  { old: { podcast_key: "archived", source: "old", feed_url: "https://example.test/feed.xml", enabled: false } });
assert.equal(disabled.findings[0].cause, "missing_or_disabled_import_adapter");
const alternate = checkEpisodeFeedCoverage({ rows: [row("smat brændbart", podimoUrl)] },
  { alternative: { podcast_key: "smat brændbart", source: "rss_alternative", feed_url: "https://example.test/working.rss", format: "rss" } });
assert.equal(alternate.findings[0].cause, "podimo_adapter_review_required",
  "an unrelated RSS adapter cannot satisfy a Podimo show-link row");
assert.equal(FEED_CONFIGS.se_og_hor_lige_her.expected_rss_self_url, FEED_CONFIGS.se_og_hor_lige_her.feed_url,
  "the Spreaker adapter is pinned to its stable RSS self URL");
assert.ok(FEED_CONFIGS.se_og_hor_lige_her.expected_external_guid_prefix,
  "the Spreaker adapter retains its episode GUID namespace pin");
const exactRssOverride = checkEpisodeFeedCoverage({ rows: [row("se og hor lige her", "https://open.podimo.com/podcast/447e8b97-c168-4016-8e0d-70cfa0bc4e32")] });
assert.ok(!exactRssOverride.findings.some(x => x.podcast_key === "se og hor lige her"),
  "the exact reviewed Spreaker source supersedes this stale Podimo feed locator");
const wrongSheetShow = checkEpisodeFeedCoverage({ rows: [row("se og hor lige her", "https://open.podimo.com/podcast/0db490b8-907e-4f35-bd48-60eae9f8805b")] });
assert.ok(wrongSheetShow.findings.some(x => x.cause === "podimo_show_id_mismatch"));
const unpinnedRssOverride = checkEpisodeFeedCoverage({ rows: [row("unverified", "https://open.podimo.com/podcast/0db490b8-907e-4f35-bd48-60eae9f8805b")] },
  { alternative: { podcast_key: "unverified", source: "rss_alternative", feed_url: "https://example.test/working.rss", format: "rss", supersedes_sheet_feed: true } });
assert.equal(unpinnedRssOverride.findings[0].cause, "podimo_adapter_review_required",
  "an override without exact show and GUID identity pins cannot suppress Podimo review");
console.log("Offline episode-feed adapter coverage regression: PASS");
