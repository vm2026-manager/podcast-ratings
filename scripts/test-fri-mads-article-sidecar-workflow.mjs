import { latestCrawlSlot, archiveCursor } from "./frihedsbrevet-crawl.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [coverageWorkflow, syncWorkflow, gateWorkflow] = await Promise.all([
  readFile(new URL("../.github/workflows/episode-feed-coverage.yml", import.meta.url), "utf8"),
  readFile(new URL("../.github/workflows/sync-sheet-data.yml", import.meta.url), "utf8"),
  readFile(new URL("../.github/workflows/critical-regression-gate.yml", import.meta.url), "utf8")
]);

assert.equal((coverageWorkflow.match(/cron:/gu) || []).length, 1,
  "episode coverage retains one UTC schedule with its Copenhagen-local gate");
assert.match(coverageWorkflow, /cron:\s*"30 3,4,9,10,15,16 \* \* \*"/u,
  "read-only episode coverage follows the three Copenhagen-local windows in CET and CEST");
assert.match(coverageWorkflow, /schedule_gate:[\s\S]*?TZ=Europe\/Copenhagen date \+'%H:%M'[\s\S]*?05:3\*\|05:4\*\|05:5\*\|11:3\*\|11:4\*\|11:5\*\|17:3\*\|17:4\*\|17:5\*/u,
  "the light gate selects only the three Copenhagen Fri windows");
assert.match(coverageWorkflow, /coverage:\s*\n\s+needs:\s+schedule_gate\s*\n\s+if:\s+github\.event_name != 'schedule' \|\| needs\.schedule_gate\.outputs\.proceed == 'true'/u,
  "only the three local schedule windows start full read-only coverage");
assert.doesNotMatch(coverageWorkflow, /Discover current Fri Mads overview|Create or update the bounded Fri Mads metadata PR|peter-evans\/create-pull-request/u,
  "coverage monitoring does not run a competing Fri Mads publisher");

assert.match(syncWorkflow, /cron:\s*"7,30 \* \* \* \*"/u,
  "the existing catalogue workflow keeps its cadence while moving the second run to the shared half-hour mark");
const archive = JSON.parse(await readFile(new URL("../data/fri-mads-articles.json", import.meta.url), "utf8"));
assert.equal(archiveCursor(archive), archive.items[0].releaseNumber);
assert.throws(() => archiveCursor({ ...archive, items: archive.items.slice(0, 1).concat(archive.items.slice(2)) }));
for (const [timestamp, expected] of [
  ["2026-12-14T04:29Z", "2026-12-13-1730"],
  ["2026-12-14T04:30Z", "2026-12-14-0530"],
  ["2026-12-14T09:57Z", "2026-12-14-0530"],
  ["2026-12-14T10:30Z", "2026-12-14-1130"],
  ["2026-12-14T16:30Z", "2026-12-14-1730"],
  ["2026-12-14T19:07Z", "2026-12-14-1730"],
  ["2026-07-14T03:30Z", "2026-07-14-0530"],
  ["2026-03-29T01:15Z", "2026-03-28-1730"],
  ["2026-10-25T01:15Z", "2026-10-24-1730"]
]) assert.equal(latestCrawlSlot(new Date(timestamp)), expected, timestamp);
assert.ok(syncWorkflow.includes("key: frihedsbrevet-v1-${{ steps.fri.outputs.slot }}"));
assert.ok(syncWorkflow.includes('node scripts/frihedsbrevet-crawl.mjs >> "$GITHUB_OUTPUT"'));
assert.ok(syncWorkflow.includes('FRI_MADS_CURSOR: ${{ steps.fri.outputs.cursor }}'));
assert.ok(syncWorkflow.includes('--after-number "$FRI_MADS_CURSOR"'));
assert.equal(syncWorkflow.split("if: github.event_name != 'schedule' || steps.fri-cache.outputs.cache-hit != 'true'").length, 3,
  "both crawlers retry a missing slot and manual runs bypass the cache");
assert.ok(syncWorkflow.indexOf('touch "$RUNNER_TEMP/frihedsbrevet-completed"') > syncWorkflow.indexOf("node scripts/update-fri-mads-article-sidecar.mjs"));
assert.match(syncWorkflow, /Discover Fri Mads in the shared Frihedsbrevet crawl windows[\s\S]*?node scripts\/discover-fri-mads-releases\.mjs --dry-run --report-file[\s\S]*?node scripts\/update-fri-mads-article-sidecar\.mjs --report-file/u,
  "Fri Mads discovery and newsletter/podcast sidecars share the same workflow run");
assert.match(syncWorkflow, /git diff --quiet --[^\n]*data\/fri-mads-articles\.json/u,
  "a new Fri Mads release participates in change detection");
assert.match(syncWorkflow, /add-paths:[\s\S]*?data\/fri-mads-articles\.json/u,
  "the trusted catalogue PR can stage the Fri Mads sidecar with the other Fri sidecars");
assert.match(syncWorkflow, /CATALOGUE_SYNC_PR_TOKEN/u,
  "unattended publication uses the repository's existing trusted token");
assert.match(syncWorkflow, /uses:\s+peter-evans\/create-pull-request@v7/u,
  "sidecar changes go through the trusted pull-request action");
assert.match(syncWorkflow, /event=pull_request&head_sha=\$\{HEAD_SHA\}/u,
  "the real pull_request check is queried by the exact PR head SHA");
assert.match(syncWorkflow, /gh pr merge --auto --merge --match-head-commit "\$HEAD_SHA"/u,
  "auto-merge is pinned to the exact SHA whose required gate passed");
assert.doesNotMatch(syncWorkflow, /git push\s+origin\s+main/iu,
  "the workflow never writes directly to main");

const gateIndex = gateWorkflow.indexOf("node scripts/critical-regression-gate.mjs");
const previewIndex = gateWorkflow.indexOf("node scripts/test-fri-mads-article-preview.mjs");
assert.ok(gateIndex >= 0 && previewIndex > gateIndex,
  "the browser preview test runs after the cold-search gate and cannot prewarm that measurement");
assert.match(gateWorkflow, /node scripts\/test-fri-mads-article-sidecar\.mjs/u);
assert.match(gateWorkflow, /node scripts\/test-fri-mads-article-sidecar-workflow\.mjs/u);

console.log("Fri Mads shared schedule and trusted sidecar publication tests passed.");
