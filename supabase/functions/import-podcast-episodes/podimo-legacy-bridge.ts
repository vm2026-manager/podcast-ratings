import type { ImportRepository, PodcastEpisodeRow } from "./core.ts";
import type { FeedConfig } from "./feed-config.ts";

// Exact code-reviewed crosswalks suppress historical duplicates. Historical
// rows never enter the write plan; ratings retain their original episode UUID.
export async function preparePodimoLegacyBridge(
  incoming: PodcastEpisodeRow[], config: FeedConfig, repository?: ImportRepository
) {
  const bridge = config.podimo_legacy_bridge!;
  const fail = (reason: string): never => { throw new Error("Podimo legacy bridge blocked: " + reason); };
  if (!repository?.loadAutoFeedIdentityInventory || !repository.loadAutoFeedGuidOwners) {
    fail("identity inventory unavailable");
  }
  const inventory = await repository!.loadAutoFeedIdentityInventory!(config.podcast_key);
  const rows = inventory.episodes;
  const legacyIds = new Set(bridge.links.map(link => link.id));
  const legacyGuids = new Set(bridge.links.map(link => link.legacy_guid));
  const podimoGuids = new Set(bridge.links.map(link => link.podimo_guid));
  if (!bridge.links.length || [legacyIds, legacyGuids, podimoGuids].some(set => set.size !== bridge.links.length)) {
    fail("duplicate or empty crosswalk");
  }
  for (const link of bridge.links) {
    const matches = rows.filter(row => row.id === link.id && row.source === bridge.historical_source &&
      row.external_guid === link.legacy_guid && row.podcast_key === config.podcast_key);
    if (matches.length !== 1) fail("historical UUID/source/GUID changed");
    if (rows.some(row => row.id !== link.id && (row.external_guid === link.legacy_guid ||
        row.external_guid === link.podimo_guid || row.external_episode_id === link.podimo_guid))) {
      fail("historical episode already duplicated");
    }
  }
  if (rows.some(row => row.podcast_key !== config.podcast_key ||
      (!legacyIds.has(row.id!) && row.source !== config.source)) ||
      inventory.manual_episode_ids.some(id => !legacyIds.has(id))) {
    fail("unreviewed episode owner or manual mapping");
  }
  const owners = await repository!.loadAutoFeedGuidOwners!(incoming.map(row => row.external_guid));
  if (owners.some(row => row.source !== config.source || row.podcast_key !== config.podcast_key)) {
    fail("Podimo GUID owned by another source");
  }
  const cutoff = Date.parse(bridge.new_releases_after);
  if (!Number.isFinite(cutoff)) fail("invalid cutover");
  const episodes: PodcastEpisodeRow[] = [];
  const seen = new Set<string>();
  let historicalSkipped = 0;
  for (const episode of incoming) {
    const guid = episode.external_guid;
    const published = Date.parse(episode.published_at || "");
    if (seen.has(guid) || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(guid) ||
        !Number.isFinite(published) || !episode.duration_seconds) fail("invalid or repeated episode identity");
    seen.add(guid);
    if (podimoGuids.has(guid) || published <= cutoff) { historicalSkipped++; continue; }
    // These are vetoes only. Never assign a UUID by title or date.
    if (rows.some(row => row.external_guid !== guid && (
      row.title === episode.title ||
      Math.floor(Date.parse(row.published_at || "") / 1000) === Math.floor(published / 1000)
    )) || episodes.some(row => row.title === episode.title || row.published_at === episode.published_at)) {
      fail("new release conflicts with an existing episode");
    }
    episodes.push(episode);
  }
  return { episodes, plan: {
    preserved_episode_ids: [...legacyIds],
    insert_guids: episodes.filter(row => !rows.some(current => current.source === config.source &&
      current.external_guid === row.external_guid)).map(row => row.external_guid),
    historical_skipped_count: historicalSkipped,
    database_writes: 0
  } };
}
