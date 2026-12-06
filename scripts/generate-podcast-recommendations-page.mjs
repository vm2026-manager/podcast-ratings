import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RECOMMENDATION_LINK_PODCAST_IDS, slugFromPodcastId } from "./generate-seo-podcast-pages.mjs";
import { validateCatalogue, validateSitemap } from "./seo-podcast-safety.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const landingRelative = "podcast-anbefalinger/index.html";
const landingCanonical = "https://podcastlisten.dk/podcast-anbefalinger/";
const groupIds = [
  ["genstart", "tiden"], ["danske drabssager", "afhørt"], ["bomben", "vanvittig verdenshistorie"],
  ["fantino og bonde", "mathias helts talkshow"], ["hva sa", "112 for knuste hjerter"],
  ["børsen brænder"], ["only in america"], ["transferguru", "kvart i bold"], ["jagten pa det evige liv"]
];
const flatIds = groupIds.flat();
const requiredInputs = [
  "data/podcasts.json", "data/podcast-cover-manifest.json", "scripts/seo-podcast-safety-baseline.json",
  "scripts/seo-podcast-safety-state.json", "sitemap.xml", "scripts/templates/podcast-anbefalinger.html", landingRelative
];

if (new Set(flatIds).size !== flatIds.length || JSON.stringify(flatIds) !== JSON.stringify(RECOMMENDATION_LINK_PODCAST_IDS)) {
  throw new Error("Recommendation selection/order differs from the reviewed permanent ID list");
}

const escapeHtml = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const pick = (row, keys) => {
  for (const key of keys) if (String(row?.[key] ?? "").trim()) return String(row[key]).trim();
  return "";
};

async function assertRegularFile(root, relative) {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/).some((part) => !part || part === "." || part === "..")) {
    throw new Error(`Unsafe file path: ${relative}`);
  }
  let current = root;
  const rootStat = await lstat(root);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) throw new Error(`Unsafe repository root: ${root}`);
  for (const [index, part] of relative.split("/").entries()) {
    current = path.join(current, part);
    const stat = await lstat(current);
    if (stat.isSymbolicLink() || (index === relative.split("/").length - 1 ? !stat.isFile() : !stat.isDirectory())) {
      throw new Error(`Unsafe file target: ${relative}`);
    }
  }
  return current;
}

function ratingText(row, id) {
  const raw = pick(row, ["Vuring (1-10)", "Vurdering (1-10)", "Vurdering"]);
  if (!raw) return "";
  const numeric = Number(raw.replace(",", "."));
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 10) throw new Error(`Invalid editorial rating for ${id}: ${raw}`);
  return raw.replace(".", ",");
}

function renderCard(row, coverPath, id) {
  const title = pick(row, ["Titel", "Title"]);
  const genre = pick(row, ["Genre"]);
  const description = pick(row, ["Kort beskrivelse"]);
  if (!title || !genre || !description) throw new Error(`Missing recommendation fields for ${id}`);
  const slug = slugFromPodcastId(id);
  const rating = ratingText(row, id);
  return `<article class="podcast-card" data-podcast-id="${escapeHtml(id)}">\n` +
    `          <div class="card-heading"><img class="cover" src="/${escapeHtml(coverPath)}" alt="Cover til ${escapeHtml(title)}" width="88" height="88" loading="lazy" decoding="async" /><div><h3 class="podcast-title"><a href="/podcast/${escapeHtml(slug)}/">${escapeHtml(title)}</a></h3><p class="genre">${escapeHtml(genre)}</p></div></div>\n` +
    `          <p class="description">${escapeHtml(description)}</p>\n` +
    (rating ? `          <p class="rating">Redaktionel vurdering: <strong>${escapeHtml(rating)} / 10</strong></p>\n` : "") +
    `          <a class="podcast-link" href="/?podcast=${encodeURIComponent(id)}">Se ${escapeHtml(title)} i Podcastlisten →</a>\n` +
    `        </article>`;
}

function assertRenderedPage(html, expectedIds, sitemapUrls) {
  if ([...html.matchAll(/<title>/g)].length !== 1 || [...html.matchAll(/<h1\b/g)].length !== 1 ||
      [...html.matchAll(/name="description"/g)].length !== 1 || [...html.matchAll(/rel="canonical"/g)].length !== 1) {
    throw new Error("Recommendation page SEO fields are missing or duplicated");
  }
  if (!html.includes(`<link rel="canonical" href="${landingCanonical}" />`) || !sitemapUrls.has(landingCanonical)) {
    throw new Error("Recommendation canonical conflicts with the sitemap");
  }
  const renderedIds = [...html.matchAll(/<article class="podcast-card" data-podcast-id="([^"]+)">/g)].map((match) => match[1]);
  if (JSON.stringify(renderedIds) !== JSON.stringify(expectedIds)) throw new Error("Generated recommendation selection/order is invalid");
  const cardBlock = html.match(/<section class="genre-section"[\s\S]*?<\/main>/)?.[0] ?? "";
  for (const card of cardBlock.matchAll(/<article class="podcast-card"[\s\S]*?<\/article>/g)) {
    const links = [...card[0].matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
    const paths = [...card[0].matchAll(/src="([^"]+)"/g)].map((match) => match[1]);
    if (links.length !== 2 || links.some((href) => !href.startsWith("/podcast/") && !href.startsWith("/?podcast=")) ||
        paths.length !== 1 || !paths[0].startsWith("/data/covers/480/")) throw new Error("Unsafe recommendation card URL or cover");
  }
  if (/<script\b|javascript:|https?:\/\//i.test(cardBlock)) throw new Error("Unexpected script or external URL in recommendation cards");
}

export async function buildRecommendationPage(root = repoRoot) {
  const snapshots = new Map();
  for (const relative of requiredInputs) {
    const target = await assertRegularFile(root, relative);
    snapshots.set(relative, await readFile(target, "utf8"));
  }
  const source = JSON.parse(snapshots.get("data/podcasts.json"));
  const baseline = JSON.parse(snapshots.get("scripts/seo-podcast-safety-baseline.json"));
  const state = JSON.parse(snapshots.get("scripts/seo-podcast-safety-state.json"));
  const manifest = JSON.parse(snapshots.get("data/podcast-cover-manifest.json"));
  validateCatalogue(source, baseline, slugFromPodcastId);
  validateCatalogue(source, state, slugFromPodcastId);
  const sitemapUrls = validateSitemap(snapshots.get("sitemap.xml"), {
    requiredUrls: [...baseline.sitemapUrls, ...state.sitemapUrls],
    minimumUrls: Math.max(baseline.sitemapUrls.length, state.sitemapUrls.length)
  });
  const byId = new Map();
  for (const row of source.rows) {
    const id = row?.["Podcast-ID"];
    if (typeof id !== "string") continue;
    const key = id.toLowerCase();
    byId.set(key, [...(byId.get(key) ?? []), row]);
  }
  const covers = manifest.podcasts;
  if (!Array.isArray(covers)) throw new Error("Invalid cover manifest");
  const cardsById = new Map();
  for (const id of flatIds) {
    const matches = byId.get(id.toLowerCase()) ?? [];
    if (matches.length !== 1 || matches[0]["Podcast-ID"] !== id) throw new Error(`Selected Podcast-ID must resolve uniquely and exactly: ${id}`);
    const podcastPage = baseline.podcasts.find((item) => item.id === id);
    if (!podcastPage || podcastPage.slug !== slugFromPodcastId(id) ||
        podcastPage.canonical !== `https://podcastlisten.dk/podcast/${podcastPage.slug}/` ||
        !sitemapUrls.has(podcastPage.canonical)) {
      throw new Error(`Selected podcast canonical is not present unchanged in SEO records and sitemap: ${id}`);
    }
    const row = matches[0];
    const coverMatches = covers.filter((item) => item.appPodcastKey?.toLowerCase() === id.toLowerCase() &&
      item.title === pick(row, ["Titel", "Title"]) && (item.originalImageUrl === pick(row, ["Billedlink", "Billedefil", "Billede", "Cover", "Image"]) || item.manualOverride === true));
    const coverPath = coverMatches[0]?.variants?.["480"]?.path;
    if (coverMatches.length !== 1 || typeof coverPath !== "string" || !/^data\/covers\/480\/[A-Za-z0-9._-]+\.webp$/.test(coverPath)) {
      throw new Error(`Selected podcast lacks one verified local 480 cover: ${id}`);
    }
    await assertRegularFile(root, coverPath);
    cardsById.set(id, renderCard(matches[0], coverPath, id));
  }
  let output = snapshots.get("scripts/templates/podcast-anbefalinger.html");
  for (const [index, ids] of groupIds.entries()) {
    const marker = `{{RECOMMENDATION_CARDS_${index}}}`;
    if (output.split(marker).length !== 2) throw new Error(`Expected exactly one template marker: ${marker}`);
    output = output.replace(marker, ids.map((id) => cardsById.get(id)).join("\n        "));
  }
  if (/\{\{RECOMMENDATION_CARDS_\d+\}\}/.test(output)) throw new Error("Template contains unfilled recommendation placeholders");
  assertRenderedPage(output, flatIds, sitemapUrls);
  for (const [relative, before] of snapshots) {
    const current = await readFile(await assertRegularFile(root, relative), "utf8");
    if (current !== before) throw new Error(`Input changed during generation: ${relative}`);
  }
  return { output, snapshots, selectedIds: flatIds };
}

export async function generateRecommendationPage({ root = repoRoot, write = false, renameFile = rename } = {}) {
  const { output, snapshots, selectedIds } = await buildRecommendationPage(root);
  const original = snapshots.get(landingRelative);
  if (!write) return { changed: original !== output, selectedIds, bytes: Buffer.byteLength(output), output };
  if (original === output) return { changed: false, selectedIds, bytes: Buffer.byteLength(output) };
  const lock = path.join(tmpdir(), `podcastlisten-recommendations-${createHash("sha256").update(path.resolve(root)).digest("hex")}.lock`);
  await mkdir(lock);
  let keepRecovery = false;
  try {
    const stage = await mkdtemp(path.join(lock, "stage-"));
    const staged = path.join(stage, "index.html");
    const backup = path.join(stage, "index.backup.html");
    await writeFile(staged, output, { flag: "wx" });
    await writeFile(backup, original, { flag: "wx" });
    if (await readFile(staged, "utf8") !== output || await readFile(backup, "utf8") !== original) throw new Error("Staging verification failed");
    for (const [relative, before] of snapshots) {
      const current = await readFile(await assertRegularFile(root, relative), "utf8");
      if (current !== before) throw new Error(`File changed before publication: ${relative}`);
    }
    const target = await assertRegularFile(root, landingRelative);
    const temporary = path.join(path.dirname(target), `.recommendations-${randomUUID()}.tmp`);
    await writeFile(temporary, output, { flag: "wx" });
    try {
      await renameFile(temporary, target);
    } catch (error) {
      await unlink(temporary).catch(() => {});
      if (await readFile(target, "utf8") !== original) {
        try { await rename(backup, target); }
        catch (rollbackError) {
          keepRecovery = true;
          throw new AggregateError([error, rollbackError], `Publication and rollback failed; backup retained at ${backup}`);
        }
      }
      throw error;
    }
    return { changed: true, selectedIds, bytes: Buffer.byteLength(output) };
  } finally {
    if (!keepRecovery) await rm(lock, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes("--write");
  const unknown = process.argv.slice(2).filter((arg) => arg !== "--write");
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(" ")}`);
  const result = await generateRecommendationPage({ write });
  console.log(`${result.changed ? "Would update" : "Already current"}: ${landingRelative}`);
  console.log(`Validated ${result.selectedIds.length} fixed Podcast-ID values (${result.bytes} bytes).${write ? "" : " Dry-run only; use --write to publish locally."}`);
}
