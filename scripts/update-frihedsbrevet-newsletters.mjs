import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeHtml, parseDate } from "../supabase/functions/import-podcast-episodes/frihedsbrevet-newsletters.mjs";
import { FRIHEDSBREVET_NEWSLETTERS } from "../supabase/functions/import-podcast-episodes/frihedsbrevet-newsletters.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const outputDirectory = path.join(repoRoot, "data", "frihedsbrevet-episodes");
const MAX_BACKFILL_PAGES_PER_RUN = 8;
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

async function updateNewsletter(newsletter) {
  const previous = await readPrevious(newsletter);
  const byUrl = new Map((previous?.items || []).map((item) => [item.canonicalUrl, item]));
  const latest = await parsePage(await fetchPage(newsletter.overviewUrl), newsletter);
  if (!latest.items.length) throw new Error(`No ${newsletter.displayName} articles were found on its overview page`);
  for (const item of latest.items) byUrl.set(item.canonicalUrl, item);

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

for (const newsletter of FRIHEDSBREVET_NEWSLETTERS) {
  await updateNewsletter(newsletter);
}
