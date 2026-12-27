import { preparePodimoSync } from "./manual-podimo.ts";
import { preparePodimoLegacyBridge } from "./podimo-legacy-bridge.ts";
import { mapApplePodcastHtmlEpisodes } from "./apple-podcasts.ts";
import { seOgHorCandidates, fetchFeedText, fetchPodimoEpisodes, mapEpisodes, mapPodimoEpisodes, parseFeed, parsePodimoEpisodes, preflightAutoFeedIdentity, routeEpisodes, validateExpectedRssIdentity, type ImportRepository } from "./core.ts";
import type { FeedConfig, FeedConfigMap } from "./feed-config.ts";
import { parseFriMadsArticleSidecar } from "./fri-mads-articles.ts";
import { frihedsbrevetArticleArchivePageUrl, parseFrihedsbrevetNewsletterArchivePage } from "./frihedsbrevet-newsletters.mjs";
import { buildFrihedsbrevetPodcastSidecar, parseFrihedsbrevetPodcastArchive, parseFrihedsbrevetPodcastSidecar } from "./frihedsbrevet-podcasts.mjs";

const SAMPLE_SIZE = 5;

export function dryRunConfigError(feedKey: string, config: FeedConfig | undefined): string | null {
  if (feedKey === "all" || feedKey === "apple_all") return "Dry run requires a single feed";
  if (!config || (config.format !== "apple_podcasts_html" && config.format !== "podimo_graphql" && config.format !== "rss" && config.format !== "fri_mads_article_json" && config.format !== "frihedsbrevet_article_json" && config.format !== "frihedsbrevet_podcast_json")) {
    return "Dry run is not available for this feed format";
  }
  return null;
}

export async function runFrihedsbrevetPodcastDryRun(
  config: FeedConfig,
  podcast: (typeof import("./frihedsbrevet-podcasts.mjs").FRIHEDSBREVET_PODCASTS)[number],
  fetchText: (url: string) => Promise<string> = fetchFeedText,
  now = new Date().toISOString()
) {
  const archive = parseFrihedsbrevetPodcastArchive(await fetchText(podcast.overviewUrl), podcast);
  const sidecar = buildFrihedsbrevetPodcastSidecar(archive, podcast);
  const mapped = parseFrihedsbrevetPodcastSidecar(JSON.stringify(sidecar), config, podcast, now);
  return {
    status: "success",
    source: config.source,
    podcast_key: config.podcast_key,
    format: config.format,
    fetched_count: mapped.fetched_count,
    valid_count: mapped.episodes.length,
    error_count: 0,
    warning_count: 0,
    database_writes: 0,
    episode_imports: 0,
    handoff_date: podcast.minimumImportDate,
    episodes: mapped.episodes.map((episode) => ({
      external_guid: episode.external_guid,
      external_episode_id: episode.external_episode_id,
      title: episode.title,
      published_at: episode.published_at,
      episode_url: episode.episode_url,
      audio_url: episode.audio_url,
      duration_seconds: episode.duration_seconds,
      rateable: episode.metadata.rateable,
      access_type: episode.metadata.access_type
    }))
  };
}

export async function runFrihedsbrevetNewsletterDryRun(
  config: FeedConfig,
  newsletter: { podcastKey: string; slug: string; displayName: string; source: string; overviewUrl: string; feedUrl: string },
  fetchText: (url: string) => Promise<string> = fetchFeedText,
  now = new Date().toISOString()
) {
  let mapped = parseFrihedsbrevetNewsletterArchivePage(await fetchText(frihedsbrevetArticleArchivePageUrl(1)), config, newsletter, now);
  for (let page = 2; !mapped.episodes.length && page <= 20; page += 1) {
    mapped = parseFrihedsbrevetNewsletterArchivePage(await fetchText(frihedsbrevetArticleArchivePageUrl(page)), config, newsletter, now);
  }
  if (!mapped.episodes.length) throw new Error(`Frihedsbrevet ${newsletter.displayName} archive has no current articles`);
  return {
    status: "success",
    source: config.source,
    podcast_key: config.podcast_key,
    format: config.format,
    fetched_count: mapped.fetched_count,
    valid_count: mapped.episodes.length,
    error_count: 0,
    warning_count: 0,
    database_writes: 0,
    episode_imports: 0,
    episodes: mapped.episodes.slice(0, SAMPLE_SIZE).map((episode) => ({
      external_guid: episode.external_guid,
      title: episode.title,
      published_at: episode.published_at,
      episode_url: episode.episode_url,
      audio_url: episode.audio_url,
      rateable: episode.metadata.rateable,
      access_type: episode.metadata.access_type
    }))
  };
}

export async function runFriMadsArticleDryRun(
  config: FeedConfig,
  fetchText: (url: string) => Promise<string> = fetchFeedText,
  now = new Date().toISOString()
) {
  const mapped = parseFriMadsArticleSidecar(await fetchText(config.feed_url), config, now);
  return {
    status: "success",
    source: config.source,
    podcast_key: config.podcast_key,
    format: config.format,
    fetched_count: mapped.fetched_count,
    valid_count: mapped.episodes.length,
    error_count: 0,
    warning_count: 0,
    database_writes: 0,
    episode_imports: 0,
    episodes: mapped.episodes.map((episode) => ({
      external_guid: episode.external_guid,
      title: episode.title,
      published_at: episode.published_at,
      episode_url: episode.episode_url,
      audio_url: episode.audio_url,
      duration_seconds: episode.duration_seconds,
      rateable: episode.metadata.rateable,
      access_type: episode.metadata.access_type
    }))
  };
}

export async function runRssDryRun(
  config: FeedConfig,
  fetchText: (url: string) => Promise<string> = fetchFeedText,
  now = new Date().toISOString(),
  options: { repository?: ImportRepository; feedConfigs?: FeedConfigMap } = {}
) {
  const feed = parseFeed(await fetchText(config.feed_url));
  validateExpectedRssIdentity(feed, config);
  const mapped = mapEpisodes(feed, config, now);
  const configOwners = Object.values(options.feedConfigs || {}).filter(owner => owner.enabled !== false && owner !== config &&
    (owner.source === config.source || owner.feed_url.toLowerCase() === config.feed_url.toLowerCase()));
  const requiresPreflight = config.auto_verified_rss || config.reviewed_rss_archive;
  let identityPreflight = {
    status: requiresPreflight ? "blocked" : "not_required",
    reason: requiresPreflight ? "automatic_rss_preflight_repository_unavailable" : null,
    guid_owner_conflict_count: 0, existing_other_source_count: 0, existing_source_guid_count: 0,
    rating_locked_episode_count: 0, historical_rated_episode_count: 0, preserved_historical_episode_count: 0,
    manual_mapping_count: 0, source_config_collision_count: configOwners.length
  } as Record<string, unknown>;
  const errors = [...mapped.errors];
  if (configOwners.length) {
    identityPreflight = { ...identityPreflight, status: "blocked", reason: "source_or_feed_url_has_multiple_active_owners" };
  } else if (requiresPreflight && options.repository) {
    try {
      identityPreflight = { ...await preflightAutoFeedIdentity(config, mapped.episodes, options.repository), source_config_collision_count: 0 };
    } catch (error) {
      identityPreflight = { ...identityPreflight, reason: error instanceof Error ? error.message : "automatic_rss_preflight_failed" };
    }
  }
  if (identityPreflight.status === "blocked") errors.push({ index: null, errors: [String(identityPreflight.reason)] });
  const dates = mapped.episodes.map((episode) => episode.published_at).filter((date): date is string => Boolean(date)).sort();
  const duplicateGuidCount = mapped.errors.filter((error) => (error.errors as string[] | undefined)?.includes("Duplicate GUID in feed")).length;
  return {
    status: errors.length || mapped.warnings.length ? "partial" : "success",
    source: config.source,
    podcast_key: config.podcast_key,
    format: "rss",
    channel_title: feed.channel.title,
    fetched_count: mapped.fetched_count,
    valid_count: mapped.episodes.length,
    error_count: errors.length,
    warning_count: mapped.warnings.length,
    duplicate_guid_count: duplicateGuidCount,
    earliest_published_at: dates[0] || null,
    latest_published_at: dates.at(-1) || null,
    errors,
    warnings: mapped.warnings,
    identity_preflight: identityPreflight,
    episodes: mapped.episodes.map((episode) => ({
      external_guid: episode.external_guid,
      title: episode.title,
      published_at: episode.published_at,
      episode_url: episode.episode_url,
      audio_url: episode.audio_url
    }))
  };
}

function sampleEpisodes(episodes: Awaited<ReturnType<typeof mapPodimoEpisodes>>["episodes"]) {
  return episodes.slice(0, SAMPLE_SIZE).map((episode) => ({
    external_guid: episode.external_guid,
    title: episode.title,
    published_at: episode.published_at,
    duration_seconds: episode.duration_seconds,
    description_present: Boolean(episode.description),
    image_present: Boolean(episode.image_url),
    audio_url: episode.audio_url
  }));
}

function dateRange(episodes: Awaited<ReturnType<typeof mapPodimoEpisodes>>["episodes"]) {
  const dates = episodes.map((episode) => episode.published_at).filter((date): date is string => Boolean(date)).sort();
  return { earliest_published_at: dates[0] || null, latest_published_at: dates.at(-1) || null };
}

export async function runPodimoDryRun(options: {
  config: FeedConfig;
  now?: string;
  repository?: ImportRepository;
  fetchPodimo?: (config: FeedConfig) => Promise<unknown>;
}) {
  const payload = await (options.fetchPodimo || fetchPodimoEpisodes)(options.config);
  const mapped = mapPodimoEpisodes(parsePodimoEpisodes(payload), options.config, options.now || new Date().toISOString());
  let legacyBridgePlan;
  if (options.config.podimo_legacy_bridge) {
    if (mapped.errors.length || mapped.warnings.length) throw new Error("Podimo legacy bridge contains invalid episodes");
    const bridged = await preparePodimoLegacyBridge(mapped.episodes, options.config, options.repository);
    mapped.episodes = bridged.episodes;
    legacyBridgePlan = bridged.plan;
  }
  if (options.config.sladderministeriet) {
    mapped.episodes = await seOgHorCandidates(options.config, mapped.episodes, options.repository, options.now || new Date().toISOString());
  }
  const replacement = options.config.podimo_replacement;
  if (replacement && mapped.errors.length) throw new Error("Podimo replacement feed contains invalid episodes");
  const plan = replacement ? await preparePodimoSync(mapped.episodes, options.config, options.repository) : null;
  const routing = routeEpisodes(mapped.episodes, options.config);
  if (options.config.auto_podimo) {
    if (!options.repository) throw new Error("Podimo identity inventory required");
    const result = await preflightAutoFeedIdentity(options.config, routing.episodes, options.repository);
    if (result.status !== "safe") throw new Error("Podimo preflight blocked: " + result.reason);
  }
  const pageCount = payload && typeof payload === "object"
    ? Number((payload as { data?: { page_count?: unknown } }).data?.page_count) || null
    : null;
  const routingReport = routing.report && {
    routed_count: routing.report.routed_count,
    route_counts: routing.report.route_counts,
    unmatched_count: routing.report.unmatched.length,
    unmatched: routing.report.unmatched.slice(0, SAMPLE_SIZE),
    ambiguous_count: routing.report.ambiguous.length,
    ambiguous: routing.report.ambiguous.slice(0, SAMPLE_SIZE),
    known_no_destination_count: routing.report.known_no_destination.length,
    known_no_destination: routing.report.known_no_destination.slice(0, SAMPLE_SIZE)
  };
  const duplicateGuidCount = mapped.errors.filter((error) => (error.errors as string[] | undefined)?.includes("Duplicate GUID in feed")).length;
  const activeFullEpisodeCount = routing.episodes.filter((episode) => episode.is_active).length;
  const routingIssues = routing.report
    ? routing.report.unmatched.length + routing.report.ambiguous.length + routing.report.known_no_destination.length
    : 0;
  const errorCount = mapped.errors.length + routingIssues;

  return {
    status: errorCount || activeFullEpisodeCount === 0 ? "partial" : "success",
    source: options.config.source,
    podcast_key: options.config.podcast_key,
    format: "podimo_graphql",
    fetched_count: mapped.fetched_count,
    valid_count: routing.episodes.length,
    error_count: errorCount,
    errors: mapped.errors.slice(0, SAMPLE_SIZE),
    page_count: pageCount,
    teaser_trailer_excluded_count: mapped.episodes.filter((episode) => episode.is_active === false).length,
    active_full_episode_count: activeFullEpisodeCount,
    health_warning: activeFullEpisodeCount === 0 ? "no_active_full_episodes" : null,
    duplicate_guid_count: duplicateGuidCount,
    ...(legacyBridgePlan ? { legacy_bridge_plan: legacyBridgePlan } : {}),
    ...(plan ? { replacement_plan: {
      update_episode_ids: plan.writes.flatMap(write => write.current?.id ? [write.current.id] : []),
      insert_guids: plan.writes.filter(write => !write.current).map(write => write.row.external_guid),
      unchanged_count: plan.unchanged,
      database_writes: 0
    } } : {}),
    audio_url_values_are_null: routing.episodes.every((episode) => episode.audio_url === null),
    routing: routingReport,
    episodes: sampleEpisodes(routing.episodes),
    ...dateRange(routing.episodes)
  };
}

export async function runAppleDryRun(config: FeedConfig, fetchText: (url: string) => Promise<string> = fetchFeedText) {
  const parsed = await mapApplePodcastHtmlEpisodes({
    showHtml: await fetchText(config.feed_url), config, fetchText, now: new Date().toISOString()
  });
  return {
    status: parsed.errors.length ? "partial" : "success",
    fetched_count: parsed.fetched_count,
    valid_count: parsed.episodes.length,
    error_count: parsed.errors.length,
    errors: parsed.errors.slice(0, 5),
    episodes: parsed.episodes.map((episode) => ({
      external_guid: episode.external_guid, title: episode.title, published_at: episode.published_at,
      duration_seconds: episode.duration_seconds, description_present: Boolean(episode.description),
      image_present: Boolean(episode.image_url), audio_url: episode.audio_url
    }))
  };
}
