export const FRIHEDSBREVET_NEWSLETTERS = Object.freeze([
  { slug: "fri-politik", podcastKey: "fri politik", displayName: "Fri Politik" },
  { slug: "fri-finans", podcastKey: "fri finans", displayName: "Fri Finans" },
  { slug: "fri-kultur", podcastKey: "fri kultur", displayName: "Fri Kultur" },
  { slug: "fri-taenkning", podcastKey: "fri tænkning", displayName: "Fri Tænkning" },
  { slug: "fri-stat", podcastKey: "fri stat", displayName: "Fri Stat" },
  { slug: "fri-bandit", podcastKey: "fri bandit", displayName: "Fri Bandit" },
  { slug: "fri-forsvar", podcastKey: "fri forsvar", displayName: "Fri Forsvar" }
].map((newsletter) => Object.freeze({
  ...newsletter,
  source: `frihedsbrevet_${newsletter.slug}_article`,
  overviewUrl: `https://frihedsbrevet.dk/nyhedsbrev/${newsletter.slug}/`,
  feedUrl: `https://podcastlisten.dk/data/frihedsbrevet-episodes/${newsletter.slug}.json`
})));
export const FRIHEDSBREVET_ARTICLE_ARCHIVE_URL = "https://frihedsbrevet.dk/artikler/";

const EXPECTED_SIDECAR_KEYS = [
  "schemaVersion", "podcastId", "newsletterSlug", "sourceOverview", "accessType",
  "contentKind", "metadataOnly", "playable", "crawlState", "items"
].sort().join("|");
const EXPECTED_ITEM_KEYS = ["releaseId", "title", "publishedDate", "canonicalUrl", "imageUrl"].sort().join("|");
const MONTHS = new Map([
  ["januar", 1], ["februar", 2], ["marts", 3], ["april", 4], ["maj", 5], ["juni", 6],
  ["juli", 7], ["august", 8], ["september", 9], ["oktober", 10], ["november", 11], ["december", 12]
]);

function parseDate(value) {
  const match = String(value || "").normalize("NFC").replace(/\u00ad/g, "")
    .match(/\b(\d{1,2})\.\s+([\p{L}]+)\s+(\d{4})(?:\s+kl\.\s+(\d{1,2}):(\d{2}))?/iu);
  if (!match) return null;
  const month = MONTHS.get(match[2].toLocaleLowerCase("da-DK"));
  if (!month) return null;
  const day = Number(match[1]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, Number(match[4] || 0), Number(match[5] || 0)));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString();
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&#x([\da-f]+);/giu, (_match, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/gu, (_match, code) => String.fromCodePoint(Number(code)))
    .replace(/&nbsp;|&#160;/giu, " ")
    .replace(/&amp;/giu, "&").replace(/&quot;/giu, '"').replace(/&#39;|&apos;/giu, "'")
    .replace(/&lt;/giu, "<").replace(/&gt;/giu, ">")
    .replace(/\u00ad/gu, "").replace(/[\u00a0\s]+/gu, " ").trim();
}

function htmlAttribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "iu"))?.[1] || "";
}

function normalizedLabel(value) {
  return decodeHtml(value).normalize("NFC").toLocaleLowerCase("da-DK").replace(/\s+/gu, " ").trim();
}

export function parseFrihedsbrevetNewsletterOverview(content, config, newsletter, now = new Date().toISOString()) {
  if (config.podcast_key !== newsletter.podcastKey || config.source !== newsletter.source ||
      config.frihedsbrevet_newsletter_slug !== newsletter.slug) {
    throw new Error("Frihedsbrevet newsletter live source identity mismatch");
  }
  const cards = [...String(content).matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/giu)].map((match) => match[0]);
  const items = [];
  const seen = new Set();
  for (const card of cards) {
    const category = card.match(/<p\b[^>]*class=["'][^"']*post-card-category--title[^"']*["'][^>]*>([\s\S]*?)<\/p>/iu)?.[1];
    if (!category || normalizedLabel(category) !== normalizedLabel(newsletter.displayName)) continue;
    const href = card.match(/<a\b[^>]*class=["'][^"']*post-card-link[^"']*["'][^>]*href=["']([^"']+)["']/iu)?.[1]
      || card.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*class=["'][^"']*post-card-link[^"']*["']/iu)?.[1];
    const titleHtml = card.match(/<h3\b[^>]*class=["'][^"']*post-card-headline[^"']*["'][^>]*>([\s\S]*?)<\/h3>/iu)?.[1] || "";
    const dateText = [...card.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/giu)]
      .map((match) => decodeHtml(match[1])).find((value) => /\b\d{1,2}\.\s+[\p{L}]+\s+\d{4}\b/iu.test(value));
    const imageTag = card.match(/<img\b[^>]*>/iu)?.[0] || "";
    const imageCandidates = htmlAttribute(imageTag, "srcset").split(/,\s*/u).map((candidate) => {
      const match = candidate.trim().match(/^(.+?)\s+(\d+)w$/u);
      return match ? { url: match[1].trim(), width: Number(match[2]) } : null;
    }).filter(Boolean).sort((left, right) => right.width - left.width);
    const imageSource = imageCandidates.find((candidate) => candidate.width <= 1600)?.url
      || imageCandidates.at(-1)?.url || htmlAttribute(imageTag, "src");
    const title = decodeHtml(titleHtml);
    const published = parseDate(dateText);
    let url;
    let imageUrl = null;
    try { url = new URL(decodeHtml(href || ""), newsletter.overviewUrl); } catch { url = null; }
    if (imageSource) {
      try { imageUrl = new URL(decodeHtml(imageSource), newsletter.overviewUrl); } catch { imageUrl = null; }
    }
    if (!url || url.protocol !== "https:" || url.origin !== "https://frihedsbrevet.dk" || url.port ||
        url.username || url.password || url.search || url.hash || !/^\/[a-z\d][^?#]*\/$/iu.test(url.pathname) ||
        !title || !published || (imageSource && (!imageUrl || imageUrl.protocol !== "https:" ||
          imageUrl.origin !== "https://frihedsbrevet.dk" || imageUrl.port || imageUrl.search || imageUrl.hash ||
          !imageUrl.pathname.startsWith("/app/uploads/"))) || seen.has(url.href)) {
      throw new Error(`Frihedsbrevet ${newsletter.displayName} overview contains an invalid article card`);
    }
    seen.add(url.href);
    items.push({
      releaseId: `${newsletter.podcastKey}:${url.href}`,
      title,
      publishedDate: published.slice(0, 10),
      canonicalUrl: url.href,
      imageUrl: imageUrl?.href || null
    });
  }
  if (!items.length) throw new Error(`Frihedsbrevet ${newsletter.displayName} overview returned no validated article cards`);
  const sidecar = {
    schemaVersion: 1,
    podcastId: newsletter.podcastKey,
    newsletterSlug: newsletter.slug,
    sourceOverview: newsletter.overviewUrl,
    accessType: "paid",
    contentKind: "article",
    metadataOnly: true,
    playable: false,
    crawlState: { nextPage: null },
    items
  };
  return parseFrihedsbrevetNewsletterSidecar(JSON.stringify(sidecar), config, newsletter, now);
}

export function frihedsbrevetArticleArchivePageUrl(page) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 20) throw new Error("Frihedsbrevet archive page is outside its scan bound");
  return page === 1 ? FRIHEDSBREVET_ARTICLE_ARCHIVE_URL : new URL(`page/${page}/`, FRIHEDSBREVET_ARTICLE_ARCHIVE_URL).href;
}

export function parseFrihedsbrevetNewsletterArchivePage(content, config, newsletter, now = new Date().toISOString()) {
  if (config.podcast_key !== newsletter.podcastKey || config.source !== newsletter.source ||
      config.frihedsbrevet_newsletter_slug !== newsletter.slug) {
    throw new Error("Frihedsbrevet newsletter archive identity mismatch");
  }
  const cards = [...String(content).matchAll(/<a\b[^>]*class=["'][^"']*post-card[^"']*["'][^>]*>[\s\S]*?<\/a>/giu)].map((match) => match[0]);
  const items = [];
  const seen = new Set();
  for (const card of cards) {
    const category = card.match(/<p\b[^>]*class=["'][^"']*(?:post-card-category--title|post-card__category__title|category__title)[^"']*["'][^>]*>([\s\S]*?)<\/p>/iu)?.[1];
    if (!category || normalizedLabel(category) !== normalizedLabel(newsletter.displayName)) continue;
    const openingTag = card.match(/<a\b[^>]*>/iu)?.[0] || "";
    const href = htmlAttribute(openingTag, "href");
    const titleHtml = card.match(/<h[23]\b[^>]*class=["'][^"']*(?:post-card-headline|post-card__title|c-post-card__title)[^"']*["'][^>]*>([\s\S]*?)<\/h[23]>/iu)?.[1] || "";
    const dateText = [...card.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/giu)]
      .map((match) => decodeHtml(match[1])).find((value) => /\b\d{1,2}\.\s+[\p{L}]+\s+\d{4}\b/iu.test(value));
    const imageTag = card.match(/<img\b[^>]*class=["'][^"']*(?:c-post-teaser__image|post-card__image)[^"']*["'][^>]*>/iu)?.[0]
      || card.match(/<img\b[^>]*>/iu)?.[0] || "";
    const imageCandidates = htmlAttribute(imageTag, "srcset").split(/,\s*/u).map((candidate) => {
      const match = candidate.trim().match(/^(.+?)\s+(\d+)w$/u);
      return match ? { url: match[1].trim(), width: Number(match[2]) } : null;
    }).filter(Boolean).sort((left, right) => right.width - left.width);
    const imageSource = imageCandidates.find((candidate) => candidate.width <= 1600)?.url
      || imageCandidates.at(-1)?.url || htmlAttribute(imageTag, "src");
    const title = decodeHtml(titleHtml);
    const published = parseDate(dateText);
    let url;
    let imageUrl;
    try { url = new URL(decodeHtml(href || ""), FRIHEDSBREVET_ARTICLE_ARCHIVE_URL); } catch { url = null; }
    try { imageUrl = new URL(decodeHtml(imageSource || ""), FRIHEDSBREVET_ARTICLE_ARCHIVE_URL); } catch { imageUrl = null; }
    if (!url || !title || !published || !imageSource || !imageUrl ||
        url.protocol !== "https:" || url.origin !== "https://frihedsbrevet.dk" || url.port || url.username || url.password ||
        url.search || url.hash || !/^\/[a-z\d][^?#]*\/$/iu.test(url.pathname) ||
        imageUrl.protocol !== "https:" || imageUrl.origin !== "https://frihedsbrevet.dk" || imageUrl.port ||
        imageUrl.username || imageUrl.password || imageUrl.search || imageUrl.hash || !imageUrl.pathname.startsWith("/app/uploads/") ||
        seen.has(url.href)) {
      throw new Error(`Frihedsbrevet ${newsletter.displayName} archive contains an invalid article card`);
    }
    seen.add(url.href);
    items.push({ releaseId: `${newsletter.podcastKey}:${url.href}`, title, publishedDate: published.slice(0, 10),
      canonicalUrl: url.href, imageUrl: imageUrl.href });
  }
  if (!items.length) return {
    fetched_count: 0,
    episodes: [],
    errors: [],
    warnings: [],
    eligibility: { totalParsedEntries: 0, excludedEntries: 0, activeRateableEpisodes: 0, episodeFeatureEnabled: false },
    imported_at: now
  };
  const sidecar = { schemaVersion: 1, podcastId: newsletter.podcastKey, newsletterSlug: newsletter.slug,
    sourceOverview: newsletter.overviewUrl, accessType: "paid", contentKind: "article", metadataOnly: true,
    playable: false, crawlState: { nextPage: null }, items };
  return parseFrihedsbrevetNewsletterSidecar(JSON.stringify(sidecar), config, newsletter, now);
}

export function parseFrihedsbrevetNewsletterSidecar(content, config, newsletter, now = new Date().toISOString()) {
  const fail = (message) => { throw new Error(message); };
  let sidecar;
  try { sidecar = JSON.parse(content); } catch { return fail("Frihedsbrevet newsletter metadata is not valid JSON"); }
  if (!sidecar || typeof sidecar !== "object" || Array.isArray(sidecar) ||
      Object.keys(sidecar).sort().join("|") !== EXPECTED_SIDECAR_KEYS ||
      sidecar.schemaVersion !== 1 || sidecar.podcastId !== newsletter.podcastKey ||
      sidecar.newsletterSlug !== newsletter.slug || sidecar.sourceOverview !== newsletter.overviewUrl ||
      sidecar.accessType !== "paid" || sidecar.contentKind !== "article" || sidecar.metadataOnly !== true ||
      sidecar.playable !== false || config.podcast_key !== newsletter.podcastKey ||
      config.source !== newsletter.source || config.feed_url !== newsletter.feedUrl ||
      !sidecar.crawlState || typeof sidecar.crawlState !== "object" || Array.isArray(sidecar.crawlState) ||
      !(sidecar.crawlState.nextPage === null ||
        (Number.isSafeInteger(sidecar.crawlState.nextPage) && sidecar.crawlState.nextPage >= 2 && sidecar.crawlState.nextPage <= 1002))) {
    return fail("Frihedsbrevet newsletter source identity or access classification mismatch");
  }
  if (!Array.isArray(sidecar.items) || sidecar.items.length < 1 || sidecar.items.length > 2000) {
    return fail("Frihedsbrevet newsletter source item count is invalid");
  }

  const seenUrls = new Set();
  const episodes = [];
  for (const [index, item] of sidecar.items.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        Object.keys(item).sort().join("|") !== EXPECTED_ITEM_KEYS) {
      return fail("Frihedsbrevet newsletter article record shape is invalid");
    }
    let url;
    try { url = new URL(String(item.canonicalUrl || "")); } catch { return fail("Frihedsbrevet article permalink is invalid"); }
    let imageUrl = null;
    if (item.imageUrl !== null) {
      try { imageUrl = new URL(String(item.imageUrl || "")); } catch { return fail("Frihedsbrevet article image URL is invalid"); }
      if (imageUrl.protocol !== "https:" || imageUrl.origin !== "https://frihedsbrevet.dk" ||
          imageUrl.port || imageUrl.username || imageUrl.password || imageUrl.search || imageUrl.hash ||
          !imageUrl.pathname.startsWith("/app/uploads/")) {
        return fail("Frihedsbrevet article image URL is outside the official media library");
      }
    }
    const date = typeof item.publishedDate === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(item.publishedDate)
      ? new Date(`${item.publishedDate}T00:00:00.000Z`) : null;
    if (typeof item.title !== "string" || !item.title.trim() ||
        item.releaseId !== `${newsletter.podcastKey}:${item.canonicalUrl}` ||
        !date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== item.publishedDate ||
        url.protocol !== "https:" || url.origin !== "https://frihedsbrevet.dk" || url.port || url.username || url.password ||
        url.search || url.hash || url.href !== item.canonicalUrl || !/^\/[a-z\d][^?#]*\/$/iu.test(url.pathname) ||
        seenUrls.has(item.canonicalUrl)) {
      return fail(`Frihedsbrevet article identity, title, date, or permalink conflicts at item ${index + 1}`);
    }
    seenUrls.add(item.canonicalUrl);
    episodes.push({
      podcast_key: newsletter.podcastKey,
      source: newsletter.source,
      external_guid: item.canonicalUrl,
      external_episode_id: null,
      title: item.title.trim(),
      description: null,
      published_at: date.toISOString(),
      duration_seconds: null,
      episode_url: item.canonicalUrl,
      audio_url: null,
      image_url: imageUrl?.href || null,
      is_active: true,
      metadata: {
        format: "frihedsbrevet_article",
        podcast_id: newsletter.podcastKey,
        source_overview: newsletter.overviewUrl,
        release_id: item.releaseId,
        canonical_url: item.canonicalUrl,
        access_type: "paid",
        content_kind: "article",
        metadata_only: true,
        playable: false,
        rateable: true,
        exclusion_reason: null,
        imported_at: now
      }
    });
  }
  return {
    fetched_count: episodes.length,
    episodes,
    errors: [],
    warnings: [],
    eligibility: {
      totalParsedEntries: episodes.length,
      activeRateableEpisodes: episodes.length,
      excludedEntries: 0,
      episodeFeatureEnabled: episodes.length >= 2
    },
    imported_at: now
  };
}

export { decodeHtml, parseDate };
