import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(
  new URL("../.github/workflows/sync-sheet-data.yml", import.meta.url),
  "utf8"
);

assert.match(workflow, /token: \$\{\{ secrets\.CATALOGUE_SYNC_PR_TOKEN \}\}/u);
assert.doesNotMatch(workflow, /CATALOGUE_SYNC_PR_TOKEN \|\| github\.token/u);
assert.match(workflow, /Refusing to create a catalogue PR without its real pull_request checks/u);
assert.match(workflow, /CATALOGUE_SYNC_PR_TOKEN is invalid, expired/u);
assert.match(workflow, /event=pull_request&head_sha=\$\{HEAD_SHA\}/u);
assert.match(workflow, /select\(\.head_sha == \$sha\)/u);
assert.match(workflow, /if \[ "\$conclusion" != "success" \]/u);
assert.doesNotMatch(workflow, /gh workflow run critical-regression-gate/u);
assert.match(workflow, /Enable automatic merge after required checks[\s\S]*?GH_TOKEN: \$\{\{ secrets\.CATALOGUE_SYNC_PR_TOKEN \}\}/u);
assert.doesNotMatch(workflow, /Enable automatic merge after required checks[\s\S]*?GH_TOKEN: \$\{\{ github\.token \}\}/u);
assert.match(workflow, /gh pr merge --auto --merge --match-head-commit "\$HEAD_SHA"/u);
assert.match(workflow, /if: steps\.required-gate\.outcome == 'success'/u);
assert.match(workflow, /data\/podcasts\.json data\/featured-reviews\.json data\/explore-clusters\.json/u);
assert.match(workflow, /data\/covers\//u);
assert.match(workflow, /steps\.catalogue\.outputs\.podcasts_changed == 'true'/u);
const intakeStep = workflow.indexOf("Validate incomplete catalogue intake");
const identityGateStep = workflow.indexOf("Hard podcast identity integrity gate");
assert(intakeStep >= 0 && intakeStep < identityGateStep, "incomplete intake is validated before the unchanged hard identity gate");
assert.match(workflow, /catalogue-intake-candidates\.json/u);
assert.match(workflow, /cron: "7,30 \* \* \* \*"/u, "catalogue sync retains two runs per hour, with Fri source discovery at minute 30");
assert.doesNotMatch(workflow, /cron:\s*["']\*\/[0-9]+/u, "intake validation adds no higher-frequency schedule");
assert.doesNotMatch(workflow, /add-paths:[\s\S]*catalogue-intake-candidates\.json/u, "intake reports are not promoted into the catalogue PR");
assert.match(workflow, /Catalogue sync blocked: unattended publication/u);
assert.match(workflow, /existing\) await github\.rest\.issues\.update/u);
assert.match(workflow, /assignees: \[context\.repo\.owner\]/u);
assert.match(workflow, /core\.setFailed\("Catalogue publication blocked/u);

console.log("Catalogue sync workflow security and publication contract passed.");
