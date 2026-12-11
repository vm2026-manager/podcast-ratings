const EKSTERNE_AFFAERER = Object.freeze({
  podcastKey: "eksterne affaerer r8dio frihedsbrevet",
  slug: "eksterne-affaerer",
  displayName: "Eksterne Affærer",
  source: "frihedsbrevet_eksterne_affaerer_official",
  overviewUrl: "https://frihedsbrevet.dk/podcasts/eksterne-affaerer/",
  feedUrl: "https://podcastlisten.dk/data/frihedsbrevet-episodes/eksterne-affaerer.json",
  podcastId: "47",
  showUuid: "61d289c4-baf9-41e9-8b33-b4d6008d8793",
  minimumImportDate: "2026-11-22"
});

export const FRIHEDSBREVET_PODCASTS = Object.freeze([EKSTERNE_AFFAERER]);

const EXPECTED_SIDECAR_KEYS = [
  "schemaVersion", "podcastId", "podcastSlug", "sourceOverview", "accessType",
  "contentKind", "metadataOnly", "playable", "items"
].sort().join("|");
const EXPECTED_ITEM_KEYS = [
  "episodeId", "episodeUuid", "episodeNumber", "title", "publishedDate",
  "description", "durationSeconds", "canonicalUrl", "imageUrl"
].sort().join("|");
const MONTHS = new Map([
  ["januar", 1], ["februar", 2], ["marts", 3], ["april", 4], ["maj", 5], ["juni", 6],
  ["juli", 7], ["august", 8], ["september", 9], ["oktober", 10], ["november", 11], ["december", 12]
]);

function dateToIso(value) {
  const match = String(value || "").normalize("NFC").match(/\b(\d{1,2})\s+([\p{L}]+)\s+(\d{4})\b/iu);
  if (!match) return null;
  const month = MONTHS.get(match[2].toLocaleLowerCase("da-DK"));
  if (!month) return null;
  const day = Number(match[1]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, " ")
    .replace(/<br\s*\/?\s*>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&#x([\da-f]+);/giu, (_m, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&#(\d+);/gu, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;|&#160;/giu, " ").replace(/&amp;/giu, "&").replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'").replace(/&lt;/giu, "<").replace(/&gt;/giu, ">")
    .replace(/[\u00a0\s]+/gu, " ").trim();
}

function attr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return tag.match(new RegExp(`\\b${escaped}\\s*=\\s*["']([^"']*)["']`, "iu"))?.[1] || "";
}

function classText(html, className) {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const match = html.match(new RegExp(`<[^>]+class=["'][^"']*\\b${escaped}\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/[^>]+>`, "iu"));
  return match ? decodeHtml(match[1]) : "";
}

export function parseFrihedsbrevetPodcastArchive(html, podcast = EKSTERNE_AFFAERER) {
  const cards = [...String(html).matchAll(/<li\b[^>]*class=["'][^"']*\bc-podcast__episode\b[^"']*["'][^>]*>[\s\S]*?<\/li>/giu)]
    .map((match) => match[0]);
  const items = [];
  const seenIds = new Set();
  const seenUrls = new Set();
  for (const card of cards) {
    const openingTag = card.match(/^<li\b[^>]*>/iu)?.[0] || "";
    const episodeId = attr(openingTag, "data-episode");
    const playButton = card.match(/<[^>]+data-posthog-event=["']podcast_play["'][^>]*>/iu)?.[0] || "";
    const podcastId = attr(playButton, "data-posthog-attr-podcast-id");
    const hrefs = [...card.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/giu)].map((match) => match[1]);
    const canonicalPath = hrefs.find((href) => href.startsWith(`/podcasts/${podcast.slug}/`));
    const title = classText(card, "c-podcast__episode__title");
    const numberText = classText(card, "c-podcast__episode__number");
    const dateText = classText(card, "c-podcast__episode__date");
    const durationText = classText(card, "c-podcast__episode__duration");
    const descriptionHtml = card.match(/<div\b[^>]*class=["'][^"']*\bc-podcast__episode--body\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/iu)?.[1] || "";
    const description = decodeHtml(descriptionHtml) || null;
    const imageTag = card.match(/<img\b[^>]*>/iu)?.[0] || "";
    const imageValue = attr(imageTag, "src");
    let canonicalUrl;
    let imageUrl;
    try { canonicalUrl = new URL(canonicalPath || "", podcast.overviewUrl); } catch { canonicalUrl = null; }
    try { imageUrl = new URL(imageValue, podcast.overviewUrl); } catch { imageUrl = null; }
    const episodeUuid = imageUrl?.pathname.match(new RegExp(`/${podcast.showUuid}/([0-9a-f-]{36})/image\\.jpg$`, "iu"))?.[1]?.toLowerCase() || null;
    const episodeNumber = Number(numberText.match(/\bAfsnit\s+(\d+)\b/iu)?.[1]);
    const publishedDate = dateToIso(dateText);
    const durationMatch = durationText.match(/^(\d+)\s*min$/iu);
    if (podcastId !== podcast.podcastId || !/^\d+$/u.test(episodeId) || !title || !Number.isSafeInteger(episodeNumber) ||
        !publishedDate || !durationMatch || !canonicalUrl || canonicalUrl.protocol !== "https:" ||
        canonicalUrl.origin !== "https://frihedsbrevet.dk" || canonicalUrl.search || canonicalUrl.hash ||
        !/^\/podcasts\/eksterne-affaerer\/[a-z\d-]+$/iu.test(canonicalUrl.pathname) ||
        !imageUrl || imageUrl.protocol !== "https:" || imageUrl.origin !== "https://www.omnycontent.com" || !episodeUuid ||
        seenIds.has(episodeId) || seenUrls.has(canonicalUrl.href)) {
      throw new Error(`Frihedsbrevet Eksterne Affærer archive contains an invalid or conflicting episode (${episodeId || "unknown id"})`);
    }
    seenIds.add(episodeId);
    seenUrls.add(canonicalUrl.href);
    items.push({
      episodeId,
      episodeUuid,
      episodeNumber,
      title,
      publishedDate,
      description,
      durationSeconds: Number(durationMatch[1]) * 60,
      canonicalUrl: canonicalUrl.href,
      imageUrl: imageUrl.href
    });
  }
  if (!items.length) throw new Error("Frihedsbrevet Eksterne Affærer archive returned no validated episode cards");
  return items;
}

export function buildFrihedsbrevetPodcastSidecar(items, podcast = EKSTERNE_AFFAERER) {
  return {
    schemaVersion: 1,
    podcastId: podcast.podcastKey,
    podcastSlug: podcast.slug,
    sourceOverview: podcast.overviewUrl,
    accessType: "paid",
    contentKind: "podcast_episode",
    metadataOnly: true,
    playable: false,
    items
  };
}

export function parseFrihedsbrevetPodcastSidecar(content, config, podcast = EKSTERNE_AFFAERER, now = new Date().toISOString()) {
  const fail = (message) => { throw new Error(message); };
  let sidecar;
  try { sidecar = JSON.parse(content); } catch { return fail("Frihedsbrevet podcast metadata is not valid JSON"); }
  if (!sidecar || typeof sidecar !== "object" || Array.isArray(sidecar) ||
      Object.keys(sidecar).sort().join("|") !== EXPECTED_SIDECAR_KEYS || sidecar.schemaVersion !== 1 ||
      sidecar.podcastId !== podcast.podcastKey || sidecar.podcastSlug !== podcast.slug ||
      sidecar.sourceOverview !== podcast.overviewUrl || sidecar.accessType !== "paid" ||
      sidecar.contentKind !== "podcast_episode" || sidecar.metadataOnly !== true || sidecar.playable !== false ||
      config.podcast_key !== podcast.podcastKey || config.source !== podcast.source || config.feed_url !== podcast.feedUrl ||
      !Array.isArray(sidecar.items) || sidecar.items.length < 1 || sidecar.items.length > 200) {
    return fail("Frihedsbrevet podcast source identity or access classification mismatch");
  }
  const seenIds = new Set();
  const seenUuids = new Set();
  const seenUrls = new Set();
  const episodes = [];
  for (const [index, item] of sidecar.items.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).sort().join("|") !== EXPECTED_ITEM_KEYS) {
      return fail(`Frihedsbrevet podcast record shape is invalid at item ${index + 1}`);
    }
    const date = typeof item.publishedDate === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(item.publishedDate)
      ? new Date(`${item.publishedDate}T00:00:00.000Z`) : null;
    let url;
    let image;
    try { url = new URL(item.canonicalUrl); } catch { url = null; }
    try { image = new URL(item.imageUrl); } catch { image = null; }
    const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(item.episodeUuid);
    if (!/^\d+$/u.test(item.episodeId) || !validUuid || !Number.isSafeInteger(item.episodeNumber) || item.episodeNumber < 1 ||
        typeof item.title !== "string" || !item.title.trim() || !date || !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== item.publishedDate ||
        typeof item.durationSeconds !== "number" || !Number.isSafeInteger(item.durationSeconds) || item.durationSeconds < 60 ||
        (item.description !== null && typeof item.description !== "string") ||
        !url || url.protocol !== "https:" || url.origin !== "https://frihedsbrevet.dk" || url.search || url.hash ||
        url.href !== item.canonicalUrl || !/^\/podcasts\/eksterne-affaerer\/[a-z\d-]+$/iu.test(url.pathname) ||
        !image || image.protocol !== "https:" || image.origin !== "https://www.omnycontent.com" ||
        !image.pathname.includes(`/${podcast.showUuid}/${item.episodeUuid}/image.jpg`) ||
        seenIds.has(item.episodeId) || seenUuids.has(item.episodeUuid) || seenUrls.has(item.canonicalUrl)) {
      return fail(`Frihedsbrevet podcast identity, date, or source metadata conflicts at item ${index + 1}`);
    }
    seenIds.add(item.episodeId);
    seenUuids.add(item.episodeUuid);
    seenUrls.add(item.canonicalUrl);
    if (item.publishedDate < podcast.minimumImportDate) continue;
    episodes.push({
      podcast_key: podcast.podcastKey,
      source: podcast.source,
      external_guid: item.canonicalUrl,
      external_episode_id: item.episodeId,
      title: item.title.trim(),
      description: item.description,
      published_at: date.toISOString(),
      duration_seconds: item.durationSeconds,
      episode_url: item.canonicalUrl,
      audio_url: null,
      image_url: item.imageUrl,
      is_active: true,
      metadata: {
        format: "frihedsbrevet_podcast_page",
        podcast_id: podcast.podcastKey,
        source_overview: podcast.overviewUrl,
        episode_uuid: item.episodeUuid,
        episode_number: item.episodeNumber,
        access_type: "paid",
        content_kind: "podcast_episode",
        metadata_only: true,
        playable: false,
        rateable: true,
        exclusion_reason: null,
        imported_at: now
      }
    });
  }
  return { fetched_count: episodes.length, episodes, errors: [], warnings: [], eligibility: {
    totalParsedEntries: sidecar.items.length,
    activeRateableEpisodes: episodes.length,
    excludedEntries: sidecar.items.length - episodes.length,
    episodeFeatureEnabled: episodes.length >= 2
  }, imported_at: now };
}

export { EKSTERNE_AFFAERER };
