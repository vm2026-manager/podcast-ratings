import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateSeoPodcastPages, RECOMMENDATION_LINK_PODCAST_IDS, renderSitemap } from "./generate-seo-podcast-pages.mjs";
import { validateSitemap } from "./seo-podcast-safety.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const canonicalGenres = require("../canonical-genres.js");
const canonical = "https://podcastlisten.dk/podcast-anbefalinger/";
const landingRelative = "podcast-anbefalinger/index.html";
const html = await readFile(path.join(root, landingRelative), "utf8");
const css = await readFile(path.join(root, "podcast-anbefalinger/style.css"), "utf8");
const home = await readFile(path.join(root, "index.html"), "utf8");
const app = await readFile(path.join(root, "app.js"), "utf8");
const homeCss = await readFile(path.join(root, "style.css"), "utf8");
const source = JSON.parse(await readFile(path.join(root, "data/podcasts.json"), "utf8"));
const baseline = JSON.parse(await readFile(path.join(root, "scripts/seo-podcast-safety-baseline.json"), "utf8"));
const state = JSON.parse(await readFile(path.join(root, "scripts/seo-podcast-safety-state.json"), "utf8"));
const manifest = JSON.parse(await readFile(path.join(root, "data/podcast-cover-manifest.json"), "utf8"));
const escape = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const decode = (value) => value.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");

const homepageTitle = "Podcastlisten – anmeldelser, ranglister og danske podcasts";
const homepageDescription = "Udforsk danske podcasts, læs anmeldelser, se ranglister og følg nye episoder. Find information og brugervurderinger samlet på Podcastlisten.";
assert.equal([...home.matchAll(/<title>/g)].length, 1, "homepage has exactly one title");
assert.equal([...home.matchAll(/name="description"/g)].length, 1, "homepage has exactly one meta description");
assert.equal([...home.matchAll(/rel="canonical"/g)].length, 1, "homepage has exactly one canonical URL");
assert.equal(home.match(/<title>([^<]+)<\/title>/)?.[1], homepageTitle);
assert.equal(home.match(/name="description"\s+content="([^"]+)"/)?.[1], homepageDescription);
assert(home.includes('<link rel="canonical" href="https://podcastlisten.dk/" />'));
assert(home.includes(`<meta property="og:title" content="${homepageTitle}" />`));
assert(home.includes(`<meta property="og:description" content="${homepageDescription}" />`));
assert([...home.matchAll(/<h1\b/g)].length <= 1, "homepage does not contain duplicate H1 headings");
assert.doesNotMatch(home, /href="\/podcast-anbefalinger\//, "homepage has no navigation link to the separate SEO landing page");

assert.match(html, /^<!DOCTYPE html>\s*<html lang="da">/);
assert.equal([...html.matchAll(/<title>/g)].length, 1);
assert.equal([...html.matchAll(/<h1\b/g)].length, 1);
assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1);
assert.equal([...html.matchAll(/name="description"/g)].length, 1);
assert(html.includes(`rel="canonical" href="${canonical}"`));
assert(html.includes(`property="og:url" content="${canonical}"`));
assert(!/<script\b|supabase|app\.js|noindex/i.test(html), "Google gets static content without application/database scripts");
const title = html.match(/<title>([^<]+)<\/title>/)[1];
const description = html.match(/name="description" content="([^"]+)"/)[1];
assert(description.length >= 100 && description.length <= 160);
assert(title.includes("Podcast anbefalinger") && title.includes("gode danske podcasts"));
assert(!home.includes(`<title>${title}</title>`));
assert(!home.includes(`name="description" content="${description}"`));
for (const [name, content] of [["app.js", app], ["index.html", home]]) {
  assert.doesNotMatch(content, /home-podcast-guide|podcast-guide-link/, `${name}: misplaced guide elements stay removed`);
  assert.doesNotMatch(content, /\/podcast-anbefalinger(?:\/|["?#])/, `${name}: do not insert a replacement SEO link in any app view`);
}
assert.doesNotMatch(homeCss, /\.(?:home-podcast-guide|podcast-guide-link)\b/, "removed links leave no orphan styling");
for (const term of ["podcastforslag", "gode podcasts", "danske podcasts", "Hvilken podcast skal jeg høre?", "Brug forslagene som inspiration"]) assert(html.includes(term));

// Preserve the exact SEO identity introduced in phase 2A.
assert.equal(title, "Podcast anbefalinger – gode danske podcasts | Podcastlisten");
assert.equal(description, "Find podcast anbefalinger og forslag til gode danske podcasts. Gå på opdagelse i nyheder, true crime, historie og flere genrer på Podcastlisten.");
assert.match(html, /<h1 id="guide-title">Podcast anbefalinger: find din næste podcast<\/h1>/);
assert.match(html, /Udvalget er podcastforslag, ikke en rangliste over de bedste podcasts/);
assert.doesNotMatch(html, /<time\b|Opdateret den|dateModified|AggregateRating|ratingCount/iu, "no unverified dates or user aggregates");
assert.match(html, /class="primary-link" href="\/#udforsk">Udforsk alle podcasts på Podcastlisten/);
assert.match(html, /aria-current="page">Podcastforslag/);
assert.match(html, /class="listening-choices"/);
assert.equal([...html.matchAll(/<details class="genre-details">/g)].length, 9, "native sections let visitors choose without JS");
assert.equal([...html.matchAll(/<summary>Se [12] podcastforslag<\/summary>/g)].length, 9);
assert.equal([...html.matchAll(/class="more-in-genre"/g)].length, 9);
assert.match(html, /De er ikke brugernes gennemsnitsvurderinger/);
const routeStart = app.indexOf("function getRouteInfoFromHash(");
const routeEnd = app.indexOf("\nfunction ", routeStart + 1);
assert(routeStart >= 0 && routeEnd > routeStart);
const routeSource = app.slice(routeStart, routeEnd);
for (const route of ["forside", "ranglister", "udforsk"]) {
  assert(html.includes(`href="/#${route}"`), `landing exposes ${route}`);
  assert(home.includes(`href="#${route}" data-page-link="${route}"`), `existing main navigation supports ${route}`);
  const resolve = new Function("window", `${routeSource}\nreturn getRouteInfoFromHash();`);
  assert.equal(resolve({location:{hash:`#${route}`}}).route, route);
}

// Use the app's actual genre normalization, not raw catalogue labels.
function appFunction(name) {
  const start = app.indexOf(`function ${name}(`);
  const end = app.indexOf("\nfunction ", start + 1);
  assert(start >= 0 && end > start, `app function exists: ${name}`);
  return app.slice(start, end);
}
assert.match(app, /const CANONICAL_GENRES = window\.PODCAST_CANONICAL_GENRES;/u, "the app consumes the shared canonical genre definition");
const normalizer = new Function("const CANONICAL_GENRES = " + JSON.stringify(canonicalGenres) + ";\n" + appFunction("normalizeText") + "\n" + appFunction("normalizeComparable") + "\n" + appFunction("normalizeGenre") + "\nreturn normalizeGenre;")();
const genreMatcher = new Function(appFunction("normalizeText") + "\n" + appFunction("normalizeComparable") + "\n" + appFunction("podcastHasGenre") + "\nreturn podcastHasGenre;")();
const selectableGenres = new Set(["Alle", ...canonicalGenres]);
const nav = html.match(/<nav class="genre-nav" aria-label="Officielle genrer">([\s\S]*?)<\/nav>/);
assert(nav, "static recommendation page links to the official genre filters");
const navItems = [...nav[1].matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((match) => ({ href: decode(match[1]), label: decode(match[2]) }));
assert.deepEqual(navItems.map((item) => item.label), [...selectableGenres].slice(1));
for (const item of navItems) {
  const link = new URL(item.href, canonical);
  assert.equal(link.pathname, "/");
  assert.equal(link.hash, "#ranglister");
  assert.equal(link.searchParams.get("genre"), item.label);
  assert.equal([...link.searchParams.keys()].length, 1);
}
assert.match(app, /const genre = normalizeGenre\(rawGenre\)/, "catalogue genres are normalized before ranking");
assert.match(appFunction("getFilteredPodcasts"), /podcastHasGenre\(podcast, state.activeFilter.value\)/, "ranking uses normalized primary and secondary genre matching");
assert.equal(genreMatcher({ genre: "Samfund", secondaryGenre: "Politik" }, "politik"), true);
assert.equal(genreMatcher({ genre: "Historie", tertiaryGenre: "Finans" }, "finans"), true);
assert.equal(genreMatcher({ genre: "Sport", secondaryGenre: "" }, "Historie"), false);
function validateGenreNavigation(content) {
  const sections = [...content.matchAll(/<section class="genre-section"[\s\S]*?<\/section>/g)];
  assert.equal(sections.length, 9);
  for (const [section] of sections) {
    const helper = section.match(/<p class="more-in-genre"><a href="([^\"]+)">[^<]+<\/a><span>Vælg ([^<]+?) i ranglistens genrefilter\.[\s\S]*?<\/span><\/p>/);
    assert(helper, "each section has a concrete, validated next step");
    const [, href, filter] = helper;
    assert.equal(href, "/#ranglister");
    assert(selectableGenres.has(filter) && filter !== "Alle", `selectable ranking filter: ${filter}`);
    const sectionIds = [...section.matchAll(/data-podcast-id="([^\"]+)"/g)].map((match) => decode(match[1]));
    assert(sectionIds.length > 0);
    for (const id of sectionIds) {
      const rows = source.rows.filter((row) => row["Podcast-ID"] === id);
      assert.equal(rows.length, 1);
      assert.equal(normalizer(rows[0].Genre), filter, `filter must include the actual catalogue podcast: ${id}`);
    }
  }
}
validateGenreNavigation(html);
for (const invalid of ["Nyheder", "Fodbold", "Forskning", "Snakke", "Kærlighed", "Erhverv"]) {
  assert.throws(() => validateGenreNavigation(html.replace("Vælg Samfund i", `Vælg ${invalid} i`)), /selectable ranking filter/, `reject nonexistent filter ${invalid}`);
}
assert.throws(() => validateGenreNavigation(html.replace("Vælg Sport i", "Vælg Samfund i")), /filter must include/, "a real but mismatched filter is also misleading");

const supplementalPodcastExpectations = new Map([
  ["menneskedyret", { section: "true-crime", genre: "True Crime" }],
  ["kvinden med den tunge kuffert det sidste kapitel", { section: "true-crime", genre: "True Crime" }],
  ["agent storm", { section: "true-crime", genre: "True crime" }],
  ["tsunamien i 2004", { section: "historie", genre: "Historie" }],
  ["store penge", { section: "finans", genre: "Finans" }],
  ["24 spørgsmal til professoren", { section: "forskning", genre: "Videnskab" }],
  ["brinkmanns briks", { section: "forskning", genre: "Viden" }],
]);
function validateSupplementalPodcastLinks(content) {
  const records = [];
  for (const [, sectionId, section] of content.matchAll(/<section class="genre-section" id="([^"]+)"[\s\S]*?>([\s\S]*?)<\/section>/g)) {
    for (const [, id, href, label] of section.matchAll(/<a class="supplemental-podcast-link" data-podcast-id="([^"]+)" href="([^"]+)">([^<]+)<\/a>/g)) {
      records.push({ id: decode(id), href: decode(href), label: decode(label), sectionId });
    }
  }
  assert.equal(records.length, supplementalPodcastExpectations.size, "all seven supplementary links are present exactly once");
  assert.equal(new Set(records.map((record) => record.id)).size, records.length, "supplementary Podcast-IDs are unique");
  assert.equal(new Set(records.map((record) => record.href)).size, records.length, "supplementary canonical slugs do not collide");
  for (const record of records) {
    const expected = supplementalPodcastExpectations.get(record.id);
    assert(expected, `supplemental link uses a verified Podcast-ID: ${record.id}`);
    assert.equal(record.sectionId, expected.section, `supplemental link is in its relevant section: ${record.id}`);
    const matches = source.rows.filter((row) => row["Podcast-ID"] === record.id);
    assert.equal(matches.length, 1, `supplemental Podcast-ID resolves uniquely: ${record.id}`);
    const row = matches[0];
    assert.equal(row.Genre, expected.genre, `supplemental podcast has the verified catalogue genre: ${record.id}`);
    assert.equal(record.label, row.Titel, `supplemental link uses the exact catalogue title: ${record.id}`);
    const page = baseline.podcasts.find((item) => item.id === record.id);
    assert(page, `supplemental podcast has an established SEO page: ${record.id}`);
    assert.equal(record.href, `/${page.slug ? `podcast/${page.slug}/` : ""}`);
    assert.equal(page.canonical, `https://podcastlisten.dk${record.href}`, `canonical URL remains stable: ${record.id}`);
  }
  assert.deepEqual(new Set(records.map((record) => record.id)), new Set(supplementalPodcastExpectations.keys()));
}
validateSupplementalPodcastLinks(html);
const firstSupplementalLink = html.match(/<a class="supplemental-podcast-link"[^>]+>[\s\S]*?<\/a>/)?.[0];
assert(firstSupplementalLink);
assert.throws(() => validateSupplementalPodcastLinks(html.replace('data-podcast-id="menneskedyret"', 'data-podcast-id="unlisted podcast"')), /verified Podcast-ID/, "reject unknown Podcast-IDs");
assert.throws(() => validateSupplementalPodcastLinks(html.replace('href="/podcast/menneskedyret/"', 'href="/podcast/agent-storm/"')), /canonical slugs do not collide/, "reject SEO slug collisions");
assert.throws(() => validateSupplementalPodcastLinks(html.replace('<section class="genre-section" id="historie"', '<section class="genre-section" id="true-crime"')), /relevant section/, "reject links in the wrong genre section");
assert.throws(() => validateSupplementalPodcastLinks(html.replace(firstSupplementalLink, `${firstSupplementalLink}${firstSupplementalLink}`)), /exactly once/, "reject duplicate supplementary links");

const cards = [...html.matchAll(/<article class="podcast-card" data-podcast-id="([^"]+)">([\s\S]*?)<\/article>/g)];
assert.equal(cards.length, 15, "reviewed selection must render all 15 verified podcasts");
const existingRecommendationIds = ["genstart", "tiden", "danske drabssager", "afhørt", "bomben", "vanvittig verdenshistorie", "fantino og bonde", "mathias helts talkshow", "hva sa", "112 for knuste hjerter", "børsen brænder", "only in america", "transferguru", "kvart i bold", "jagten pa det evige liv"];
function validateExistingRecommendationIds(content) {
  const found = [...content.matchAll(/<article class="podcast-card" data-podcast-id="([^"]+)">/g)].map((match) => decode(match[1]));
  assert.deepEqual(found, existingRecommendationIds, "all previously reviewed recommendation cards remain present in the same order");
}
validateExistingRecommendationIds(html);
assert.throws(() => validateExistingRecommendationIds(html.replace('<article class="podcast-card" data-podcast-id="genstart">', '<article class="podcast-card" data-podcast-id="removed-genstart">')), /previously reviewed recommendation cards/, "reject loss or identity changes in existing recommendations");
assert.equal([...html.matchAll(/<section class="genre-section"/g)].length, 9);
const seen = new Set(), genres = new Set();
for (const [, encodedId, card] of cards) {
  const id = decode(encodedId);
  assert(!seen.has(id), `duplicate recommendation: ${id}`);
  seen.add(id);
  const rows = source.rows.filter((row) => row["Podcast-ID"] === id);
  assert.equal(rows.length, 1, `permanent ID must resolve uniquely: ${id}`);
  const row = rows[0];
  assert.equal(row.isEnglish, false, `Danish selection must match catalogue language: ${id}`);
  const original = baseline.podcasts.find((page) => page.id === id);
  assert(original, `reuse an existing canonical route: ${id}`);
  const route = new URL(original.canonical).pathname;
  assert(card.includes(`<h3 class="podcast-title"><a href="${route}">${escape(row.Titel)}</a></h3>`));
  assert(card.includes(`<p class="description">${escape(row["Kort beskrivelse"])}</p>`), `description must be copied from the catalogue: ${id}`);
  assert(card.includes(`<p class="genre">${escape(row.Genre)}</p>`));
  genres.add(row.Genre);
  assert(card.includes(`href="/?podcast=${encodeURIComponent(id)}"`));
  const rating = row["Vuring (1-10)"];
  if (rating) assert(card.includes(`<p class="rating">Redaktionel vurdering: <strong>${escape(rating)} / 10</strong>`), `rating must match the catalogue: ${id}`);
  else assert(!card.includes('class="rating"'), `do not invent ratings: ${id}`);
  for (const [, src] of card.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    assert(src.startsWith("/data/covers/"), "use existing local cover assets");
    const cover = manifest.podcasts.find((entry) => entry.appPodcastKey?.toLowerCase() === id.toLowerCase() && entry.title === row.Titel && (entry.originalImageUrl === row.Billedlink || entry.manualOverride === true));
    assert.equal(src, `/${cover?.variants?.["480"]?.path}`);
    assert((await stat(path.join(root, src))).isFile());
  }
}
assert(genres.size >= 8, "recommendations cover varied catalogue genres");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(new Set(ids).size, ids.length);
for (const [, encodedHref] of html.matchAll(/href="([^"]+)"/g)) {
  const href = decode(encodedHref);
  const url = new URL(href, canonical);
  assert.equal(url.origin, "https://podcastlisten.dk", "links stay within Podcastlisten");
  if (url.pathname === "/" && url.hash) {
    assert(["#forside", "#ranglister", "#udforsk"].includes(url.hash), `only verified app hash routes: ${href}`);
    if (url.searchParams.has("genre")) {
      assert.equal(url.hash, "#ranglister");
      assert(selectableGenres.has(url.searchParams.get("genre")) && url.searchParams.get("genre") !== "Alle");
      assert.equal([...url.searchParams.keys()].length, 1);
    } else assert.equal(url.search, "", "do not invent unrelated query routing");
  }
  if (url.searchParams.has("podcast")) assert(seen.has(url.searchParams.get("podcast")), `detail route uses a verified permanent ID: ${href}`);
  if (href.startsWith("#")) assert(ids.includes(url.hash.slice(1)), `in-page link target must exist: ${href}`);
  else if (url.pathname.endsWith("/")) assert((await stat(path.join(root, url.pathname, "index.html"))).isFile(), `internal page must exist: ${href}`);
  else assert((await stat(path.join(root, url.pathname))).isFile());
}
assert.match(css, /@media \(max-width: 680px\)/);
assert.match(css, /grid-template-columns: minmax\(0, 1fr\)/);
assert.match(css, /:focus-visible/);

const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
const urls = validateSitemap(sitemap, { requiredUrls: [...baseline.sitemapUrls, ...state.sitemapUrls, canonical], minimumUrls: baseline.sitemapUrls.length + 1 });
assert(urls.has(canonical));
assert(state.sitemapUrls.includes(canonical), "the new page is protected by the phase 1 safety record");
const protectedFiles = [landingRelative, "podcast-anbefalinger/style.css", "sitemap.xml", "index.html", "data/podcasts.json", "scripts/seo-podcast-safety-state.json", "app.js", "style.css"];
async function snapshots(base, files) {
  return Promise.all(files.map(async (file) => ({ file, content: await readFile(path.join(base, file), "utf8"), mtime: (await stat(path.join(base, file))).mtimeMs })));
}
const before = await snapshots(root, protectedFiles);
const pages = await generateSeoPodcastPages({ write: false });
assert.equal(pages.length, baseline.podcasts.length);
assert.equal(renderSitemap(pages, sitemap), sitemap, "generation must preserve the completed sitemap exactly");
assert.deepEqual(await snapshots(root, protectedFiles), before, "SEO validation must leave repository files unchanged");

const fixture = await mkdtemp(path.join(tmpdir(), "seo-landing-preservation-"));
try {
  for (const dir of ["podcast", "genre", "podcast-anbefalinger"]) await cp(path.join(root, dir), path.join(fixture, dir), { recursive: true });
  for (const dir of ["scripts", "data"]) await mkdir(path.join(fixture, dir));
  for (const file of ["sitemap.xml", "data/podcasts.json", "scripts/seo-podcast-safety-state.json"]) await cp(path.join(root, file), path.join(fixture, file));
  const files = [landingRelative, "podcast-anbefalinger/style.css", "sitemap.xml"];
  const original = await snapshots(fixture, files);
  await generateSeoPodcastPages({ root: fixture, write: true });
  assert.deepEqual(await snapshots(fixture, files), original, "generation must preserve the landing page and all sitemap URLs");
  const scopedFiles = RECOMMENDATION_LINK_PODCAST_IDS.map((id) => {
    const page = baseline.podcasts.find((candidate) => candidate.id === id);
    assert(page, `recommendation has an approved canonical page: ${id}`);
    return `podcast/${page.slug}/index.html`;
  });
  for (const file of scopedFiles) {
    const target = path.join(fixture, file);
    const content = await readFile(target, "utf8");
    await writeFile(target, content.replace(/<section aria-labelledby="podcast-recommendations">[\s\S]*?<\/section>/, ""), "utf8");
  }
  const allPilotFiles = baseline.podcasts.map((page) => `podcast/${page.slug}/index.html`);
  const beforeScoped = await snapshots(fixture, allPilotFiles);
  await generateSeoPodcastPages({ root: fixture, write: true, writePodcastIds: RECOMMENDATION_LINK_PODCAST_IDS });
  const afterScoped = await snapshots(fixture, allPilotFiles);
  assert.deepEqual(afterScoped.filter((snapshot, index) => snapshot.content !== beforeScoped[index].content).map((snapshot) => snapshot.file).sort(), [...scopedFiles].sort(), "scoped publication updates only the reviewed recommendation pages");
  for (const file of scopedFiles) {
    const content = await readFile(path.join(fixture, file), "utf8");
    assert.equal([...content.matchAll(/href="\/podcast-anbefalinger\/"/g)].length, 1, `${file} links back to the guide once`);
  }
  await assert.rejects(generateSeoPodcastPages({ root: fixture, write: false, writePodcastIds: RECOMMENDATION_LINK_PODCAST_IDS }), /writePodcastIds must be/);
} finally { await rm(fixture, { recursive: true, force: true }); }
console.log(`Podcast recommendation landing SEO checks passed: ${seen.size} verified Danish podcasts, 9 sections, ${urls.size} preserved sitemap URLs, zero repository writes.`);
