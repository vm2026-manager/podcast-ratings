import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateRecommendationPage } from "./generate-podcast-recommendations-page.mjs";

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const selected = ["genstart", "tiden", "danske drabssager", "afhørt", "bomben", "vanvittig verdenshistorie", "fantino og bonde", "mathias helts talkshow", "hva sa", "112 for knuste hjerter", "børsen brænder", "only in america", "transferguru", "kvart i bold", "jagten pa det evige liv"];
const inputs = ["data/podcasts.json", "data/podcast-cover-manifest.json", "scripts/seo-podcast-safety-baseline.json", "scripts/seo-podcast-safety-state.json", "sitemap.xml", "scripts/templates/podcast-anbefalinger.html", "podcast-anbefalinger/index.html"];
const tempRoots = [];

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "podcast-recommendations-test-"));
  tempRoots.push(root);
  for (const relative of inputs) {
    const destination = path.join(root, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(path.join(sourceRoot, relative), destination);
  }
  const manifest = JSON.parse(await readFile(path.join(root, "data/podcast-cover-manifest.json"), "utf8"));
  for (const id of selected) {
    const entry = manifest.podcasts.find((item) => item.appPodcastKey.toLowerCase() === id.toLowerCase());
    const cover = entry.variants["480"].path;
    const destination = path.join(root, cover);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(path.join(sourceRoot, cover), destination);
  }
  return root;
}

async function readJson(root, relative) {
  return JSON.parse(await readFile(path.join(root, relative), "utf8"));
}

try {
  const dryRoot = await fixture();
  const before = await readFile(path.join(dryRoot, "podcast-anbefalinger/index.html"), "utf8");
  const dryRun = await generateRecommendationPage({ root: dryRoot });
  assert.equal(dryRun.changed, before !== dryRun.output);
  assert.deepEqual(dryRun.selectedIds, selected);
  assert.equal(await readFile(path.join(dryRoot, "podcast-anbefalinger/index.html"), "utf8"), before, "dry-run never writes the target");

  const writeRoot = await fixture();
  const writeCatalogue = await readJson(writeRoot, "data/podcasts.json");
  writeCatalogue.rows.find((row) => row["Podcast-ID"] === "genstart")["Kort beskrivelse"] += " Testændring.";
  await writeFile(path.join(writeRoot, "data/podcasts.json"), JSON.stringify(writeCatalogue));
  const untouched = new Map();
  for (const relative of inputs.filter((item) => item !== "podcast-anbefalinger/index.html")) untouched.set(relative, await readFile(path.join(writeRoot, relative), "utf8"));
  const written = await generateRecommendationPage({ root: writeRoot, write: true });
  assert.equal(written.changed, true);
  const generated = await readFile(path.join(writeRoot, "podcast-anbefalinger/index.html"), "utf8");
  assert.deepEqual([...generated.matchAll(/<article class="podcast-card" data-podcast-id="([^"]+)">/g)].map((match) => match[1]), selected);
  for (const [relative, content] of untouched) assert.equal(await readFile(path.join(writeRoot, relative), "utf8"), content, `${relative} stays unchanged`);
  assert.equal((await generateRecommendationPage({ root: writeRoot })).changed, false, "the generator is idempotent");

  const escapingRoot = await fixture();
  const catalogue = await readJson(escapingRoot, "data/podcasts.json");
  const genstart = catalogue.rows.find((row) => row["Podcast-ID"] === "genstart");
  genstart.Titel = `Genstart <img src=x onerror="alert(1)">&`;
  genstart["Kort beskrivelse"] = `Safe & sound <script>alert('x')</script>`;
  await writeFile(path.join(escapingRoot, "data/podcasts.json"), JSON.stringify(catalogue));
  const escapingManifest = await readJson(escapingRoot, "data/podcast-cover-manifest.json");
  escapingManifest.podcasts.find((entry) => entry.appPodcastKey.toLowerCase() === "genstart").title = genstart.Titel;
  await writeFile(path.join(escapingRoot, "data/podcast-cover-manifest.json"), JSON.stringify(escapingManifest));
  const escaped = (await generateRecommendationPage({ root: escapingRoot })).output;
  assert(escaped.includes("Genstart &lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;"));
  assert(escaped.includes("Safe &amp; sound &lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;"));
  assert.doesNotMatch(escaped, /<script>alert\('x'\)<\/script>/);

  for (const [name, mutate, pattern] of [
    ["missing selected ID", (data) => { data.rows = data.rows.filter((row) => row["Podcast-ID"] !== "genstart"); data.count -= 1; }, /Podcast-ID|count/i],
    ["duplicate selected ID", (data) => { data.rows.push({ ...data.rows.find((row) => row["Podcast-ID"] === "genstart") }); data.count += 1; }, /Duplicate Podcast-ID/],
    ["invalid score", (data) => { data.rows.find((row) => row["Podcast-ID"] === "genstart")["Vuring (1-10)"] = "11"; }, /Invalid editorial rating/]
  ]) {
    const root = await fixture();
    const original = await readFile(path.join(root, "podcast-anbefalinger/index.html"), "utf8");
    const data = await readJson(root, "data/podcasts.json");
    mutate(data);
    await writeFile(path.join(root, "data/podcasts.json"), JSON.stringify(data));
    await assert.rejects(generateRecommendationPage({ root, write: true }), pattern, name);
    assert.equal(await readFile(path.join(root, "podcast-anbefalinger/index.html"), "utf8"), original, `${name} preserves the published page`);
  }

  const canonicalRoot = await fixture();
  const sitemapPath = path.join(canonicalRoot, "sitemap.xml");
  const sitemap = await readFile(sitemapPath, "utf8");
  await writeFile(sitemapPath, sitemap.replace("https://podcastlisten.dk/podcast/genstart/", "https://podcastlisten.dk/podcast/genstart-ambiguous/"));
  await assert.rejects(generateRecommendationPage({ root: canonicalRoot }), /sitemap|canonical|URL/i);

  const interruptedRoot = await fixture();
  const interruptedPage = path.join(interruptedRoot, "podcast-anbefalinger/index.html");
  const interruptedOriginal = `${await readFile(interruptedPage, "utf8")}\n`;
  await writeFile(interruptedPage, interruptedOriginal);
  await assert.rejects(generateRecommendationPage({ root: interruptedRoot, write: true, renameFile: async () => { throw new Error("simulated interrupted publication"); } }), /simulated interrupted publication/);
  assert.equal(await readFile(interruptedPage, "utf8"), interruptedOriginal, "failed publication keeps original HTML");

  console.log("PASS: recommendation generator dry-run, fixed selection, isolated write, idempotency, escaping, fail-closed data and canonical validation, and interrupted publication");
} finally {
  for (const root of tempRoots) await rm(root, { recursive: true, force: true });
}
