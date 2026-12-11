import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../.github/workflows/pages-deploy.yml", import.meta.url), "utf8");

assert.match(
  workflow,
  /uses: actions\/deploy-pages@v5\s+with:\s+timeout: 1800000/u,
  "Pages deployment must allow 30 minutes for the full image catalogue to sync"
);

console.log("Pages deployment timeout covers full catalogue syncs.");
