import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeHtml, parseDate } from "../supabase/functions/import-podcast-episodes/frihedsbrevet-newsletters.mjs";
import { FRIHEDSBREVET_NEWSLETTERS } from "../supabase/functions/import-podcast-episodes/frihedsbrevet-newsletters.mjs";
import { FRIHEDSBREVET_PODCASTS, parseFrihedsbrevetPodcastArchive, buildFrihedsbrevetPodcastSidecar } from "../supabase/functions/import-podcast-episodes/frihedsbrevet-podcasts.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const outputDirectory = path.join(repoRoot, "data", "frihedsbrevet-episodes");
const coversPath = path.join(repoRoot, "data", "frihedsbrevet-covers.json");
const MAX_BACKFILL_PAGES_PER_RUN = 8;
const MAX_COVER_SCAN_PAGES = 20;
const ARTICLE_ARCHIVE_URL = "https://frihedsbrevet.dk/artikler/";
const USER_AGENT = "Podcastlisten episode indexer/1.0 (+https://podcastlisten.dk/)";

function normalizedLabel(value) {
  return decodeHtml(value).normalize("NFC").replace(/\u00ad/gu, "").toLocaleLowerCase("da-DK").replace(/\s+/gu, " ").trim();
}

function htmlAttribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "iu"))?.[1] || "";
}

async function parsePage(html, newsletter) {
  const cards = [...html.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/giu)].map((match) => match[0]);
  const items = [];
  for (const card of cards) {
    const category = card.match(/<p\b[^>]*class=["'][^"']*post-card-category--title[^"']*["'][^>]*>([\s\S]*?)<\/p>/iu)?.[1];
    if (!category || normalizedLabel(category) !== normalizedLabel(newsletter.displayName)) continue;
    const href = card.match(/<a\b[^>]*class=["'][^"']*post-card-link[^"']*["'][^>]*href=["']([^"']+)["']/iu)?.[1]
      || card.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*class=["'][^"']*post-card-link[^"']*["']/iu)?.[1];
    const title = card.match(/<h3\b[^>]*class=["'][^"']*post-card-headline[^"']*["'][^>]*>([\s\S]*?)<\/h3>/iu)?.[1];
    const dateText = [...card.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/giu)]
      .map((match) => decodeHtml(match[1]))
      .find((value) => /\b\d{1,2}\.\s+[\p{L}]+\s+\d{4}\b/iu.test(value));
    const imageTag = card.match(/<img\b[^>]*>/iu)?.[0] || "";
    const imageCandidates = htmlAttribute(imageTag, "srcset")
      .split(/,\s*/u)
      .map((candidate) => {
        const match = candidate.trim().match(/^(.+?)\s+(\d+)w$/u);
        return match ? { url: match[1].trim(), width: Number(match[2]) } : null;
      })
      .filter(Boolean)
      .sort((left, right) => right.width - left.width);
    const displayImage = imageCandidates.find((candidate) => candidate.width <= 1600)
      || imageCandidates[imageCandidates.length - 1];
    const imageSource = displayImage?.url || htmlAttribute(imageTag, "src");
    let url;
    try { url = new URL(decodeHtml(href || ""), newsletter.overviewUrl); } catch { continue; }
    let publishedAt = parseDate(dateText);
    const cleanTitle = decodeHtml(title || "");
    if (url.protocol !== "https:" || url.origin !== "https://frihedsbrevet.dk" || url.search || url.hash ||
        !/^\/[a-z\d][^?#]*\/$/iu.test(url.pathname) || !cleanTitle) {
      throw new Error(`Could not safely parse an article card from ${newsletter.overviewUrl}`);
    }
    if (!publishedAt) {
      const articleHtml = await fetchPage(url.href);
      const metaDate = articleHtml.match(/<meta\b[^>]*property=["']article:published_time["'][^>]*content=["']([^"']+)["']/iu)?.[1];
      const parsedMetaDate = metaDate ? new Date(metaDate) : null;
      if (!parsedMetaDate || !Number.isFinite(parsedMetaDate.getTime())) {
        throw new Error(`Could not find a publication date for ${url.href}`);
      }
      publishedAt = parsedMetaDate.toISOString();
    }
    const canonicalUrl = url.href;
    let imageUrl = null;
    if (imageSource) {
      const image = new URL(decodeHtml(imageSource), newsletter.overviewUrl);
      if (image.protocol !== "https:" || image.origin !== "https://frihedsbrevet.dk" ||
          image.search || image.hash || !image.pathname.startsWith("/app/uploads/")) {
        throw new Error(`Could not safely parse an article image from ${newsletter.overviewUrl}`);
      }
      imageUrl = image.href;
    }
    items.push({
      releaseId: `${newsletter.podcastKey}:${canonicalUrl}`,
      title: cleanTitle,
      publishedDate: publishedAt.slice(0, 10),
      canonicalUrl,
      imageUrl
    });
  }
  return { cardCount: cards.length, items };
}

function parseArticleArchivePage(html) {
  const cards = [...html.matchAll(/<a\b[^>]*class=["'][^"']*post-card[^"']*["'][^>]*>[\s\S]*?<\/a>/giu)].map((match) => match[0]);
  const items = [];
  for (const card of cards) {
    const category = card.match(/<p\b[^>]*class=["'][^"']*(?:post-card-category--title|post-card__category__title|category__title)[^"']*["'][^>]*>([\s\S]*?)<\/p>/iu)?.[1];
    if (!category) continue;
    const newsletter = FRIHEDSBREVET_NEWSLETTERS.find((entry) => normalizedLabel(entry.displayName) === normalizedLabel(category));
    if (!newsletter) continue;

    const href = htmlAttribute(card.match(/<a\b[^>]*>/iu)?.[0] || "", "href");
    const title = card.match(/<h[23]\b[^>]*class=["'][^"']*(?:post-card-headline|post-card__title|c-post-card__title)[^"']*["'][^>]*>([\s\S]*?)<\/h[23]>/iu)?.[1];
    const dateText = [...card.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/giu)]
      .map((match) => decodeHtml(match[1]))
      .find((value) => /\b\d{1,2}\.\s+[\p{L}]+\s+\d{4}\b/iu.test(value));
    const imageTag = card.match(/<img\b[^>]*class=["'][^"']*(?:c-post-teaser__image|post-card__image)[^"']*["'][^>]*>/iu)?.[0]
      || card.match(/<img\b[^>]*>/iu)?.[0] || "";
    const imageCandidates = htmlAttribute(imageTag, "srcset")
      .split(/,\s*/u)
      .map((candidate) => {
        const match = candidate.trim().match(/^(.+?)\s+(\d+)w$/u);
        return match ? { url: match[1].trim(), width: Number(match[2]) } : null;
      })
      .filter(Boolean)
      .sort((left, right) => right.width - left.width);
    const displayImage = imageCandidates.find((candidate) => candidate.width <= 1600)
      || imageCandidates[imageCandidates.length - 1];
    const imageSource = displayImage?.url || htmlAttribute(imageTag, "src");
    let url;
    try { url = new URL(decodeHtml(href || ""), ARTICLE_ARCHIVE_URL); } catch { continue; }
    const cleanTitle = decodeHtml(title || "");
    const publishedAt = parseDate(dateText);
    if (url.protocol !== "https:" || url.origin !== "https://frihedsbrevet.dk" || url.search || url.hash ||
        !/^\/[a-z\d][^?#]*\/$/iu.test(url.pathname) || !cleanTitle || !publishedAt || !imageSource) {
      continue;
    }
    const image = new URL(decodeHtml(imageSource), ARTICLE_ARCHIVE_URL);
    if (image.protocol !== "https:" || image.origin !== "https://frihedsbrevet.dk" ||
        image.search || image.hash || !image.pathname.startsWith("/app/uploads/")) continue;
    items.push({
      podcastId: newsletter.podcastKey,
      title: cleanTitle,
      publishedDate: publishedAt.slice(0, 10),
      articleUrl: url.href,
      imageUrl: image.href
    });
  }
  return items;
}

async function fetchPage(url) {
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT, "cache-control": "no-cache" },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error(`Frihedsbrevet returned HTTP ${response.status} for ${url}`);
  return response.text();
}

async function readPrevious(newsletter) {
  const outputPath = path.join(outputDirectory, `${newsletter.slug}.json`);
  try {
    const parsed = JSON.parse(await readFile(outputPath, "utf8"));
    if (parsed?.podcastId !== newsletter.podcastKey || parsed?.sourceOverview !== newsletter.overviewUrl || !Array.isArray(parsed.items)) {
      throw new Error(`Existing ${newsletter.displayName} sidecar has a conflicting identity`);
    }
    return parsed;
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

async function updateNewsletter(newsletter, articleArchiveItems) {
  const previous = await readPrevious(newsletter);
  // Older Fri Politik sidecars predate imageUrl being required. Normalize those
  // archived rows so one legacy item cannot invalidate the entire feed.
  const byUrl = new Map((previous?.items || []).map((item) => [item.canonicalUrl, {
    ...item,
    imageUrl: item.imageUrl ?? null
  }]));
  const latest = await parsePage(await fetchPage(newsletter.overviewUrl), newsletter);
  if (!latest.items.length) throw new Error(`No ${newsletter.displayName} articles were found on its overview page`);
  for (const item of latest.items) byUrl.set(item.canonicalUrl, item);

  // The format pages are incomplete archives. The main article archive is the
  // authoritative, continuously updated source for recent articles in each
  // Frihedsbrevet format, including Fri Stat and Fri Politik.
  for (const item of articleArchiveItems) {
    const previousItem = byUrl.get(item.articleUrl);
    byUrl.set(item.articleUrl, {
      releaseId: `${newsletter.podcastKey}:${item.articleUrl}`,
      title: item.title,
      publishedDate: item.publishedDate,
      canonicalUrl: item.articleUrl,
      imageUrl: item.imageUrl ?? previousItem?.imageUrl ?? null
    });
  }

  let nextPage = !previous
    ? 2
    : previous.crawlState?.nextPage === null
      ? null
      : previous.crawlState?.nextPage ?? 2;
  if (nextPage !== null) {
    for (let count = 0; count < MAX_BACKFILL_PAGES_PER_RUN; count += 1) {
      const pageUrl = new URL(newsletter.overviewUrl);
      pageUrl.searchParams.set("paginate", String(nextPage));
      const page = await parsePage(await fetchPage(pageUrl.href), newsletter);
      for (const item of page.items) byUrl.set(item.canonicalUrl, item);
      if (page.cardCount === 0 || page.cardCount < 3) {
        nextPage = null;
        break;
      }
      nextPage += 1;
    }
  }

  const items = [...byUrl.values()].sort((left, right) =>
    right.publishedDate.localeCompare(left.publishedDate) || left.canonicalUrl.localeCompare(right.canonicalUrl)
  );
  const sidecar = {
    schemaVersion: 1,
    podcastId: newsletter.podcastKey,
    newsletterSlug: newsletter.slug,
    sourceOverview: newsletter.overviewUrl,
    accessType: "paid",
    contentKind: "article",
    metadataOnly: true,
    playable: false,
    crawlState: { nextPage },
    items
  };
  await mkdir(outputDirectory, { recursive: true });
  const outputPath = path.join(outputDirectory, `${newsletter.slug}.json`);
  await writeFile(outputPath, `${JSON.stringify(sidecar, null, 2)}\n`, "utf8");
  console.log(`${newsletter.displayName}: ${items.length} articles; ${nextPage === null ? "archive complete" : `backfill continues at page ${nextPage}`}`);
}

async function scanArticleArchive() {
  const latestByPodcast = new Map();
  const itemsByPodcast = new Map(FRIHEDSBREVET_NEWSLETTERS.map((newsletter) => [newsletter.podcastKey, []]));
  for (let page = 1; page <= MAX_COVER_SCAN_PAGES; page += 1) {
    const pageUrl = page === 1 ? ARTICLE_ARCHIVE_URL : new URL(`page/${page}/`, ARTICLE_ARCHIVE_URL).href;
    const items = parseArticleArchivePage(await fetchPage(pageUrl));
    for (const item of items) {
      itemsByPodcast.get(item.podcastId)?.push(item);
      const current = latestByPodcast.get(item.podcastId);
      if (!current || item.publishedDate > current.publishedDate) latestByPodcast.set(item.podcastId, item);
    }
    if (latestByPodcast.size === FRIHEDSBREVET_NEWSLETTERS.length) break;
  }

  const missing = FRIHEDSBREVET_NEWSLETTERS.filter((newsletter) => !latestByPodcast.has(newsletter.podcastKey));
  if (missing.length) {
    throw new Error(`Could not find latest format articles for: ${missing.map((newsletter) => newsletter.displayName).join(", ")}`);
  }
  return { latestByPodcast, itemsByPodcast };
}

async function writeLatestCovers(latestByPodcast) {
  const covers = Object.fromEntries([...latestByPodcast.entries()].sort(([left], [right]) => left.localeCompare(right, "da")));
  await writeFile(coversPath, `${JSON.stringify({ schemaVersion: 1, sourceArchive: ARTICLE_ARCHIVE_URL, covers }, null, 2)}\n`, "utf8");
  for (const [podcastId, cover] of Object.entries(covers)) {
    console.log(`${podcastId}: latest article cover ${cover.publishedDate} ${cover.imageUrl}`);
  }
}

async function updateFrihedsbrevetPodcasts() {
  for (const podcast of FRIHEDSBREVET_PODCASTS) {
    const outputPath = path.join(outputDirectory, `${podcast.slug}.json`);
    let previous = null;
    try {
      previous = JSON.parse(await readFile(outputPath, "utf8"));
      if (previous?.podcastId !== podcast.podcastKey || previous?.podcastSlug !== podcast.slug ||
          previous?.sourceOverview !== podcast.overviewUrl || !Array.isArray(previous.items)) {
        throw new Error(`Existing ${podcast.displayName} podcast sidecar has a conflicting identity`);
      }
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }

    const latest = parseFrihedsbrevetPodcastArchive(await fetchPage(podcast.overviewUrl), podcast);
    const byUrl = new Map((previous?.items || []).map((item) => [item.canonicalUrl, item]));
    for (const item of latest) byUrl.set(item.canonicalUrl, item);
    const items = [...byUrl.values()].sort((left, right) =>
      right.publishedDate.localeCompare(left.publishedDate) || left.canonicalUrl.localeCompare(right.canonicalUrl));
    const currentItems = items.filter((item) => item.publishedDate >= podcast.minimumImportDate);
    if (currentItems.length < 2 || !currentItems.some((item) => item.publishedDate >= "2026-12-01")) {
      throw new Error(`${podcast.displayName} official page did not expose the expected recent episode archive`);
    }
    await mkdir(outputDirectory, { recursive: true });
    await writeFile(outputPath, `${JSON.stringify(buildFrihedsbrevetPodcastSidecar(items, podcast), null, 2)}\n`, "utf8");
    console.log(`${podcast.displayName}: ${items.length} official episodes; ${currentItems.length} at or after handoff ${podcast.minimumImportDate}; latest ${items[0].publishedDate} ${items[0].title}`);
  }
}

const articleArchive = await scanArticleArchive();
for (const newsletter of FRIHEDSBREVET_NEWSLETTERS) {
  const archiveItems = articleArchive.itemsByPodcast.get(newsletter.podcastKey) || [];
  const latestArchiveItem = articleArchive.latestByPodcast.get(newsletter.podcastKey);
  if (latestArchiveItem && !archiveItems.some((item) => item.articleUrl === latestArchiveItem.articleUrl)) {
    archiveItems.push(latestArchiveItem);
  }
  console.log(`${newsletter.displayName}: found ${archiveItems.length} recent main-archive articles; latest ${latestArchiveItem?.publishedDate || "unknown"}`);
  await updateNewsletter(newsletter, archiveItems);
}
await writeLatestCovers(articleArchive.latestByPodcast);
await updateFrihedsbrevetPodcasts();
