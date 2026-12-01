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
      activeRateableEpisodes: episodes.length,
      excludedEntries: 0,
      episodeFeatureEnabled: episodes.length >= 2
    }
  };
}

export { decodeHtml, parseDate };
