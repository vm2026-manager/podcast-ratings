import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prepareSeoPlan, publishSeoPlan, validateCatalogue, validateSitemap } from "./seo-podcast-safety.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TRUE_CRIME_CANONICAL = "https://podcastlisten.dk/genre/true-crime/";

export const EXISTING_PILOT_PODCAST_IDS = [
  "mørkeland", "genstart", "millionærklubben", "sagen genabnet",
  "borgerlig tabloid", "det vi taler om", "langt fra løgnen", "mads og a holdet",
  "vanvittig verdenshistorie", "afhørt",
  "fantino og bonde", "danske drabssager", "only in america", "dkpol",
  "børsen morgenbriefing", "jagten pa det evige liv", "sig det løgn", "frontlinjen",
  "børsen brænder", "hva sa", "112 for knuste hjerter", "aftalt spil",
  "transferguru", "grebet af gvfb", "opskriften pa kærlighed", "bomben",
  "mathias helts talkshow", "tiden", "nationens mareridt", "kvart i bold"
];

export const ADDITIONAL_PILOT_PODCAST_IDS = [
  "kapret", "operation pellegrino", "fire patroner pa lommen", "den forunderlige dr kavousi",
  "kvinden med den tunge kuffert det sidste kapitel", "menneskedyret", "mors afskedsbrev",
  "robert og thetanerne", "tsunamien i 2004", "agent storm", "marathonmanden",
  "hammer og bruchmann", "krigen pa isen", "kvinden pa første", "bedraget", "falske minder",
  "huset færch sæson 1", "hvem er phlake", "den korte podcast", "ringbindsattentatet",
  "i skyggen af den gule trøje", "barn med den forkerte sæson 1", "general butt naked",
  "detektor", "24 spørgsmal til professoren", "boraghi og pengedoktoren", "store penge",
  "dato", "peter og profeterne", "brinkmanns briks"
];

export const PILOT_PODCAST_IDS = [...EXISTING_PILOT_PODCAST_IDS, ...ADDITIONAL_PILOT_PODCAST_IDS];

export const RECOMMENDATION_LINK_PODCAST_IDS = [
  "genstart", "tiden", "danske drabssager", "afhørt", "bomben",
  "vanvittig verdenshistorie", "fantino og bonde", "mathias helts talkshow", "hva sa",
  "112 for knuste hjerter", "børsen brænder", "only in america", "transferguru",
  "kvart i bold", "jagten pa det evige liv"
];
const recommendationLinkPodcastIds = new Set(RECOMMENDATION_LINK_PODCAST_IDS);

export function slugFromPodcastId(id) {
  return String(id ?? "").trim().toLowerCase()
    .replace(/'/g, "")
    .replace(/æ/g, "ae").replace(/ø/g, "oe").replace(/å/g, "aa")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function stableImageUrl(value) {
  try {
    const url = new URL(String(value ?? "").trim());
    return url.protocol === "https:" ? url.href : "";
  } catch { return ""; }
}

function pick(row, keys) {
  for (const key of keys) if (String(row?.[key] ?? "").trim()) return String(row[key]).trim();
  return "";
}

export function resolvePilotPodcasts(rows) {
  const byId = new Map();
  for (const row of rows || []) {
    const id = String(row?.["Podcast-ID"] ?? "").trim();
    if (!id) continue;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(row);
  }
  const resolved = PILOT_PODCAST_IDS.map((id) => {
    const matches = byId.get(id) || [];
    if (matches.length !== 1) throw new Error(`Pilot Podcast-ID must resolve uniquely: ${id} (${matches.length} matches)`);
    return matches[0];
  });
  assertUniqueSlugs(resolved);
  return resolved;
}

export function assertUniqueSlugs(rows) {
  const seen = new Set();
  for (const row of rows || []) {
    const slug = slugFromPodcastId(row["Podcast-ID"]);
    if (!slug || seen.has(slug)) throw new Error(`Pilot slug collision: ${slug || "(empty)"}`);
    seen.add(slug);
  }
}

export function pageData(row) {
  const id = String(row["Podcast-ID"]).trim();
  const title = pick(row, ["Titel", "Title"]);
  const slug = slugFromPodcastId(id);
  const shortDescription = pick(row, ["Kort beskrivelse"]);
  const longDescription = pick(row, ["Lang beskrivelse"]);
  const description = longDescription || shortDescription;
  if (!title || !description) throw new Error(`Pilot podcast lacks required title/description: ${id}`);
  const host = pick(row, ["Vært", "Vaert", "Host", "Værter"]);
  const publisher = pick(row, ["Udgiver", "Publisher"]);
  const genre = pick(row, ["Genre"]);
  const secondaryGenre = pick(row, ["Sekundær genre", "Sekundærgenre", "Secondary genre"]);
  const rating = pick(row, ["Vuring (1-10)", "Vurdering (1-10)", "Vurdering"]);
  const cover = stableImageUrl(pick(row, ["Billedlink", "Billedefil", "Billede", "Cover", "Image"]));
  const canonical = `https://podcastlisten.dk/podcast/${slug}/`;
  const conciseDescription = shortDescription || description;
  const normalizedDescription = conciseDescription.replace(/\s+/g, " ");
  const metaDescription = normalizedDescription.slice(0, 155).replace(/[,:;\s]+$/, "") + (normalizedDescription.length > 155 ? "…" : "");
  const pageTitle = rating
    ? `${title} – vurdering og podcastinfo | Podcastlisten`
    : `${title} – podcast, info og vurderinger | Podcastlisten`;
  return { id, title, slug, shortDescription, longDescription, description, host, publisher, genre, secondaryGenre, rating, cover, canonical, metaDescription, pageTitle };
}

function ratingValue(value) {
  const normalized = String(value ?? "").trim().replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function placementValue(row) {
  const parsed = Number(pick(row, ["Placering", "Placement"]));
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

export function trueCrimeData(rows) {
  const staticIds = new Set(PILOT_PODCAST_IDS);
  const entries = (rows || [])
    .filter((row) => pick(row, ["Genre"]) === "True Crime")
    .map((row) => {
      const id = String(row["Podcast-ID"] ?? "").trim();
      const title = pick(row, ["Titel", "Title"]);
      if (!id || !title) throw new Error("True Crime entry lacks permanent Podcast-ID or title");
      const rating = pick(row, ["Vuring (1-10)", "Vurdering (1-10)", "Vurdering"]);
      return {
        id, title, rating, ratingValue: ratingValue(rating), placement: placementValue(row),
        description: pick(row, ["Kort beskrivelse", "Lang beskrivelse"]),
        host: pick(row, ["Vært", "Vaert", "Host", "Værter"]),
        publisher: pick(row, ["Udgiver", "Publisher"]),
        cover: stableImageUrl(pick(row, ["Billedlink", "Billedefil", "Billede", "Cover", "Image"])),
        staticSlug: staticIds.has(id) ? slugFromPodcastId(id) : ""
      };
    })
    .sort((a, b) => {
      if (a.ratingValue !== null && b.ratingValue === null) return -1;
      if (a.ratingValue === null && b.ratingValue !== null) return 1;
      if (a.ratingValue !== null && b.ratingValue !== null && a.ratingValue !== b.ratingValue) return b.ratingValue - a.ratingValue;
      if (a.placement !== b.placement) return a.placement - b.placement;
      return a.title.localeCompare(b.title, "da") || a.id.localeCompare(b.id, "da");
    });
  const ids = new Set(entries.map((entry) => entry.id));
  if (ids.size !== entries.length) throw new Error("True Crime Podcast-ID must resolve uniquely");
  return entries;
}

export function renderPage(data) {
  const details = [["Vært", data.host], ["Udgiver", data.publisher], ["Genre", data.genre], ["Sekundær genre", data.secondaryGenre]]
    .filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("\n        ");
  const image = data.cover ? `<img class="cover" src="${escapeHtml(data.cover)}" alt="Cover til ${escapeHtml(data.title)}" />` : "";
  const imageBlock = image ? `\n    <div>${image}</div>` : "";
  const ogImage = data.cover ? `\n    <meta property="og:image" content="${escapeHtml(data.cover)}" />` : "";
  const rating = data.rating ? `<section aria-labelledby="rating"><h2 id="rating">Podcastlistens vurdering</h2><p><strong>${escapeHtml(data.rating)} / 10</strong></p></section>` : "";
  const facts = details ? `<section aria-labelledby="facts"><h2 id="facts">Fakta</h2><dl>${details}</dl></section>` : "";
  const related = (data.relatedPages || []).length
    ? `<section aria-labelledby="related"><h2 id="related">Flere podcasts i ${escapeHtml(data.genre || "Podcastlistens katalog")}</h2><ul>${data.relatedPages.map((page) => `<li><a href="/podcast/${page.slug}/">${escapeHtml(page.title)}</a></li>`).join("")}</ul></section>`
    : `<section aria-labelledby="related"><h2 id="related">Udforsk flere podcasts</h2><p><a href="/#udforsk">Find flere podcasts i Podcastlisten</a></p></section>`;
  const recommendations = recommendationLinkPodcastIds.has(data.id)
    ? `<section aria-labelledby="podcast-recommendations"><h2 id="podcast-recommendations">Flere podcastforslag</h2><p>Leder du efter din næste podcast? <a href="/podcast-anbefalinger/">Se flere podcastanbefalinger</a>.</p></section>`
    : "";
  return `<!DOCTYPE html>
<html lang="da">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(data.pageTitle)}</title>
    <meta name="description" content="${escapeHtml(data.metaDescription)}" />
    <link rel="canonical" href="${data.canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Podcastlisten" />
    <meta property="og:title" content="${escapeHtml(data.pageTitle)}" />
    <meta property="og:description" content="${escapeHtml(data.metaDescription)}" />
    <meta property="og:url" content="${data.canonical}" />${ogImage}
    <style>body{margin:0;background:#f8f6f2;color:#17201f;font:16px/1.6 system-ui,sans-serif}.page{max-width:760px;margin:auto;padding:32px 20px 56px}a{color:#075f59}.brand{font-weight:700;text-decoration:none}.cover{width:min(280px,100%);border-radius:12px;margin:24px 0;display:block}.cta{display:inline-block;background:#075f59;color:#fff;padding:11px 16px;border-radius:8px;text-decoration:none;font-weight:700}h1{line-height:1.15;margin:24px 0 12px;overflow-wrap:anywhere}h2{margin:28px 0 8px;line-height:1.25;overflow-wrap:anywhere}p{max-width:70ch}dl{display:grid;gap:10px;margin:0;max-width:42rem}dl div{display:grid;grid-template-columns:minmax(8rem,12rem) 1fr;gap:12px}dt{font-weight:700}dd{margin:0}@media (max-width:420px){.page{padding:24px 16px 40px}dl div{grid-template-columns:1fr;gap:0}}</style>
  </head>
  <body><main class="page">
    <a class="brand" href="/">Podcastlisten</a>
    <h1>${escapeHtml(data.title)}</h1>${imageBlock}
    <section aria-labelledby="about"><h2 id="about">Om podcasten</h2>
      <p>${escapeHtml(data.description)}</p>
    </section>
    ${rating}${facts}${related}${recommendations}
    <p><a class="cta" href="/?podcast=${encodeURIComponent(data.id)}">Åbn ${escapeHtml(data.title)} i Podcastlisten</a></p>
    <p><a href="/">Tilbage til Podcastlisten</a></p>
  </main></body>
</html>`;
}

export function renderTrueCrimePage(entries) {
  const cards = entries.map((entry) => {
    const title = entry.staticSlug
      ? `<a href="/podcast/${entry.staticSlug}/">${escapeHtml(entry.title)}</a>`
      : escapeHtml(entry.title);
    const cover = entry.cover ? `<img src="${escapeHtml(entry.cover)}" alt="Cover til ${escapeHtml(entry.title)}" loading="lazy" />` : "";
    const facts = [["Vært", entry.host], ["Udgiver", entry.publisher]].filter(([, value]) => value)
      .map(([label, value]) => `<span><strong>${label}:</strong> ${escapeHtml(value)}</span>`).join("<span aria-hidden=\"true\"> · </span>");
    return `<article class="podcast-card">${cover}<div><h2>${title}</h2>${entry.rating ? `<p class="rating"><strong>Podcastlisten-vurdering:</strong> ${escapeHtml(entry.rating)} / 10</p>` : ""}${facts ? `<p class="facts">${facts}</p>` : ""}${entry.description ? `<p>${escapeHtml(entry.description)}</p>` : ""}<p><a href="/?podcast=${encodeURIComponent(entry.id)}">Se i Podcastlisten</a></p></div></article>`;
  }).join("\n      ");
  const title = "True crime podcasts – ratings og podcastguide | Podcastlisten";
  const description = "Find true crime podcasts på Podcastlisten. Se beskrivelser og tilgængelige vurderinger, og find din næste podcast.";
  return `<!DOCTYPE html>
<html lang="da">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${TRUE_CRIME_CANONICAL}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Podcastlisten" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${TRUE_CRIME_CANONICAL}" />
    <style>body{margin:0;background:#f8f6f2;color:#17201f;font:16px/1.6 system-ui,sans-serif}.page{max-width:900px;margin:auto;padding:32px 20px 56px}a{color:#075f59}.brand{font-weight:700;text-decoration:none}h1{line-height:1.15;margin:24px 0 12px}h2{line-height:1.25;margin:0 0 6px;font-size:1.2rem}.intro{max-width:70ch}.podcast-list{display:grid;gap:16px;margin-top:28px}.podcast-card{display:grid;grid-template-columns:112px minmax(0,1fr);gap:16px;background:#fff;border:1px solid #ded9d0;border-radius:12px;padding:16px}.podcast-card img{width:112px;max-width:100%;border-radius:8px;display:block}.podcast-card p{margin:8px 0}.rating{color:#075f59}.facts{font-size:.94rem}@media (max-width:420px){.page{padding:24px 16px 40px}.podcast-card{grid-template-columns:80px minmax(0,1fr);gap:12px;padding:12px}.podcast-card img{width:80px}h2{font-size:1.05rem}}</style>
  </head>
  <body><main class="page">
    <a class="brand" href="/">Podcastlisten</a>
    <h1>True crime podcasts</h1>
    <p class="intro">Her finder du podcasts i Podcastlistens aktuelle katalog, som er klassificeret i genren True Crime. Sammenlign beskrivelser og Podcastlisten-vurderinger, hvor de er registreret.</p>
    <section aria-labelledby="catalogue"><h2 id="catalogue">True crime podcasts i kataloget</h2><div class="podcast-list">
      ${cards}
    </div></section>
  </main></body>
</html>`;
}

export function renderSitemap(pages, existingXml) {
  if (existingXml !== undefined) {
    const existingUrls = validateSitemap(existingXml);
    const additions = [...new Set(pages.map((page) => page.canonical))].filter((url) => !existingUrls.has(url));
    const withAdditions = additions.length
      ? existingXml.replace(/<\/urlset>\s*$/, `${additions.map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}\n</urlset>`)
      : existingXml;
    validateSitemap(withAdditions, { requiredUrls: [...existingUrls, "https://podcastlisten.dk/", TRUE_CRIME_CANONICAL, ...pages.map((page) => page.canonical)], minimumUrls: existingUrls.size });
    return withAdditions;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["https://podcastlisten.dk/", ...pages.map((page) => page.canonical), TRUE_CRIME_CANONICAL].map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}\n</urlset>\n`;
}

export async function generateSeoPodcastPages({ write = false, root = repoRoot, writePodcastIds } = {}) {
  if (typeof write !== "boolean") throw new Error("write must be a boolean");
  if (writePodcastIds !== undefined && (!write || !Array.isArray(writePodcastIds) || !writePodcastIds.length
      || new Set(writePodcastIds).size !== writePodcastIds.length
      || writePodcastIds.some((id) => !PILOT_PODCAST_IDS.includes(id)))) {
    throw new Error("writePodcastIds must be a unique, non-empty subset of approved pilot IDs used with write=true");
  }
  root = path.resolve(root);
  const baseline = JSON.parse(await readFile(new URL("./seo-podcast-safety-baseline.json", import.meta.url), "utf8"));
  const stateRelative = "scripts/seo-podcast-safety-state.json";
  const stateText = await readFile(path.join(root, stateRelative), "utf8");
  const state = JSON.parse(stateText);
  if (!Number.isSafeInteger(state.catalogueCount) || state.catalogueCount < baseline.catalogueCount
      || !Number.isSafeInteger(state.trueCrimeCount) || state.trueCrimeCount < baseline.trueCrimeCount
      || !Array.isArray(state.sitemapUrls) || new Set(state.sitemapUrls).size !== state.sitemapUrls.length
      || !baseline.sitemapUrls.every((url) => state.sitemapUrls.includes(url))) {
    throw new Error("Invalid SEO safety state");
  }
  const sourceText = await readFile(path.join(root, "data", "podcasts.json"), "utf8");
  const source = JSON.parse(sourceText);
  validateCatalogue(source, baseline, slugFromPodcastId);
  validateCatalogue(source, state, slugFromPodcastId);
  const resolvedRows = resolvePilotPodcasts(source.rows);
  for (const id of ADDITIONAL_PILOT_PODCAST_IDS) {
    const row = resolvedRows.find((candidate) => candidate["Podcast-ID"] === id);
    const longDescription = pick(row, ["Lang beskrivelse"]);
    if (longDescription.length < 180 || !pick(row, ["Genre"])) throw new Error(`New pilot podcast lacks a documented long description or genre: ${id}`);
  }
  const pages = resolvedRows.map(pageData);
  const tags = (page) => [page.genre, page.secondaryGenre].map((value) => String(value || "").trim().toLocaleLowerCase("da")).filter(Boolean);
  for (const page of pages) {
    const pageTags = new Set(tags(page));
    page.relatedPages = pages.filter((candidate) => candidate.id !== page.id && tags(candidate).some((tag) => pageTags.has(tag)))
      .slice(0, 6).map(({ id, title, slug }) => ({ id, title, slug }));
  }
  const trueCrimeEntries = trueCrimeData(source.rows);
  const existingSitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
  validateSitemap(existingSitemap, { requiredUrls: state.sitemapUrls, minimumUrls: state.sitemapUrls.length });
  const sitemapContent = renderSitemap(pages, existingSitemap);
  const sitemapUrls = [...validateSitemap(sitemapContent)];
  const additionalIds = new Set(ADDITIONAL_PILOT_PODCAST_IDS);
  const outputs = pages.map((page) => ({ relative: `podcast/${page.slug}/index.html`, canonical: page.canonical, id: page.id, allowCreate: additionalIds.has(page.id), content: renderPage(page) }));
  outputs.push({ relative: "genre/true-crime/index.html", canonical: TRUE_CRIME_CANONICAL, content: renderTrueCrimePage(trueCrimeEntries) });
  outputs.push({ relative: "sitemap.xml", content: sitemapContent });
  outputs.push({ relative: stateRelative, kind: "state", content: JSON.stringify({ catalogueCount: source.rows.length, trueCrimeCount: trueCrimeEntries.length, sitemapUrls }, null, 2) + "\n" });
  const publicationOutputs = writePodcastIds
    ? outputs.filter((output) => writePodcastIds.includes(output.id))
    : outputs;
  if (writePodcastIds && publicationOutputs.length !== writePodcastIds.length) throw new Error("Scoped SEO publication must resolve every requested podcast page");
  const plan = await prepareSeoPlan({ root, sourceText, existingSitemap, pages, outputs: publicationOutputs, baseline });
  if (!plan.snapshots.has(stateRelative)) plan.snapshots.set(stateRelative, stateText);
  if (plan.snapshots.get(stateRelative) !== stateText) throw new Error("SEO safety state changed during generation");
  if (write) await publishSeoPlan(plan);
  return pages;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flags = process.argv.slice(2);
  if (flags.some((flag) => !["--write", "--dry-run"].includes(flag)) || new Set(flags).size !== flags.length || flags.length > 1) {
    console.error("Usage: node scripts/generate-seo-podcast-pages.mjs [--dry-run | --write]. Deletions are not supported.");
    process.exitCode = 1;
  } else {
    const write = flags.includes("--write");
    generateSeoPodcastPages({ write }).then((pages) => console.log(`${write ? "Generated" : "Validated (dry-run)"} ${pages.length} SEO pilot pages.`)).catch((error) => { console.error(error.message); process.exitCode = 1; });
  }
}
