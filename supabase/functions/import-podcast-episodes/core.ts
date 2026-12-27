import { FEED_CONFIGS, type FeedConfig, type FeedConfigMap, type FeedRouteMatcher } from "./feed-config.ts";
import { mapApplePodcastHtmlEpisodes } from "./apple-podcasts.ts";
import { matchesExplicitTitlePrefix, MEDIANO_SITE_RSS_URL } from "./mediano-routing.mjs";
import { syncManualPodimoEpisodes } from "./manual-podimo.ts";
import { preparePodimoLegacyBridge } from "./podimo-legacy-bridge.ts";
import { parseFriMadsArticleSidecar } from "./fri-mads-articles.ts";
import { FRIHEDSBREVET_NEWSLETTERS, frihedsbrevetArticleArchivePageUrl, parseFrihedsbrevetNewsletterArchivePage } from "./frihedsbrevet-newsletters.mjs";
import { buildFrihedsbrevetPodcastSidecar, FRIHEDSBREVET_PODCASTS, parseFrihedsbrevetPodcastArchive, parseFrihedsbrevetPodcastSidecar } from "./frihedsbrevet-podcasts.mjs";

export const FEED_TIMEOUT_MS = 15000;
const AUTO_RSS_TIMEOUT_MS = 7000;
const AUTO_RSS_BODY_LIMIT = 512 * 1024;
export const BATCH_SIZE = 200;
export const MINIMUM_RATEABLE_EPISODE_COUNT = 2;

const PERSISTENT_FIELDS = [
  "external_episode_id",
  "title",
  "description",
  "published_at",
  "duration_seconds",
  "episode_url",
  "audio_url",
  "image_url",
  "is_active",
  "metadata"
] as const;

export type PodcastEpisodeRow = {
  id?: string;
  podcast_key: string;
  source: string;
  external_guid: string;
  external_episode_id: string | null;
  title: string;
  description: string | null;
  published_at: string | null;
  duration_seconds: number | null;
  episode_url: string | null;
  audio_url: string | null;
  image_url: string | null;
  is_active: boolean;
  metadata: Record<string, unknown>;
};

export type RoutingIssue = {
  external_guid: string;
  title: string;
  route_keys?: string[];
};

export type EpisodeRoutingReport = {
  enabled: boolean;
  routed_count: number;
  route_counts: Record<string, number>;
  known_no_destination_counts: Record<string, number>;
  unmatched: RoutingIssue[];
  ambiguous: RoutingIssue[];
  known_no_destination: RoutingIssue[];
};

function normalizeRouteText(value: unknown): string {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("da-DK")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeManualEpisodeIdentityTitle(value: unknown): string {
  const normalized = normalizeRouteText(value).replace(/^teaser:\s*/u, "");
  const numbered = normalized.match(/([0-9]+:[0-9]+\s*-\s*.+)$/u);
  return numbered?.[1] || normalized;
}

function manualEpisodeIdentityMatches(manualTitle: unknown, feedTitle: unknown): boolean {
  const manual = normalizeManualEpisodeIdentityTitle(manualTitle);
  const feed = normalizeManualEpisodeIdentityTitle(feedTitle);
  if (!manual || !feed) return false;
  if (manual === feed) return true;

  // A manually entered numbered placeholder such as "5:5 -" may later gain
  // its real subtitle in the feed. Inside the already-routed podcast this is
  // safe only when the exact episode number prefix agrees.
  const placeholder = manual.match(/^([0-9]+:[0-9]+)\s*-\s*$/u);
  return Boolean(placeholder && feed.startsWith(`${placeholder[1]} - `));
}

function isManualCatalogueSource(value: unknown): boolean {
  return ["manual_catalogue_v1", "manual_catalogue_reviewed_legacy"].includes(normalizeText(value));
}

function isManualCatalogueIdentity(episode: PodcastEpisodeRow): boolean {
  return isManualCatalogueSource(episode.source) || episode.metadata?.manual_catalogue_identity === true;
}

function normalizeRoutePrefix(value: unknown): string {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("da-DK")
    .replace(/\s+/g, " ");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesWholeWord(value: string, word: string): boolean {
  const normalizedWord = normalizeRouteText(word);
  return Boolean(normalizedWord) && new RegExp(
    `(^|[^\\p{L}\\p{N}])${escapeRegExp(normalizedWord)}(?=$|[^\\p{L}\\p{N}])`,
    "u"
  ).test(value);
}

function matcherMatches(value: string, matcher: FeedRouteMatcher | undefined): boolean {
  if (!matcher || !value) return false;
  const normalized = normalizeRouteText(value);
  if (!normalized) return false;
  const aliases = matcher.aliases || [];
  if (aliases.some((alias) => {
    const normalizedAlias = normalizeRouteText(alias);
    return Boolean(normalizedAlias) && normalized.includes(normalizedAlias);
  })) return true;
  if (matcher.prefixes?.length && matchesExplicitTitlePrefix(value, matcher.prefixes)) return true;
  if (matcher.startsWith?.some((prefix) => normalizeRoutePrefix(value).startsWith(normalizeRoutePrefix(prefix)))) return true;
  if (matcher.words?.some((word) => matchesWholeWord(normalized, word))) return true;
  return (matcher.patterns || []).some((pattern) => {
    const flags = [...new Set(`${pattern.flags.replace(/[gy]/g, "")}iu`.split(""))].join("");
    return new RegExp(pattern.source, flags).test(normalized);
  });
}

/**
 * Routes an umbrella feed without guessing. Title matches always take precedence
 * over description matches, so a descriptive mention cannot override a branded title.
 */
export function routeEpisodes(episodes: PodcastEpisodeRow[], config: FeedConfig): {
  episodes: PodcastEpisodeRow[];
  report: EpisodeRoutingReport | null;
} {
  if (!config.routes?.length) return { episodes, report: null };

  const report: EpisodeRoutingReport = {
    enabled: true,
    routed_count: 0,
    route_counts: {},
    known_no_destination_counts: {},
    unmatched: [],
    ambiguous: [],
    known_no_destination: []
  };
  const routed: PodcastEpisodeRow[] = [];

  const highestPriorityMatches = (matches: typeof config.routes) => {
    if (!matches?.length) return [];
    const priority = Math.max(...matches.map((route) => route.priority || 0));
    return matches.filter((route) => (route.priority || 0) === priority);
  };

  for (const episode of episodes) {
    const guidMatches = config.routes.filter((route) => route.external_guids?.includes(episode.external_guid));
    const titleMatches = config.routes.filter((route) => matcherMatches(episode.title, route.title));
    const descriptionMatches = config.routes.filter((route) => matcherMatches(episode.description || "", route.description));
    const isOfficialMedianoSiteFeed = config.source === "mediano_site_rss" && config.feed_url === MEDIANO_SITE_RSS_URL;
    const episodeCategories = Array.isArray(episode.metadata?.rss_categories)
      ? (episode.metadata.rss_categories as unknown[]).filter((category): category is string => typeof category === "string")
      : [];
    const categoryMatches = isOfficialMedianoSiteFeed && !titleMatches.length && !descriptionMatches.length && !guidMatches.length
      ? config.routes.filter((route) => route.categories?.some((category) =>
        episodeCategories.some((episodeCategory) => normalizeRouteText(episodeCategory) === normalizeRouteText(category))
      ))
      : [];
    // Podimo programme names can appear independently in title and description.
    // Treat conflicting evidence as ambiguous; only the exact UUID exception
    // is allowed to override text evidence.
    const matches = highestPriorityMatches(guidMatches.length
      ? guidMatches
      : config.format === "podimo_graphql"
        ? [...new Set([...titleMatches, ...descriptionMatches])]
        : titleMatches.length ? titleMatches : descriptionMatches.length ? descriptionMatches : categoryMatches);
    const issue = { external_guid: episode.external_guid, title: episode.title };

    if (!matches.length) {
      report.unmatched.push(issue);
      continue;
    }
    if (matches.length > 1) {
      report.ambiguous.push({ ...issue, route_keys: matches.map((route) => route.key) });
      continue;
    }

    const route = matches[0];
    if (!route.podcast_key) {
      report.known_no_destination_counts[route.key] = (report.known_no_destination_counts[route.key] || 0) + 1;
      report.known_no_destination.push({ ...issue, route_keys: [route.key] });
      continue;
    }

    report.routed_count += 1;
    report.route_counts[route.key] = (report.route_counts[route.key] || 0) + 1;
    routed.push({ ...episode, podcast_key: route.podcast_key });
  }

  return { episodes: routed, report };
}

export type ImportRoutingDetails = Record<string, unknown> & {
  cross_source_url_duplicate_count: number;
  cross_source_identity_duplicate_count: number;
};

export type ImportSummaryDetails = Record<string, unknown> & {
  routing?: ImportRoutingDetails;
};

export type ImportSummary = {
  status: "success" | "partial" | "failed";
  source: string;
  podcast_key: string;
  fetched_count: number;
  inserted_count: number;
  updated_count: number;
  skipped_count: number;
  error_count: number;
  runtime_ms: number;
  error?: string;
  details?: ImportSummaryDetails;
};

export type AllFeedsImportSummary = {
  status: "success" | "partial" | "failed";
  feed_count: number;
  successful_feed_count: number;
  partial_feed_count: number;
  failed_feed_count: number;
  runtime_ms: number;
  feeds: ImportSummary[];
};

export type ImportRepository = {
  createImportRun(input: {
    source: string;
    podcast_key: string;
    status: "running";
    started_at: string;
  }): Promise<{ id: string }>;
  loadExistingEpisodes(source: string, externalGuids: string[], episodeUrls?: string[], additionalSources?: string[], podcastKeys?: string[], globalUrlLookup?: boolean): Promise<PodcastEpisodeRow[]>;
  loadAutoFeedGuidOwners?(externalGuids: string[]): Promise<PodcastEpisodeRow[]>;
  loadAutoFeedIdentityInventory?(podcastKey: string): Promise<{
    episodes: PodcastEpisodeRow[];
    rated_episode_ids: string[];
    manual_episode_ids: string[];
  }>;
  upsertEpisodes(rows: PodcastEpisodeRow[]): Promise<void>;
  loadPodcastEpisodes?(podcastKey: string): Promise<PodcastEpisodeRow[]>;
  updateEpisodeMetadata?(current: PodcastEpisodeRow, next: PodcastEpisodeRow): Promise<void>;
  updateImportRun(id: string, input: Record<string, unknown>): Promise<void>;
};

export async function preflightAutoFeedIdentity(
  config: FeedConfig,
  episodes: PodcastEpisodeRow[],
  repository: ImportRepository
) {
  if (!config.auto_podimo && !config.auto_verified_rss && !config.reviewed_rss_archive) return {
    status: "not_required", reason: null, guid_owner_conflict_count: 0, existing_other_source_count: 0,
    existing_source_guid_count: 0, rating_locked_episode_count: 0, historical_rated_episode_count: 0,
    preserved_historical_episode_count: 0, manual_mapping_count: 0
  };
  if (!repository.loadAutoFeedGuidOwners || !repository.loadAutoFeedIdentityInventory) {
    throw new Error("Automatic RSS identity preflight unavailable; no episodes imported");
  }
  const uniqueGuids = [...new Set(episodes.map(episode => episode.external_guid))];
  const [owners, inventory] = await Promise.all([
    repository.loadAutoFeedGuidOwners(uniqueGuids),
    repository.loadAutoFeedIdentityInventory(config.podcast_key)
  ]);
  const ownerConflicts = owners.filter(episode => episode.source !== config.source || episode.podcast_key !== config.podcast_key);
  const otherSources = inventory.episodes.filter(episode => episode.source !== config.source ||
    (config.auto_podimo && (episode.metadata?.podimo_podcast_id !== config.podcast_id ||
      episode.metadata?.catalogue_id !== config.podimo_catalogue_id)));
  const candidateGuids = new Set(uniqueGuids);
  const sourceIdentityEpisodes = inventory.episodes.filter(episode => episode.source === config.source &&
    episode.podcast_key === config.podcast_key && candidateGuids.has(episode.external_guid));
  const sourceIdentityIds = new Set(sourceIdentityEpisodes.map(episode => episode.id).filter((id): id is string => Boolean(id)));
  const unmappedManualIds = inventory.manual_episode_ids.filter(id => !sourceIdentityIds.has(id));
  const lockedRatedIds = new Set(inventory.rated_episode_ids.filter(id => sourceIdentityIds.has(id)));
  const blocked = ownerConflicts.length > 0 || otherSources.length > 0 || unmappedManualIds.length > 0;
  return {
    status: blocked ? "blocked" : "safe",
    reason: ownerConflicts.length ? "historical_guid_collision" :
      otherSources.length ? "existing_podcast_episode_source_requires_review" :
        unmappedManualIds.length ? "existing_manual_episode_identity_requires_review" : null,
    guid_owner_conflict_count: ownerConflicts.length,
    existing_other_source_count: otherSources.length,
    existing_source_guid_count: sourceIdentityEpisodes.length,
    rating_locked_episode_count: lockedRatedIds.size,
    historical_rated_episode_count: inventory.rated_episode_ids.length,
    preserved_historical_episode_count: inventory.episodes.length,
    manual_mapping_count: inventory.manual_episode_ids.length
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

export function safeErrorMessage(error: unknown, fallback = "Import failed"): string {
  if (error instanceof Error && error.message) return error.message.slice(0, 180);
  return fallback;
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
}

export async function validateImportRequest(request: Request, expectedSecret: string | null) {
  if (request.method !== "POST") {
    return { ok: false as const, status: 405, body: { status: "failed", error: "Method not allowed" } };
  }

  const providedSecret = bearerToken(request);
  if (!providedSecret) {
    return { ok: false as const, status: 401, body: { status: "failed", error: "Missing authorization" } };
  }
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return { ok: false as const, status: 403, body: { status: "failed", error: "Forbidden" } };
  }

  try {
    const body = await request.json();
    if (!body || typeof body.feed !== "string") {
      return { ok: false as const, status: 400, body: { status: "failed", error: "Missing feed" } };
    }
    const feed = body.feed.trim();
    if (!feed) {
      return { ok: false as const, status: 400, body: { status: "failed", error: "Missing feed" } };
    }
    const hasShardIndex = body.shard_index !== undefined;
    const hasShardCount = body.shard_count !== undefined;
    if (hasShardIndex !== hasShardCount || (hasShardIndex && feed !== "all")) {
      return { ok: false as const, status: 400, body: { status: "failed", error: "Shards are available only for feed=all" } };
    }
    if (hasShardIndex) {
      const shardIndex = body.shard_index;
      const shardCount = body.shard_count;
      if (!Number.isInteger(shardIndex) || !Number.isInteger(shardCount) || shardCount < 1 || shardIndex < 0 || shardIndex >= shardCount) {
        return { ok: false as const, status: 400, body: { status: "failed", error: "Invalid all-feed shard" } };
      }
      return { ok: true as const, feed, dryRun: body.dry_run === true, shardIndex, shardCount };
    }
    return { ok: true as const, feed, dryRun: body.dry_run === true, shardIndex: null, shardCount: null };
  } catch (_error) {
    return { ok: false as const, status: 400, body: { status: "failed", error: "Invalid JSON body" } };
  }
}

function normalizeText(value: unknown): string {
  return String(value || "").trim();
}

function isTeaserOrTrailerTitle(value: unknown): boolean {
  const title = normalizeText(value);
  return /\b(?:teaser|trailer)\b/i.test(title) || /^hør flere afsnit af denne\b.*\bdr lyd\b/i.test(title);
}

export function getEpisodeExclusionReason(episode: Record<string, unknown>): string | null {
  const metadata =
    episode.metadata && typeof episode.metadata === "object"
      ? (episode.metadata as Record<string, unknown>)
      : {};
  if (episode.is_active === false) return normalizeText(metadata.exclusion_reason) || "inactive";
  if (episode.rateable === false || metadata.rateable === false) {
    return normalizeText(metadata.exclusion_reason) || "not_rateable";
  }
  if (!normalizeText(episode.title)) return "missing_title";
  if (isTeaserOrTrailerTitle(episode.title)) return "teaser_or_trailer";
  return null;
}

export function isRateableEpisode(episode: Record<string, unknown>): boolean {
  return getEpisodeExclusionReason(episode) === null;
}

export function getEpisodeFeatureEligibility(
  episodes: Array<Record<string, unknown>>,
  totalParsedEntries = episodes.length
) {
  const activeRateableEpisodes = episodes.filter(isRateableEpisode).length;
  const preservedExcludedEntries = episodes.length - activeRateableEpisodes;
  const excludedEntries = Math.max(
    preservedExcludedEntries,
    Math.max(0, totalParsedEntries - activeRateableEpisodes)
  );
  return {
    totalParsedEntries,
    excludedEntries,
    activeRateableEpisodes,
    episodeFeatureEnabled: activeRateableEpisodes >= MINIMUM_RATEABLE_EPISODE_COUNT
  };
}

export function parseManualEpisodeTitles(value: unknown): string[] {
  return normalizeText(value)
    .split(";")
    .map((title) => title.trim())
    .filter(Boolean);
}

function decodeXmlEntities(value: string): string {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)));
}

export function stripHtml(value: string): string {
  return decodeXmlEntities(value)
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function xmlTag(block: string, tagName: string): string | null {
  const unprefixedPattern = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const namespacedPattern = new RegExp(`<[\\w.-]+:${tagName}\\b[^>]*>([\\s\\S]*?)<\\/[\\w.-]+:${tagName}>`, "i");
  const match = block.match(unprefixedPattern) || block.match(namespacedPattern);
  return match ? decodeXmlEntities(match[1]).trim() : null;
}

function xmlTagRaw(block: string, tagName: string): string | null {
  const pattern = new RegExp(`<(?:[\\w.-]+:)?${tagName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${tagName}>`, "i");
  return block.match(pattern)?.[1]?.trim() || null;
}

function xmlTagBlock(block: string, tagName: string): string | null {
  const pattern = new RegExp(`<(?:[\\w.-]+:)?${tagName}\\b[^>]*>[\\s\\S]*?<\\/(?:[\\w.-]+:)?${tagName}>`, "i");
  return block.match(pattern)?.[0] || null;
}

function firstTagWithAttribute(block: string, tagName: string): string | null {
  const pattern = new RegExp(`<(?:[\\w.-]+:)?${tagName}\\b[^>]*(?:\\/?>)`, "i");
  return block.match(pattern)?.[0] || null;
}

function xmlAttr(tag: string | null, attrName: string): string | null {
  if (!tag) return null;
  const pattern = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']+)["']`, "i");
  return tag.match(pattern)?.[1] ? decodeXmlEntities(tag.match(pattern)![1]).trim() : null;
}

export function parseDuration(value: string | null): { value: number | null; warning: string | null } {
  const raw = normalizeText(value);
  if (!raw) return { value: null, warning: null };
  if (/^\d+$/.test(raw)) return { value: Number(raw), warning: null };
  const parts = raw.split(":").map((part) => Number.parseInt(part, 10));
  if (parts.length === 2 && parts.every(Number.isFinite)) {
    return { value: parts[0] * 60 + parts[1], warning: null };
  }
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    return { value: parts[0] * 3600 + parts[1] * 60 + parts[2], warning: null };
  }
  return { value: null, warning: "Invalid duration" };
}

export function parsePublishedAt(value: string | null): { value: string | null; warning: string | null } {
  const raw = normalizeText(value);
  if (!raw) return { value: null, warning: null };
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return { value: null, warning: "Invalid pubDate" };
  return { value: date.toISOString(), warning: null };
}

export function parseFeed(xml: string) {
  const channelBlock = xmlTagBlock(xml, "channel");
  if (!channelBlock) throw new Error("Invalid XML: missing channel");
  const channelImageBlock = xmlTagBlock(channelBlock, "image");
  const channelHeader = channelBlock.replace(/<item\b[\s\S]*$/i, "");
  const ownerBlock = xmlTagBlock(channelHeader, "owner");
  const selfTag = [...channelHeader.matchAll(/<(?:[\w.-]+:)?link\b[^>]*>/gi)]
    .map((match) => match[0]).find((value) => /\brel\s*=\s*(["'])self\1/i.test(value));
  const items = [...channelBlock.matchAll(/<item\b[^>]*>[\s\S]*?<\/item>/gi)].map((match) => match[0]);
  if (!items.length) throw new Error("Feed contains no items");

  return {
    channel: {
      title: xmlTag(channelHeader, "title"),
      link: xmlTag(channelHeader, "link"),
      self_url: selfTag ? xmlAttr(selfTag, "href") : null,
      publisher: ownerBlock ? xmlTag(ownerBlock, "name") : xmlTag(channelHeader, "copyright") || xmlTag(channelHeader, "author"),
      image_url: channelImageBlock ? xmlTag(channelImageBlock, "url") : null
    },
    items: items.map((itemBlock) => {
      const enclosureTag = firstTagWithAttribute(itemBlock, "enclosure");
      const imageTag = firstTagWithAttribute(itemBlock, "image");
      const descriptionRaw = xmlTagRaw(itemBlock, "description");
      return {
        guid: xmlTag(itemBlock, "guid"),
        title: xmlTag(itemBlock, "title"),
        description: descriptionRaw ? stripHtml(descriptionRaw) : null,
        episode_type: (xmlTag(itemBlock, "episodeType") || "").toLowerCase() || null,
        pubDate: xmlTag(itemBlock, "pubDate"),
        duration: xmlTag(itemBlock, "duration"),
        link: xmlTag(itemBlock, "link"),
        categories: [...itemBlock.matchAll(/<(?:[\w.-]+:)?category\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?category>/gi)]
          .map((match) => decodeXmlEntities(match[1]).trim())
          .filter(Boolean),
        enclosure_url: xmlAttr(enclosureTag, "url"),
        enclosure_type: xmlAttr(enclosureTag, "type"),
        image_url: xmlAttr(imageTag, "href")
      };
    })
  };
}

export function validateExpectedRssIdentity(feed: ReturnType<typeof parseFeed>, config: FeedConfig): void {
  if (config.expected_rss_channel_title && feed.channel.title !== config.expected_rss_channel_title) {
    throw new Error(`RSS channel identity mismatch: expected ${config.expected_rss_channel_title}`);
  }
  if (config.expected_rss_channel_link && feed.channel.link !== config.expected_rss_channel_link) {
    throw new Error("RSS channel official URL identity mismatch");
  }
  if (config.expected_rss_self_url && feed.channel.self_url !== config.expected_rss_self_url) {
    throw new Error("RSS self URL identity mismatch");
  }
  if (config.expected_rss_publisher && normalizeText(feed.channel.publisher).toLocaleLowerCase("da-DK") !== config.expected_rss_publisher.toLocaleLowerCase("da-DK")) {
    throw new Error("RSS publisher identity mismatch");
  }
  if (config.expected_rss_unique_guids) {
    const seen = new Set<string>();
    for (const item of feed.items) {
      const guid = normalizeText(item.guid);
      if (config.reviewed_rss_archive && !config.reviewed_rss_archive.guid_pattern.test(guid)) {
        throw new Error("Invalid archive RSS GUID");
      }
      if (guid && seen.has(guid)) throw new Error("RSS duplicate GUID identity mismatch");
      if (guid) seen.add(guid);
    }
  }
  if (config.expected_external_guid_prefix) {
    const suffixPattern = /^\d+$/;
    const invalid = feed.items.find((item) => {
      const guid = normalizeText(item.guid);
      return !guid.startsWith(config.expected_external_guid_prefix!) ||
        !suffixPattern.test(guid.slice(config.expected_external_guid_prefix!.length));
    });
    if (invalid) throw new Error("RSS external GUID identity mismatch");
  }
  if (config.rss_publication_boundary) {
    const boundary = config.rss_publication_boundary;
    const parsedBoundary = /^\d{4}-\d{2}-\d{2}$/.test(boundary.not_before)
      ? Date.parse(`${boundary.not_before}T00:00:00.000Z`)
      : NaN;
    if (config.format !== "rss" || !Number.isFinite(parsedBoundary) ||
        new Date(parsedBoundary).toISOString().slice(0, 10) !== boundary.not_before ||
        !Array.isArray(boundary.required_guids) || boundary.required_guids.length === 0 ||
        !boundary.guid_pattern.startsWith("^") || !boundary.guid_pattern.endsWith("$")) {
      throw new Error("RSS publication boundary configuration is invalid");
    }
    let guidPattern: RegExp;
    try {
      guidPattern = new RegExp(boundary.guid_pattern, "i");
    } catch {
      throw new Error("RSS publication boundary GUID pattern is invalid");
    }
    const guidCounts = new Map<string, number>();
    for (const item of feed.items) {
      const guid = normalizeText(item.guid);
      if (guid) guidCounts.set(guid, (guidCounts.get(guid) || 0) + 1);
    }
    for (const requiredGuid of boundary.required_guids) {
      if (!guidPattern.test(requiredGuid) || guidCounts.get(requiredGuid) !== 1) {
        throw new Error("RSS publication boundary identity anchors are missing or ambiguous");
      }
    }
  }
}

export type Radio4Episode = {
  id?: unknown;
  title?: unknown;
  description?: unknown;
  published?: unknown;
  duration?: unknown;
  audioUrl?: unknown;
  episodeUrl?: unknown;
  imageUrl?: unknown;
};

export function parseRadio4Episodes(json: string): unknown[] {
  let payload: unknown;
  try {
    payload = JSON.parse(json);
  } catch (_error) {
    throw new Error("Invalid Radio4 JSON");
  }
  if (!Array.isArray(payload)) throw new Error("Invalid Radio4 JSON: expected episode array");
  return payload;
}

type PodimoEpisode = { id?: unknown; title?: unknown; description?: unknown; coverImage?: unknown; duration?: unknown; publishedOn?: unknown; playAvailable?: unknown };

export function parsePodimoEpisodes(payload: unknown): unknown[] {
  const episodes = payload && typeof payload === "object" ? (payload as { data?: { episodes?: unknown } }).data?.episodes : null;
  if (!Array.isArray(episodes)) throw new Error("Invalid Podimo GraphQL response: expected episodes array");
  return episodes;
}

export function mapPodimoEpisodes(items: unknown[], config: FeedConfig, now: string) {
  const showUrl = normalizeText(config.podimo_show_url).replace(/\/+$/, "");
  if (!showUrl) throw new Error("Podimo feed missing podimo_show_url");
  const episodes: PodcastEpisodeRow[] = [];
  const errors: Array<Record<string, unknown>> = [];
  const warnings: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  for (const [index, item] of items.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) { errors.push({ index, errors: ["Invalid Podimo episode item"] }); continue; }
    const entry = item as PodimoEpisode;
    const guid = typeof entry.id === "string" ? entry.id.trim() : "";
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    if (!guid || !title || seen.has(guid)) { errors.push({ index, guid: guid || null, title: title || null, errors: [!guid ? "Missing external_guid" : !title ? "Missing title" : "Duplicate GUID in feed"] }); continue; }
    seen.add(guid);
    const published = parsePublishedAt(typeof entry.publishedOn === "string" ? entry.publishedOn : null);
    const duration = typeof entry.duration === "number" ? entry.duration : NaN;
    if (published.warning) warnings.push({ index, guid, warning: published.warning });
    if (!Number.isFinite(duration) || duration < 0) warnings.push({ index, guid, warning: "Invalid duration" });
    // Do not reimport the Radio IIII archive or promote short announcements.
    const recent = config.podimo_recent_releases;
    if (recent && (!published.value || Date.parse(published.value) < Date.parse(recent.since) ||
        !Number.isFinite(duration) || duration < recent.minimum_seconds)) continue;
    const exclusionReason = isTeaserOrTrailerTitle(title) ? "teaser_or_trailer" : null;
    episodes.push({ podcast_key: config.podcast_key, source: config.source, external_guid: guid, external_episode_id: guid, title,
      description: typeof entry.description === "string" ? entry.description : null, published_at: published.value,
      duration_seconds: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : null,
      episode_url: `${showUrl}/episode/${guid}`, audio_url: null,
      image_url: normalizeText(entry.coverImage) || null, is_active: exclusionReason === null,
      metadata: { format: "podimo_graphql", ...(config.auto_podimo ? { catalogue_id: config.podimo_catalogue_id } : {}), podimo_podcast_id: config.podcast_id || null, play_available: entry.playAvailable ?? null, rateable: exclusionReason === null, exclusion_reason: exclusionReason } });
  }
  return { fetched_count: items.length, episodes, errors, warnings, eligibility: getEpisodeFeatureEligibility(episodes, items.length), imported_at: now };
}

function externalEpisodeIdFromGuid(guid: string): string | null {
  return /^\d+$/.test(guid) ? guid : null;
}

export function mapEpisodes(feed: ReturnType<typeof parseFeed>, config: FeedConfig, now: string) {
  const seen = new Set<string>();
  const episodes: PodcastEpisodeRow[] = [];
  const errors: Array<Record<string, unknown>> = [];
  const warnings: Array<Record<string, unknown>> = [];
  const boundary = config.rss_publication_boundary;
  const duplicateGuids = new Set<string>();
  let boundaryExcludedCount = 0;
  if (boundary) {
    const counts = new Map<string, number>();
    for (const item of feed.items) {
      const guid = normalizeText(item.guid);
      if (guid) counts.set(guid, (counts.get(guid) || 0) + 1);
    }
    for (const [guid, count] of counts) if (count > 1) duplicateGuids.add(guid);
  }

  const sourceItems = config.auto_verified_rss
    ? [...feed.items].sort((a, b) => Date.parse(b.pubDate || "") - Date.parse(a.pubDate || "")).slice(0, 50)
    : feed.items;
  sourceItems.forEach((item, index) => {
    const guid = normalizeText(item.guid);
    if (config.reviewed_rss_archive?.manual_guids.includes(guid)) return;
    const title = normalizeText(item.title);
    const duration = parseDuration(item.duration);
    const published = parsePublishedAt(item.pubDate);
    if (boundary) {
      if (!published.value) {
        errors.push({ index, guid: guid || null, title: title || null, errors: ["Missing publication date for bounded RSS identity"] });
        return;
      }
      if (Date.parse(published.value) < Date.parse(`${boundary.not_before}T00:00:00.000Z`)) {
        boundaryExcludedCount += 1;
        return;
      }
      let guidPattern: RegExp;
      try {
        guidPattern = new RegExp(boundary.guid_pattern, "i");
      } catch {
        errors.push({ index, guid: guid || null, title: title || null, errors: ["Invalid bounded RSS GUID pattern"] });
        return;
      }
      if (!guidPattern.test(guid)) {
        errors.push({ index, guid: guid || null, title: title || null, errors: [guid ? "Unverified external_guid format" : "Missing external_guid"] });
        return;
      }
      if (duplicateGuids.has(guid)) {
        errors.push({ index, guid, title: title || null, errors: ["Duplicate GUID in bounded RSS feed"] });
        return;
      }
    }
    if (duration.warning) warnings.push({ index, guid, warning: duration.warning });
    if (published.warning) warnings.push({ index, guid, warning: published.warning });

    const validationErrors = [];
    if (!guid) validationErrors.push("Missing external_guid");
    if (!title) validationErrors.push("Missing title");
    if (guid && seen.has(guid)) validationErrors.push("Duplicate GUID in feed");
    if (validationErrors.length) {
      errors.push({ index, guid: guid || null, title: title || null, errors: validationErrors });
      return;
    }

    seen.add(guid);
    const episodeType = normalizeText(item.episode_type).toLowerCase();
    const exclusionReason = episodeType === "trailer" || isTeaserOrTrailerTitle(title) ? "teaser_or_trailer" : null;
    episodes.push({
      podcast_key: config.podcast_key,
      source: config.source,
      external_guid: guid,
      external_episode_id: externalEpisodeIdFromGuid(guid),
      title,
      description: item.description || null,
      published_at: published.value,
      duration_seconds: duration.value,
      episode_url: normalizeText(item.link) || null,
      // The Mediano site source is metadata-only: never persist an enclosure
      // that could point to subscriber-only audio.
      audio_url: config.metadata_only ? null : normalizeText(item.enclosure_url) || null,
      image_url: normalizeText(item.image_url) || feed.channel.image_url || null,
      is_active: exclusionReason === null,
      metadata: {
        channel_title: feed.channel.title || null,
        feed_url: config.feed_url,
        ...(boundary ? { rss_publication_boundary: boundary.not_before } : {}),
        enclosure_type: item.enclosure_type || null,
        original_pub_date: item.pubDate || null,
        ...(episodeType ? { episode_type: episodeType } : {}),
        ...(config.source === "mediano_site_rss" && config.feed_url === MEDIANO_SITE_RSS_URL && item.categories.length
          ? { rss_categories: item.categories }
          : {}),
        metadata_only: config.metadata_only === true,
        rateable: exclusionReason === null,
        exclusion_reason: exclusionReason
      }
    });
  });

  episodes.sort((a, b) => Date.parse(b.published_at || "1970-01-01") - Date.parse(a.published_at || "1970-01-01"));
  return {
    fetched_count: feed.items.length,
    boundary_excluded_count: boundaryExcludedCount,
    episodes,
    errors,
    warnings,
    eligibility: getEpisodeFeatureEligibility(episodes, feed.items.length),
    imported_at: now
  };
}

function parseRadio4Duration(value: unknown): { value: number | null; warning: string | null } {
  if (value === null || value === undefined || value === "") return { value: null, warning: null };
  const duration = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(duration) || duration < 0) return { value: null, warning: "Invalid duration" };
  return { value: Math.round(duration), warning: null };
}

export function mapRadio4Episodes(episodesInput: unknown[], config: FeedConfig, now: string) {
  const seen = new Set<string>();
  const episodes: PodcastEpisodeRow[] = [];
  const errors: Array<Record<string, unknown>> = [];
  const warnings: Array<Record<string, unknown>> = [];

  episodesInput.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      errors.push({ index, guid: null, title: null, errors: ["Invalid Radio4 episode item"] });
      return;
    }
    const radio4Episode = item as Radio4Episode;
    const guid = normalizeText(radio4Episode.id);
    const title = normalizeText(radio4Episode.title);
    const duration = parseRadio4Duration(radio4Episode.duration);
    const publishedRaw = normalizeText(radio4Episode.published) || null;
    const published = parsePublishedAt(publishedRaw);
    if (duration.warning) warnings.push({ index, guid: guid || null, warning: duration.warning });
    if (published.warning) warnings.push({ index, guid: guid || null, warning: published.warning });

    const validationErrors = [];
    if (!guid) validationErrors.push("Missing external_guid");
    if (!title) validationErrors.push("Missing title");
    if (guid && seen.has(guid)) validationErrors.push("Duplicate GUID in feed");
    if (validationErrors.length) {
      errors.push({ index, guid: guid || null, title: title || null, errors: validationErrors });
      return;
    }

    seen.add(guid);
    const exclusionReason = isTeaserOrTrailerTitle(title) ? "teaser_or_trailer" : null;
    episodes.push({
      podcast_key: config.podcast_key,
      source: config.source,
      external_guid: guid,
      external_episode_id: guid,
      title,
      description: stripHtml(normalizeText(radio4Episode.description)) || null,
      published_at: published.value,
      duration_seconds: duration.value,
      episode_url: normalizeText(radio4Episode.episodeUrl) || null,
      audio_url: normalizeText(radio4Episode.audioUrl) || null,
      image_url: normalizeText(radio4Episode.imageUrl) || null,
      is_active: exclusionReason === null,
      metadata: {
        feed_url: config.feed_url,
        format: "radio4_json",
        original_published: publishedRaw,
        rateable: exclusionReason === null,
        exclusion_reason: exclusionReason
      }
    });
  });

  episodes.sort((a, b) => Date.parse(b.published_at || "1970-01-01") - Date.parse(a.published_at || "1970-01-01"));
  return {
    fetched_count: episodesInput.length,
    episodes,
    errors,
    warnings,
    eligibility: getEpisodeFeatureEligibility(episodes, episodesInput.length),
    imported_at: now
  };
}

export type DrLydEpisode = {
  id?: unknown;
  learnId?: unknown;
  productionNumber?: unknown;
  title?: unknown;
  description?: unknown;
  startTime?: unknown;
  durationMilliseconds?: unknown;
  presentationUrl?: unknown;
  slug?: unknown;
};

export function parseDrLydEpisodes(html: string): unknown[] {
  const match = html.match(
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
  );

  if (!match?.[1]) {
    throw new Error("Invalid DR Lyd page: missing __NEXT_DATA__");
  }

  let payload: any;

  try {
    payload = JSON.parse(match[1]);
  } catch (_error) {
    throw new Error("Invalid DR Lyd __NEXT_DATA__ JSON");
  }

  const groups = payload?.props?.pageProps?.episodesGroups;

  if (!Array.isArray(groups)) {
    throw new Error("Invalid DR Lyd page: missing episode groups");
  }

  return groups.flatMap((group: any) =>
    Array.isArray(group?.items) ? group.items : []
  );
}

function drLydExternalGuid(productionNumber: string): string | null {
  if (!/^\d+$/.test(productionNumber)) return null;

  const value = Number(productionNumber);

  if (!Number.isSafeInteger(value)) return null;

  return String(value + 10000);
}

export function mapDrLydEpisodes(
  episodesInput: unknown[],
  config: FeedConfig,
  now: string
) {
  const seen = new Set<string>();
  const episodes: PodcastEpisodeRow[] = [];
  const errors: Array<Record<string, unknown>> = [];
  const warnings: Array<Record<string, unknown>> = [];

  episodesInput.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      errors.push({ index, errors: ["Invalid DR Lyd episode item"] });
      return;
    }

    const episode = item as DrLydEpisode;
    const productionNumber = normalizeText(episode.productionNumber);
    const guid = drLydExternalGuid(productionNumber);
    const title = normalizeText(episode.title);
    const publishedRaw = normalizeText(episode.startTime) || null;
    const published = parsePublishedAt(publishedRaw);

    const durationMs = Number(episode.durationMilliseconds);
    const durationSeconds =
      Number.isFinite(durationMs) && durationMs >= 0
        ? Math.round(durationMs / 1000)
        : null;

    const validationErrors: string[] = [];

    if (!productionNumber) validationErrors.push("Missing productionNumber");
    if (!guid) validationErrors.push("Invalid productionNumber");
    if (!title) validationErrors.push("Missing title");
    if (guid && seen.has(guid)) validationErrors.push("Duplicate GUID");

    if (validationErrors.length) {
      errors.push({
        index,
        guid,
        title: title || null,
        errors: validationErrors
      });
      return;
    }

    seen.add(guid!);

    const exclusionReason =
      isTeaserOrTrailerTitle(title) ? "teaser_or_trailer" : null;

    episodes.push({
      podcast_key: config.podcast_key,
      source: config.source,
      external_guid: guid!,
      external_episode_id: guid!,
      title,
      description: stripHtml(normalizeText(episode.description)) || null,
      published_at: published.value,
      duration_seconds: durationSeconds,
      episode_url: normalizeText(episode.presentationUrl) || null,
      audio_url: null,
      image_url: null,
      is_active: exclusionReason === null,
      metadata: {
        feed_url: config.feed_url,
        format: "dr_lyd_next_data",
        dr_lyd_episode_id: normalizeText(episode.id) || null,
        dr_lyd_learn_id: normalizeText(episode.learnId) || null,
        dr_lyd_production_number: productionNumber,
        dr_lyd_slug: normalizeText(episode.slug) || null,
        original_start_time: publishedRaw,
        rateable: exclusionReason === null,
        exclusion_reason: exclusionReason
      }
    });
  });

  episodes.sort(
    (a, b) =>
      Date.parse(b.published_at || "1970-01-01") -
      Date.parse(a.published_at || "1970-01-01")
  );

  return {
    fetched_count: episodesInput.length,
    episodes,
    errors,
    warnings,
    eligibility: getEpisodeFeatureEligibility(
      episodes,
      episodesInput.length
    ),
    imported_at: now
  };
}
function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, stableValue(entry)])
    );
  }
  return value ?? null;
}

function stableFieldValue(field: (typeof PERSISTENT_FIELDS)[number], value: unknown): unknown {
  if (field === "published_at" && value) {
    const timestamp = Date.parse(String(value));
    return Number.isNaN(timestamp) ? value : new Date(timestamp).toISOString();
  }
  return stableValue(value);
}

function persistentComparable(row: PodcastEpisodeRow): string {
  return JSON.stringify(
    Object.fromEntries(PERSISTENT_FIELDS.map((field) => [field, stableFieldValue(field, row[field])]))
  );
}

function normalizeCrossSourceEpisodeTitle(value: unknown): string {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("da-DK")
    .replace(/&/g, " og ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasSamePublicationDate(left: string | null, right: string | null): boolean {
  if (!left || !right) return false;
  const leftDate = new Date(left);
  const rightDate = new Date(right);
  if (Number.isNaN(leftDate.getTime()) || Number.isNaN(rightDate.getTime())) return false;
  return leftDate.toISOString().slice(0, 10) === rightDate.toISOString().slice(0, 10);
}

function hasExactCrossSourceEpisodeIdentity(incoming: PodcastEpisodeRow, existing: PodcastEpisodeRow): boolean {
  const incomingTitle = normalizeCrossSourceEpisodeTitle(incoming.title);
  const existingTitle = normalizeCrossSourceEpisodeTitle(existing.title);
  return Boolean(incomingTitle) && incoming.podcast_key === existing.podcast_key &&
    incomingTitle === existingTitle &&
    hasSamePublicationDate(incoming.published_at, existing.published_at);
}

export function classifyEpisodes(mapped: PodcastEpisodeRow[], existing: PodcastEpisodeRow[]) {
  const existingByGuid = new Map(existing.map((row) => [row.external_guid, row]));
  const inserted: PodcastEpisodeRow[] = [];
  const updated: PodcastEpisodeRow[] = [];
  let skipped_count = 0;

  mapped.forEach((episode) => {
    const current = existingByGuid.get(episode.external_guid);
    if (!current) {
      inserted.push(episode);
      return;
    }
    if (persistentComparable(current) !== persistentComparable(episode)) {
      updated.push(episode);
      return;
    }
    skipped_count += 1;
  });

  return { inserted, updated, skipped_count };
}

export function chunk<T>(items: T[], size = BATCH_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function isPublicFeedAddress(address: string): boolean {
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/u.test(address)) {
    const octets = address.split(".").map(Number);
    const [a, b] = octets;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19)));
  }
  if (address.includes(":")) {
    const parts = address.toLowerCase().split(":");
    const first = Number.parseInt(parts[0] || "0", 16);
    const second = Number.parseInt(parts[1] || "0", 16);
    return first >= 0x2000 && first <= 0x3fff && !address.toLowerCase().startsWith("2001:db8:") &&
      !(first === 0x2001 && second <= 0x01ff) && first !== 0x2002;
  }
  return false;
}

export async function fetchAutoVerifiedRssText(url: string, timeoutMs = AUTO_RSS_TIMEOUT_MS): Promise<string> {
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error("Automatic RSS source URL invalid"); }
  const host = parsed.hostname.replace(/^\[|\]$/gu, "").toLowerCase();
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash ||
      (parsed.port && parsed.port !== "443") || /(^|\.)(localhost|local|internal)$/u.test(host) ||
      /^\d+(?:\.\d+){3}$/u.test(host) || host.includes(":")) {
    throw new Error("Automatic RSS source URL is unsafe");
  }
  const deno = (globalThis as unknown as { Deno?: { resolveDns?: (hostname: string, recordType: "A" | "AAAA") => Promise<string[]> } }).Deno;
  if (!deno?.resolveDns) throw new Error("Automatic RSS public DNS verification unavailable");
  let dnsTimer: ReturnType<typeof setTimeout>;
  const resolved = await Promise.race([
    Promise.all(["A", "AAAA"].map(async type => {
      try { return await deno.resolveDns!(host, type as "A" | "AAAA"); }
      catch { return []; }
    })),
    new Promise<string[][]>((_, reject) => {
      dnsTimer = setTimeout(() => reject(new Error("Automatic RSS DNS lookup timed out")), 3000);
    })
  ]).finally(() => clearTimeout(dnsTimer!));
  const addresses = resolved.flat();
  if (!addresses.length || addresses.some(address => !isPublicFeedAddress(address))) {
    throw new Error("Automatic RSS source resolves to a private or unverified network");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: "manual",
      headers: { accept: "application/rss+xml, application/xml, text/xml" } });
    if (response.status >= 300 && response.status < 400) throw new Error("Automatic RSS redirect refused");
    if (!response.ok) throw new Error(`Automatic RSS fetch failed: ${response.status}`);
    const contentType = response.headers.get("content-type")?.toLowerCase() || "";
    if (!/(application\/(?:rss\+xml|xml)|text\/xml)/u.test(contentType)) throw new Error("Automatic RSS response has an untrusted content type");
    const length = Number(response.headers.get("content-length"));
    if (Number.isFinite(length) && length > AUTO_RSS_BODY_LIMIT) throw new Error("Automatic RSS response too large");
    if (!response.body) throw new Error("Automatic RSS response body missing");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > AUTO_RSS_BODY_LIMIT) {
        await reader.cancel();
        throw new Error("Automatic RSS response too large");
      }
      chunks.push(value);
    }
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
    return new TextDecoder().decode(result);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error("Automatic RSS fetch timed out");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchFeedText(
  url: string,
  timeoutMs = FEED_TIMEOUT_MS,
  headers?: HeadersInit
): Promise<string> {
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let retryableTransportFailure = false;
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        ...(headers ? { headers } : {})
      });
      if (!response.ok) {
        const retryableStatus = response.status === 408 || response.status === 429 || response.status >= 500;
        if (retryableStatus && attempt < maxAttempts) {
          await response.body?.cancel();
          await new Promise((resolve) => setTimeout(resolve, 250));
          continue;
        }
        throw new Error(`Feed fetch failed: ${response.status}`);
      }
      return await response.text();
    } catch (error) {
      retryableTransportFailure = error instanceof TypeError ||
        (error instanceof DOMException && error.name === "AbortError");
      if (!retryableTransportFailure || attempt === maxAttempts) {
        if (error instanceof DOMException && error.name === "AbortError") {
          throw new Error("Feed fetch timed out");
        }
        throw error;
      }
    } finally {
      clearTimeout(timer);
    }
    if (retryableTransportFailure) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Feed fetch failed after retry");
}

const DR_LYD_PAGE_HEADERS = {
  Accept: "text/html,application/xhtml+xml",
  "User-Agent": "Podcastlisten Episode Importer (+https://podcastlisten.dk)"
};

// DR ships this public client key to browsers that use its own radio API.
const DR_RADIO_PUBLIC_API_KEY = "6Wkh8s98Afx1ZAaTT4FuWODTmvWGDPpR";

export function fetchDrLydPageText(url: string, timeoutMs = FEED_TIMEOUT_MS): Promise<string> {
  return fetchFeedText(url, timeoutMs, DR_LYD_PAGE_HEADERS);
}

export async function fetchDrRadioApiEpisodes(url: string, timeoutMs = FEED_TIMEOUT_MS): Promise<unknown[]> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.hostname !== "api.dr.dk" || parsed.username || parsed.password) {
    throw new Error("DR radio API URL is not an approved DR endpoint");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "Podcastlisten Episode Importer (+https://podcastlisten.dk)",
        "x-apikey": DR_RADIO_PUBLIC_API_KEY
      }
    });
    if (!response.ok) throw new Error(`DR radio API fetch failed: ${response.status}`);
    const payload = await response.json() as { items?: unknown };
    if (!payload || !Array.isArray(payload.items)) throw new Error("Invalid DR radio API response: missing items");
    return payload.items;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error("DR radio API fetch timed out");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const PODIMO_PAGE_SIZE = 100;
export const MAX_PODIMO_PAGES = 100;

export async function fetchPodimoEpisodes(config: FeedConfig, timeoutMs = FEED_TIMEOUT_MS): Promise<unknown> {
  if (!config.podcast_id) throw new Error("Podimo feed missing podcast_id");
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const episodes: unknown[] = [];
    const seenEpisodeIds = new Set<string>();
    const seenPageSignatures = new Set<string>();
    const expectedShow = config.auto_podimo || config.sladderministeriet || config.podimo_replacement?.show || config.podimo_legacy_bridge?.show;
    const maxPages = expectedShow ? 11 : MAX_PODIMO_PAGES;
    for (let page = 0; page < maxPages; page += 1) {
      const identity = expectedShow && page === 0
        ? 'show: openPodcastById(id: $podcastId, region: "dk") { id title authorName } ' : "";
      const offset = page * PODIMO_PAGE_SIZE;
      const response: Response = await fetch(config.feed_url, { method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ query: "query PodcastEpisodesByPodcastId($podcastId: UUID!, $offset: Int, $limit: Int) { " + identity + "episodes: openPodcastEpisodesByPodcastId(podcastId: $podcastId, offset: $offset, limit: $limit) { id title description coverImage duration publishedOn playAvailable } }", variables: { podcastId: config.podcast_id, offset, limit: PODIMO_PAGE_SIZE } }) });
      if (!response.ok) throw new Error(`Podimo fetch failed: ${response.status}`);
      const payload: { errors?: unknown[]; data?: { show?: { id: string; title: string; authorName: string } } } = await response.json();
      if (Array.isArray(payload?.errors) && payload.errors.length) {
        throw new Error("Podimo GraphQL returned errors");
      }
      if (expectedShow && page === 0 && (payload.data?.show?.id !== config.podcast_id ||
          payload.data?.show?.title !== expectedShow.title || payload.data?.show?.authorName !== expectedShow.author)) {
        throw new Error("Podimo show identity changed");
      }
      const pageEpisodes = parsePodimoEpisodes(payload);
      if (expectedShow && episodes.length + pageEpisodes.length > 1000) throw new Error("Automatic Podimo limit exceeded");
      const pageIds = pageEpisodes.map((episode) => {
        // Preserve invalid entries for the per-item mapper to report and skip.
        if (!episode || typeof episode !== "object" || Array.isArray(episode)) return "";
        const entry = episode as PodimoEpisode;
        return typeof entry.id === "string" ? entry.id.trim() : "";
      });
      const signature = JSON.stringify(pageEpisodes);
      if (pageEpisodes.length && seenPageSignatures.has(signature)) throw new Error("Podimo pagination repeated a page");
      seenPageSignatures.add(signature);
      for (const id of pageIds) {
        if (id && seenEpisodeIds.has(id)) throw new Error("Podimo pagination returned a duplicate episode id");
        if (id) seenEpisodeIds.add(id);
      }
      episodes.push(...pageEpisodes);
      if (config.podimo_recent_releases || pageEpisodes.length < PODIMO_PAGE_SIZE) return { data: { episodes, page_count: page + 1 } };
    }
    throw new Error(`Podimo pagination exceeded ${maxPages} pages`);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error("Podimo fetch timed out");
    throw error;
  } finally { clearTimeout(timer); }
}

// Sladderministeriet is a mixed show. Only the reviewed historical gap and
// future explicitly labelled full episodes can supplement Spreaker.
const seOgHorPrefix = /^se og hør lige her(?: special)?(?: \(\d+\))?\s*[:–—-]\s*\S/iu;
function possibleSeOgHorDuplicate(a: PodcastEpisodeRow, b: PodcastEpisodeRow) {
  const subject = (title: string) => title.replace(/^se og hør lige her(?: special)?(?: \(\d+\))?\s*[:–—-]\s*/iu, "")
    .normalize("NFC").toLowerCase().replace(/[^\p{L}\d]/gu, "");
  const distance = Math.abs(Date.parse(a.published_at || "") - Date.parse(b.published_at || ""));
  // These signals can veto insertion only. They never assign or merge IDs.
  return a.external_guid === b.external_guid || subject(a.title) === subject(b.title) ||
    distance < 30 * 60000 || (a.duration_seconds === b.duration_seconds && distance < 48 * 3600000);
}

export async function seOgHorCandidates(
  config: FeedConfig, episodes: PodcastEpisodeRow[], repository: ImportRepository | undefined,
  now: string, fetchText: (url: string) => Promise<string> = fetchFeedText
) {
  const rss = FEED_CONFIGS.se_og_hor_lige_her;
  const supplement = FEED_CONFIGS.sladderministeriet_se_og_hor;
  if (!repository?.loadPodcastEpisodes || config.podcast_key !== rss.podcast_key) {
    throw new Error("SE og HØR identity inventory required");
  }
  const inventory = await repository.loadPodcastEpisodes(rss.podcast_key);
  if (config.source === rss.source) {
    // When Spreaker catches up, keep the already rated supplemental UUID.
    const extra = inventory.filter(row => row.source === supplement.source);
    return episodes.filter(row => !extra.some(other => possibleSeOgHorDuplicate(row, other)));
  }
  if (config.source !== supplement.source || config.podcast_id !== supplement.podcast_id ||
      !repository.loadAutoFeedGuidOwners) throw new Error("Invalid Sladderministeriet identity");
  const feed = parseFeed(await fetchText(rss.feed_url));
  validateExpectedRssIdentity(feed, rss);
  const primary = mapEpisodes(feed, rss, now);
  if (primary.errors.length || !primary.episodes.length) throw new Error("SE og HØR primary feed incomplete");
  const candidates = episodes.filter(row => {
    const published = Date.parse(row.published_at || "");
    const reviewed = row.external_guid === "df5f2416-3442-51d9-a7f1-f96a4118635d" &&
      published === Date.parse("2026-03-05T13:19:06Z") && row.duration_seconds === 2415;
    return row.is_active && row.metadata.play_available === true && seOgHorPrefix.test(row.title) &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(row.external_guid) &&
      (reviewed || (published >= Date.parse("2026-12-20T00:00:00Z") &&
        published <= Date.parse(now) - 48 * 3600000 && (row.duration_seconds || 0) >= 300));
  });
  const known = inventory.concat(primary.episodes);
  const gaps = candidates.filter(row => !known.some(other => possibleSeOgHorDuplicate(row, other)) &&
    !candidates.some(other => other !== row && possibleSeOgHorDuplicate(row, other)));
  if (gaps.length && (await repository.loadAutoFeedGuidOwners(gaps.map(row => row.external_guid))).length) {
    throw new Error("Sladderministeriet GUID already owned");
  }
  return gaps;
}

export async function runEpisodeImport(options: {
  feedKey: string;
  repository: ImportRepository;
  feedConfigs?: FeedConfigMap;
  fetchText?: (url: string) => Promise<string>;
  fetchPodimo?: (config: FeedConfig) => Promise<unknown>;
  now?: () => string;
}) {
  const startedAt = Date.now();
  const now = options.now || (() => new Date().toISOString());
  const feedConfigs = options.feedConfigs || FEED_CONFIGS;
  const config = feedConfigs[options.feedKey];
  if (!config) throw Object.assign(new Error("Unknown feed config"), { status: 400 });
  if (config.enabled === false) {
    throw Object.assign(new Error("Feed import is disabled"), { status: 403 });
  }

  const importRun = await options.repository.createImportRun({
    source: config.source,
    podcast_key: config.podcast_key,
    status: "running",
    started_at: now()
  });

  try {
    let mapped: ReturnType<typeof mapPodimoEpisodes>;
    let drRadioApiFallbackUsed = false;
    if (config.format === "podimo_graphql") {
      mapped = mapPodimoEpisodes(
        parsePodimoEpisodes(await (options.fetchPodimo || fetchPodimoEpisodes)(config)),
        config,
        now()
      );
    } else if (config.format === "dr_lyd_next_data" && !options.fetchText) {
      try {
        mapped = mapDrLydEpisodes(parseDrLydEpisodes(await fetchDrLydPageText(config.feed_url)), config, now());
      } catch (error) {
        const isForbidden = error instanceof Error && error.message === "Feed fetch failed: 403";
        if (!isForbidden || !config.dr_radio_api_url) throw error;
        const apiEpisodes = await fetchDrRadioApiEpisodes(config.dr_radio_api_url);
        mapped = mapDrLydEpisodes(apiEpisodes, config, now());
        drRadioApiFallbackUsed = true;
      }
    } else {
      const fetcher = options.fetchText || (config.auto_verified_rss ? fetchAutoVerifiedRssText : fetchFeedText);
      const fetchUrl = config.format === "frihedsbrevet_article_json"
        ? frihedsbrevetArticleArchivePageUrl(1)
        : config.format === "frihedsbrevet_podcast_json"
        ? FRIHEDSBREVET_PODCASTS.find((entry) => entry.slug === config.frihedsbrevet_podcast_slug)?.overviewUrl || config.feed_url
        : config.feed_url;
      const content = options.fetchText
        ? await options.fetchText(fetchUrl)
        : await fetcher(fetchUrl);
      if (config.format === "fri_mads_article_json") {
        mapped = parseFriMadsArticleSidecar(content, config, now());
      } else if (config.format === "frihedsbrevet_article_json") {
        const newsletter = FRIHEDSBREVET_NEWSLETTERS.find((entry) => entry.slug === config.frihedsbrevet_newsletter_slug);
        if (!newsletter) throw new Error("Frihedsbrevet newsletter config is invalid");
        mapped = parseFrihedsbrevetNewsletterArchivePage(content, config, newsletter, now());
        for (let page = 2; !mapped.episodes.length && page <= 20; page += 1) {
          const archivePage = await fetcher(frihedsbrevetArticleArchivePageUrl(page));
          mapped = parseFrihedsbrevetNewsletterArchivePage(archivePage, config, newsletter, now());
        }
        if (!mapped.episodes.length) throw new Error(`Frihedsbrevet ${newsletter.displayName} archive has no current articles`);
      } else if (config.format === "frihedsbrevet_podcast_json") {
        const podcast = FRIHEDSBREVET_PODCASTS.find((entry) => entry.slug === config.frihedsbrevet_podcast_slug);
        if (!podcast) throw new Error("Frihedsbrevet podcast config is invalid");
        const archive = parseFrihedsbrevetPodcastArchive(content, podcast);
        mapped = parseFrihedsbrevetPodcastSidecar(JSON.stringify(buildFrihedsbrevetPodcastSidecar(archive, podcast)), config, podcast, now());
      } else if (config.format === "apple_podcasts_html") {
        mapped = await mapApplePodcastHtmlEpisodes({
          showHtml: content,
          config,
          fetchText: options.fetchText || (config.auto_verified_rss ? fetchAutoVerifiedRssText : fetchFeedText),
          now: now()
        });
      } else if (config.format === "radio4_json") {
        mapped = mapRadio4Episodes(parseRadio4Episodes(content), config, now());
      } else if (config.format === "dr_lyd_next_data") {
        mapped = mapDrLydEpisodes(parseDrLydEpisodes(content), config, now());
      } else {
        const feed = parseFeed(content);
        validateExpectedRssIdentity(feed, config);
        mapped = mapEpisodes(feed, config, now());
      }
    }
    if (config.podimo_replacement && mapped.errors.length) throw new Error("Podimo replacement feed contains invalid episodes");
    if (config.manual_identity_links || config.podimo_replacement) {
      const reconciled = await syncManualPodimoEpisodes(mapped.episodes, config, options.repository);
      const error_count = reconciled.error_count + mapped.errors.length;
      const status = error_count || mapped.warnings.length ? "partial" as const : "success" as const;
      const details = { ...reconciled.details, feed: options.feedKey, invalid_item_count: mapped.errors.length,
        skipped_invalid_episode: mapped.errors, warnings: mapped.warnings };
      const summary: ImportSummary = { ...reconciled, status, source: config.source, podcast_key: config.podcast_key,
        fetched_count: mapped.fetched_count, error_count, runtime_ms: Date.now() - startedAt, details };
      await options.repository.updateImportRun(importRun.id, { finished_at: now(), status,
        fetched_count: summary.fetched_count, inserted_count: summary.inserted_count, updated_count: summary.updated_count,
        skipped_count: summary.skipped_count, error_count, details });
      return summary;
    }
    const beforeSupplementFilter = mapped.episodes.length;
    let legacyBridgePlan;
    if (config.podimo_legacy_bridge) {
      if (mapped.errors.length || mapped.warnings.length) throw new Error("Podimo legacy bridge contains invalid episodes");
      const bridged = await preparePodimoLegacyBridge(mapped.episodes, config, options.repository);
      mapped.episodes = bridged.episodes;
      legacyBridgePlan = bridged.plan;
    }
    if (config.sladderministeriet || config.source === FEED_CONFIGS.se_og_hor_lige_her.source) {
      mapped.episodes = await seOgHorCandidates(config, mapped.episodes, options.repository, now(), options.fetchText);
    }
    const routing = routeEpisodes(mapped.episodes, config);
    if (config.auto_podimo || config.auto_verified_rss || config.reviewed_rss_archive) {
      const preflight = await preflightAutoFeedIdentity(config, routing.episodes, options.repository);
      if (preflight.status === "blocked") {
        throw new Error(`Automatic ${config.auto_podimo ? 'Podimo' : 'RSS'} identity preflight blocked: ${preflight.reason}; no episodes imported`);
      }
    }
    const existing = await options.repository.loadExistingEpisodes(
      config.source,
      routing.episodes.map((episode) => episode.external_guid),
      routing.episodes.map((episode) => episode.episode_url).filter((url): url is string => Boolean(url)),
      config.dedupe_by_episode_url_with_sources,
      [...new Set(routing.episodes.map((episode) => episode.podcast_key))],
      config.dedupe_by_episode_url_globally === true
    );
    if (config.sheet_feed_change || config.podimo_history_overlap_minimum) {
      const guids = new Set(routing.episodes.map(episode => episode.external_guid));
      const overlap = new Set(existing
        .filter(episode => episode.source === config.source && episode.podcast_key === config.podcast_key && guids.has(episode.external_guid))
        .map(episode => episode.external_guid));
      const minimum = config.sheet_feed_change?.minimum_guid_overlap || config.podimo_history_overlap_minimum || 0;
      if (overlap.size < minimum) {
        const provider = config.podimo_history_overlap_minimum ? "Podimo" : "Sheet RSS";
        throw new Error(`${provider} identity review required: ${overlap.size} exact historical GUID matches; ${minimum} required`);
      }
    }
    const episodesForClassification =
      config.format === "dr_lyd_next_data"
        ? routing.episodes.map((episode) => {
            const current = existing.find(
              (row) => row.external_guid === episode.external_guid
            );

            if (!current) return episode;

            return {
              ...episode,
              audio_url: episode.audio_url || current.audio_url,
              image_url: episode.image_url || current.image_url,
              metadata: {
                ...(current.metadata || {}),
                ...(episode.metadata || {})
              }
            };
          })
        : routing.episodes;

    const transitionCrossSourceDuplicates = new Set<string>();
    const transitionUnresolvedEpisodes = new Set<string>();
    if (config.podimo_transition) {
      const transition = config.podimo_transition;
      const byPodimoGuid = new Map(transition.crosswalk.map(entry => [entry.podimo_guid, entry.legacy_guid]));
      const uniqueLegacyGuids = new Set(transition.crosswalk.map(entry => entry.legacy_guid));
      if (byPodimoGuid.size !== transition.crosswalk.length || uniqueLegacyGuids.size !== transition.crosswalk.length) {
        throw new Error("Podimo transition identity review required: duplicate crosswalk identities");
      }
      for (const entry of transition.crosswalk) {
        const historical = existing.filter(row =>
          row.source === transition.historical_source &&
          row.podcast_key === config.podcast_key &&
          row.external_guid === entry.legacy_guid
        );
        if (historical.length !== 1) {
          throw new Error("Podimo transition identity review required: historical crosswalk row missing or duplicated");
        }
      }
      const approvedNewGuids = new Set(transition.initial_new_guids);
      const unresolvedGuids = new Set(transition.unresolved_guids);
      const futureSequenceMatch = (title: string): [number, number] | null => {
        const match = title.match(/^S(\d+)\s*[-–.]?\s*E(\d+)\b/i);
        return match ? [Number(match[1]), Number(match[2])] : null;
      };
      for (const episode of episodesForClassification) {
        if (byPodimoGuid.has(episode.external_guid)) {
          transitionCrossSourceDuplicates.add(episode.external_guid);
          continue;
        }
        if (unresolvedGuids.has(episode.external_guid)) {
          transitionUnresolvedEpisodes.add(episode.external_guid);
          continue;
        }
        if (approvedNewGuids.has(episode.external_guid)) continue;
        const sequence = futureSequenceMatch(episode.title);
        const afterLastKnown = sequence &&
          (sequence[0] > 5 || (sequence[0] === 5 && sequence[1] > 8));
        const publication = episode.published_at ? Date.parse(episode.published_at) : Number.NaN;
        const cutoff = Date.parse(transition.future_episode_not_before);
        if (!afterLastKnown || !Number.isFinite(publication) || !Number.isFinite(cutoff) || publication < cutoff) {
          throw new Error("Podimo transition identity review required: unreviewed historical episode");
        }
      }
    }

    const existingByGuid = new Map(existing.filter((episode) => episode.source === config.source).map((episode) => [episode.external_guid, episode]));
    const existingCrossSourceEpisodes = existing
      .filter((episode) => episode.source !== config.source && episode.episode_url);
    const existingByEpisodeUrl = new Map(existingCrossSourceEpisodes.map((episode) => [episode.episode_url!, episode]));
    const crossSourceUrlDuplicates = episodesForClassification.filter((episode) => {
      const current = episode.episode_url ? existingByEpisodeUrl.get(episode.episode_url) : null;
      return current && current.podcast_key === episode.podcast_key;
    });
    const crossSourceUrlConflicts = episodesForClassification.filter((episode) => {
      const current = episode.episode_url ? existingByEpisodeUrl.get(episode.episode_url) : null;
      return current && current.podcast_key !== episode.podcast_key;
    });
    const sameSourceUrlIdentityConflicts = config.dedupe_by_episode_url_globally
      ? episodesForClassification.filter((episode) => episode.episode_url && existing.some((current) =>
          current.source === config.source && current.episode_url === episode.episode_url &&
          (current.podcast_key !== episode.podcast_key || current.external_guid !== episode.external_guid)
        ))
      : [];
    const crossSourceIdentityDuplicates = episodesForClassification.filter((episode) =>
      existingCrossSourceEpisodes.some((current) => hasExactCrossSourceEpisodeIdentity(episode, current))
    );

    // A manually created catalogue episode is a permanent identity. Match only
    // exact normalized episode fingerprints inside the already-routed podcast;
    // never fuzzy-match across podcasts. If exactly one manual row matches,
    // enrich that UUID with feed metadata and suppress the competing feed row.
    const existingManualCatalogueEpisodes = existing.filter((episode) =>
      isManualCatalogueIdentity(episode) && episode.is_active !== false
    );
    const manualIdentityMatches = episodesForClassification
      .filter((episode) => isRateableEpisode(episode))
      .map((episode) => ({
      episode,
      matches: existingManualCatalogueEpisodes.filter((current) =>
        current.podcast_key === episode.podcast_key &&
        manualEpisodeIdentityMatches(current.title, episode.title)
      )
    }));
    const manualIdentityDuplicates = manualIdentityMatches.filter(({ matches }) => matches.length === 1);
    const manualIdentityConflicts = manualIdentityMatches.filter(({ matches }) => matches.length > 1);
    let manualMergedCount = 0;
    let manualMergeErrors = 0;

    for (const { episode, matches } of manualIdentityDuplicates) {
      const current = matches[0];
      if (!options.repository.updateEpisodeMetadata) {
        manualMergeErrors += 1;
        continue;
      }
      try {
        await options.repository.updateEpisodeMetadata(current, {
          ...current,
          description: episode.description || current.description,
          published_at: episode.published_at || current.published_at,
          duration_seconds: episode.duration_seconds ?? current.duration_seconds,
          episode_url: episode.episode_url || current.episode_url,
          audio_url: episode.audio_url || current.audio_url,
          image_url: episode.image_url || current.image_url,
          metadata: {
            ...(current.metadata || {}),
            ...(episode.metadata || {}),
            manual_catalogue: true,
            manual_episode_key: current.external_episode_id || current.external_guid,
            identity_version: normalizeText(current.metadata?.identity_version) || "manual_catalogue_v1",
            rateable: true,
            exclusion_reason: null,
            linked_feed_source: episode.source,
            linked_external_guid: episode.external_guid
          }
        });
        manualMergedCount += 1;
      } catch (_error) {
        manualMergeErrors += 1;
      }
    }

    if (manualIdentityConflicts.length || manualMergeErrors) {
      console.warn("[episode-import] manual catalogue identity review required", JSON.stringify({
        source: config.source,
        ambiguous_manual_identity_count: manualIdentityConflicts.length,
        manual_merge_error_count: manualMergeErrors,
        ambiguous_manual_identities: manualIdentityConflicts.slice(0, 10).map(({ episode, matches }) => ({
          external_guid: episode.external_guid,
          title: episode.title,
          podcast_key: episode.podcast_key,
          candidate_ids: matches.map((current) => current.id)
        }))
      }));
    }

    const routingConflicts = config.routes?.length
      ? episodesForClassification.filter((episode) => {
          const current = existingByGuid.get(episode.external_guid);
          return current && current.podcast_key !== episode.podcast_key;
        })
      : [];
    const manualDuplicateGuids = new Set(manualIdentityDuplicates.map(({ episode }) => episode.external_guid));
    const manualConflictGuids = new Set(manualIdentityConflicts.map(({ episode }) => episode.external_guid));
    const unsafeEpisodes = routingConflicts.concat(crossSourceUrlConflicts, sameSourceUrlIdentityConflicts);
    const safeEpisodesForClassification = unsafeEpisodes.length || crossSourceUrlDuplicates.length || crossSourceIdentityDuplicates.length || manualDuplicateGuids.size || manualConflictGuids.size || transitionCrossSourceDuplicates.size || transitionUnresolvedEpisodes.size
      ? episodesForClassification.filter((episode) =>
          !unsafeEpisodes.some((conflict) => conflict.external_guid === episode.external_guid) &&
          !crossSourceUrlDuplicates.some((duplicate) => duplicate.external_guid === episode.external_guid) &&
          !crossSourceIdentityDuplicates.some((duplicate) => duplicate.external_guid === episode.external_guid) &&
          !manualDuplicateGuids.has(episode.external_guid) &&
          !manualConflictGuids.has(episode.external_guid) &&
          !transitionCrossSourceDuplicates.has(episode.external_guid) &&
          !transitionUnresolvedEpisodes.has(episode.external_guid)
        )
      : episodesForClassification;
    if (routing.report && (routing.report.unmatched.length || routing.report.ambiguous.length || routing.report.known_no_destination.length || routingConflicts.length || crossSourceUrlConflicts.length)) {
      console.warn("[episode-import] routing review required", JSON.stringify({
        source: config.source,
        unmatched: routing.report.unmatched,
        ambiguous: routing.report.ambiguous,
        known_no_destination: routing.report.known_no_destination,
        routing_conflicts: routingConflicts.map((episode) => ({
          external_guid: episode.external_guid,
          title: episode.title,
          requested_podcast_key: episode.podcast_key,
          existing_podcast_key: existingByGuid.get(episode.external_guid)?.podcast_key || null
        })),
        cross_source_url_conflicts: crossSourceUrlConflicts.map((episode) => ({
          external_guid: episode.external_guid,
          title: episode.title,
          episode_url: episode.episode_url,
          existing_podcast_key: existingByEpisodeUrl.get(episode.episode_url || "")?.podcast_key || null
        }))
      }));
    }
    const classified = classifyEpisodes(
      safeEpisodesForClassification,
      existing.filter((episode) => episode.source === config.source),
    );
    const writeRows = classified.inserted.concat(classified.updated);
    const batches = chunk(writeRows);
    let batchErrors = 0;

    for (const batch of batches) {
      try {
        await options.repository.upsertEpisodes(batch);
      } catch (_error) {
        batchErrors += batch.length;
      }
    }

    const itemErrors = mapped.errors.length;
    const routingConflictCount = routingConflicts.length + crossSourceUrlConflicts.length;
    const unmatchedCount = routing.report?.unmatched.length || 0;
    const ambiguousCount = routing.report?.ambiguous.length || 0;
    const transitionReviewCount = transitionUnresolvedEpisodes.size;
    const routingIssueCount = unmatchedCount + ambiguousCount + routingConflictCount +
      sameSourceUrlIdentityConflicts.length + manualIdentityConflicts.length + transitionReviewCount;
    const error_count = itemErrors + batchErrors + routingIssueCount + manualMergeErrors;
    const hasWarnings = mapped.warnings.length > 0;
    const activeRateableEpisodeCount = config.routes?.length
      ? getEpisodeFeatureEligibility(routing.episodes).activeRateableEpisodes
      : mapped.eligibility.activeRateableEpisodes;
    const noActiveFullEpisodes = activeRateableEpisodeCount === 0;
    const status = routingIssueCount > 0
      ? "partial"
      : error_count > 0
        ? (writeRows.length > batchErrors ? "partial" : "failed")
        : hasWarnings || noActiveFullEpisodes ? "partial" : "success";
    const summary: ImportSummary = {
      status,
      source: config.source,
      podcast_key: config.podcast_key,
      fetched_count: mapped.fetched_count,
      inserted_count: classified.inserted.length - Math.min(batchErrors, classified.inserted.length),
      updated_count: classified.updated.length - Math.max(0, batchErrors - classified.inserted.length) + manualMergedCount,
      skipped_count: classified.skipped_count + (beforeSupplementFilter - mapped.episodes.length) + transitionCrossSourceDuplicates.size + transitionUnresolvedEpisodes.size,
      error_count,
      runtime_ms: Date.now() - startedAt,
      details: {
        feed: options.feedKey,
        ...(legacyBridgePlan ? { legacy_bridge_plan: legacyBridgePlan } : {}),
        feed_url: config.feed_url,
        feed_format: config.format || "rss",
        ...(config.format === "dr_lyd_next_data" ? { dr_radio_api_fallback_used: drRadioApiFallbackUsed } : {}),
        batch_count: batches.length,
        ...(config.rss_publication_boundary ? {
          boundary_excluded_count: "boundary_excluded_count" in mapped ? mapped.boundary_excluded_count : 0
        } : {}),
        warning_count: mapped.warnings.length + (noActiveFullEpisodes ? 1 : 0),
        health_warning: noActiveFullEpisodes ? "no_active_full_episodes" : null,
        podimo_transition_cross_source_duplicate_count: transitionCrossSourceDuplicates.size,
        podimo_transition_unresolved_identity_count: transitionUnresolvedEpisodes.size,
        podimo_transition_identity_review_required: transitionReviewCount > 0,
        same_source_episode_url_identity_conflict_count: sameSourceUrlIdentityConflicts.length,
        manual_catalogue_merge_count: manualMergedCount,
        manual_catalogue_merge_error_count: manualMergeErrors,
        manual_catalogue_conflict_count: manualIdentityConflicts.length,
        invalid_item_count: itemErrors,
        excluded_entry_count: config.routes?.length
          ? getEpisodeFeatureEligibility(routing.episodes).excludedEntries
          : mapped.eligibility.excludedEntries,
        active_rateable_episode_count: config.routes?.length
          ? getEpisodeFeatureEligibility(routing.episodes).activeRateableEpisodes
          : mapped.eligibility.activeRateableEpisodes,
        episode_feature_enabled: config.routes?.length
          ? getEpisodeFeatureEligibility(routing.episodes).episodeFeatureEnabled
          : mapped.eligibility.episodeFeatureEnabled,
        routing: routing.report
          ? {
              routed_count: routing.report.routed_count,
              route_counts: routing.report.route_counts,
              known_no_destination_counts: routing.report.known_no_destination_counts,
              unmatched_count: routing.report.unmatched.length,
              ambiguous_count: routing.report.ambiguous.length,
              known_no_destination_count: routing.report.known_no_destination.length,
              unmatched: routing.report.unmatched.slice(0, 10),
              ambiguous: routing.report.ambiguous.slice(0, 10),
              known_no_destination: routing.report.known_no_destination.slice(0, 10),
              routing_conflict_count: routingConflictCount,
              routing_conflicts: routingConflicts.slice(0, 10).map((episode) => ({
                external_guid: episode.external_guid,
                title: episode.title,
                requested_podcast_key: episode.podcast_key,
                existing_podcast_key: existingByGuid.get(episode.external_guid)?.podcast_key || null
              })),
              cross_source_url_duplicate_count: crossSourceUrlDuplicates.length,
              cross_source_url_conflict_count: crossSourceUrlConflicts.length,
              cross_source_identity_duplicate_count: crossSourceIdentityDuplicates.length,
            }
          : undefined,
        errors: mapped.errors.slice(0, 5),
        warnings: mapped.warnings.slice(0, 5)
      }
    };

    try {
      await options.repository.updateImportRun(importRun.id, {
      finished_at: now(),
      status,
      fetched_count: summary.fetched_count,
      inserted_count: summary.inserted_count,
      updated_count: summary.updated_count,
      skipped_count: summary.skipped_count,
      error_count: summary.error_count,
      error_message: error_count ? "Import completed with errors" : null,
      details: summary.details
      });
    } catch (_error) {
      return {
        ...summary,
        status: "failed" as const,
        error_count: summary.error_count + 1,
        error: "Import log update failed"
      };
    }

    return summary;
  } catch (error) {
    const message = safeErrorMessage(error);
    const failed: ImportSummary = {
      status: "failed",
      source: config.source,
      podcast_key: config.podcast_key,
      fetched_count: 0,
      inserted_count: 0,
      updated_count: 0,
      skipped_count: 0,
      error_count: 1,
      runtime_ms: Date.now() - startedAt,
      error: message
    };
    try {
      await options.repository.updateImportRun(importRun.id, {
        finished_at: now(),
        status: "failed",
        fetched_count: 0,
        inserted_count: 0,
        updated_count: 0,
        skipped_count: 0,
        error_count: 1,
        error_message: message,
        details: {
          feed: options.feedKey,
          ...(config.sheet_feed_change ? {
            identity_review_required: message.includes("Sheet RSS identity review required"),
            sheet_feed_change: config.sheet_feed_change
          } : {}),
          ...(config.podimo_history_overlap_minimum ? {
            identity_review_required: message.includes("Podimo identity review required"),
            podimo_history_overlap_minimum: config.podimo_history_overlap_minimum,
            podimo_podcast_id: config.podcast_id
          } : {}),
          ...(config.podimo_transition ? {
            podimo_transition_identity_review_required: message.includes("Podimo transition identity review required"),
            podimo_podcast_id: config.podcast_id
          } : {})
        }
      });
    } catch (_error) {
      failed.error = "Import failed and import log update failed";
    }
    return failed;
  }
}

function failedImportSummary(feedKey: string, error: unknown, feedConfigs: FeedConfigMap): ImportSummary {
  const config = feedConfigs[feedKey];
  return {
    status: "failed",
    source: config?.source || feedKey,
    podcast_key: config?.podcast_key || feedKey,
    fetched_count: 0,
    inserted_count: 0,
    updated_count: 0,
    skipped_count: 0,
    error_count: 1,
    runtime_ms: 0,
    error: safeErrorMessage(error)
  };
}

// Imports in small batches to keep the all-feeds cron invocation bounded while
// avoiding an unthrottled burst of RSS and database requests. A failed feed is
// converted to its own summary so later batches always continue.
export async function runEpisodeImports(options: {
  feedKeys?: string[];
  repository: ImportRepository;
  feedConfigs?: FeedConfigMap;
  fetchText?: (url: string) => Promise<string>;
  fetchPodimo?: (config: FeedConfig) => Promise<unknown>;
  now?: () => string;
  concurrency?: number;
}): Promise<AllFeedsImportSummary> {
  const startedAt = Date.now();
  const feedConfigs = options.feedConfigs || FEED_CONFIGS;
  const requestedFeedKeys = options.feedKeys || Object.entries(feedConfigs)
    .filter(([, config]) => config.enabled !== false)
    .map(([feedKey]) => feedKey);
  const feedKeys = [...new Set(requestedFeedKeys)].filter((feedKey) => Boolean(feedConfigs[feedKey]));
  const concurrency = Math.max(1, Math.min(Math.floor(options.concurrency || 3), feedKeys.length || 1));
  const feeds: ImportSummary[] = [];

  for (let index = 0; index < feedKeys.length; index += concurrency) {
    const batch = feedKeys.slice(index, index + concurrency);
    const summaries = await Promise.all(
      batch.map(async (feedKey) => {
        try {
          return await runEpisodeImport({
            feedKey,
            repository: options.repository,
            feedConfigs,
            fetchText: options.fetchText,
            fetchPodimo: options.fetchPodimo,
            now: options.now
          });
        } catch (error) {
          return failedImportSummary(feedKey, error, feedConfigs);
        }
      })
    );
    feeds.push(...summaries);
  }

  const successful_feed_count = feeds.filter((summary) => summary.status === "success").length;
  const partial_feed_count = feeds.filter((summary) => summary.status === "partial").length;
  const failed_feed_count = feeds.filter((summary) => summary.status === "failed").length;
  const status =
    failed_feed_count === feeds.length ? "failed" :
    failed_feed_count > 0 || partial_feed_count > 0 ? "partial" :
    "success";

  return {
    status,
    feed_count: feeds.length,
    successful_feed_count,
    partial_feed_count,
    failed_feed_count,
    runtime_ms: Date.now() - startedAt,
    feeds
  };
}

export function selectAppleFeedKeys(feedConfigs: FeedConfigMap): string[] {
  return Object.entries(feedConfigs)
    .filter(([, config]) => config.enabled !== false && config.format === "apple_podcasts_html")
    .map(([feedKey]) => feedKey);
}

// Normal all-feed requests intentionally exclude Apple HTML feeds even if a
// future configuration accidentally marks one enabled. Sorting by the raw key
// avoids locale-dependent ordering changes between Edge Function workers.
export function selectNormalFeedKeys(feedConfigs: FeedConfigMap): string[] {
  return Object.entries(feedConfigs)
    .filter(([, config]) => config.enabled !== false && config.format !== "apple_podcasts_html")
    .map(([feedKey]) => feedKey)
    .sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
}

export function selectNormalFeedShard(
  feedConfigs: FeedConfigMap,
  shardIndex: number,
  shardCount: number
): string[] {
  if (!Number.isInteger(shardIndex) || !Number.isInteger(shardCount) || shardCount < 1 || shardIndex < 0 || shardIndex >= shardCount) {
    throw Object.assign(new Error("Invalid all-feed shard"), { status: 400 });
  }
  return selectNormalFeedKeys(feedConfigs).filter((_, index) => index % shardCount === shardIndex);
}
