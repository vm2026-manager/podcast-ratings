import { BATCH_SIZE, chunk, type ImportRepository, type PodcastEpisodeRow } from "./core.ts";

// Bound exact cross-source URL lookups: Podimo episode URLs are long enough
// for a 200-item PostgREST filter to exceed the gateway request-target limit.
// Preserve every URL and every historical identity check; only chunk size changes.
const CROSS_SOURCE_EPISODE_URL_BATCH_SIZE = 20;
const EXISTING_EPISODE_GUID_BATCH_SIZE = 20;
const POSTGREST_PGRST303_RETRIES = 1;
const POSTGREST_PGRST303_RETRY_DELAY_MS = 500;

type PostgrestRequestResult = {
  data: any;
  error: { code?: string; status?: number } | null;
};

export async function requestWithPgrst303Retry(request: () => PromiseLike<PostgrestRequestResult>) {
  let result: PostgrestRequestResult | null = null;
  for (let attempt = 0; attempt <= POSTGREST_PGRST303_RETRIES; attempt += 1) {
    result = await request();
    // PGRST303 rejects JWT claims before PostgREST executes the query. A short
    // bounded retry covers the transient clock-skew validation issue while
    // preserving fail-closed behavior for every other error.
    if (result?.error?.code !== "PGRST303" || attempt === POSTGREST_PGRST303_RETRIES) break;
    await new Promise(resolve => setTimeout(resolve, POSTGREST_PGRST303_RETRY_DELAY_MS));
  }
  return result || { data: null, error: { code: "unknown" } };
}

function postgrestFailure(message: string, error: { code?: string; status?: number } | null) {
  const code = typeof error?.code === "string" && /^[A-Z0-9_]+$/i.test(error.code)
    ? ` (${error.code})`
    : typeof error?.status === "number" && Number.isInteger(error.status)
      ? ` (HTTP ${error.status})`
    : "";
  return new Error(`${message}${code}`);
}

const SELECT_FIELDS = [
  "id",
  "podcast_key",
  "source",
  "external_guid",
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
].join(",");

export function createSupabaseImportRepository(client: any): ImportRepository {
  return {
    async createImportRun(input) {
      const { data, error } = await requestWithPgrst303Retry(() => client
        .from("episode_import_runs")
        .insert(input)
        .select("id")
        .single());
      if (error) throw postgrestFailure("Import log insert failed", error);
      return { id: data.id };
    },

    async loadExistingEpisodes(source: string, externalGuids: string[], episodeUrls: string[] = [], additionalSources: string[] = [], podcastKeys: string[] = [], globalUrlLookup = false) {
      const rows: PodcastEpisodeRow[] = [];
      // Canonical Frihedsbrevet permalinks are long external GUIDs. Bound this
      // filter independently from write batch size to keep PostgREST request
      // targets below gateway limits for complete article pages.
      for (const guidBatch of chunk(externalGuids, EXISTING_EPISODE_GUID_BATCH_SIZE)) {
        const { data, error } = await requestWithPgrst303Retry(() => client
          .from("podcast_episodes")
          .select(SELECT_FIELDS)
          .eq("source", source)
          .in("external_guid", guidBatch));
        if (error) throw postgrestFailure("Existing episode select failed", error);
        rows.push(...(data || []));
      }
      // Supplemental sources are deduplicated only against their explicitly
      // configured primary sources, through exact canonical URL equality.
      if (episodeUrls.length && additionalSources.length) {
        for (const urlBatch of chunk(episodeUrls, CROSS_SOURCE_EPISODE_URL_BATCH_SIZE)) {
          const { data, error } = await requestWithPgrst303Retry(() => client
            .from("podcast_episodes")
            .select(SELECT_FIELDS)
            .in("source", additionalSources)
            .in("episode_url", urlBatch));
          if (error) throw postgrestFailure("Cross-source episode select failed", error);
          rows.push(...(data || []));
        }
      }
      // Canonical permalink sources can opt into an exact, bounded cross-source
      // check without enumerating or guessing provider identities.
      if (episodeUrls.length && globalUrlLookup) {
        for (const urlBatch of chunk(episodeUrls, CROSS_SOURCE_EPISODE_URL_BATCH_SIZE)) {
          const { data, error } = await requestWithPgrst303Retry(() => client
            .from("podcast_episodes")
            .select(SELECT_FIELDS)
            .in("episode_url", urlBatch));
          if (error) throw postgrestFailure("Global canonical episode URL identity check failed", error);
          rows.push(...(data || []));
        }
      }
      // The source URLs intentionally differ between Spreaker and Mediano's
      // site feed. Load only the routed parent keys so core can apply its
      // exact title + publication-date identity check without fuzzy matching.
      if (podcastKeys.length && additionalSources.length) {
        const { data, error } = await requestWithPgrst303Retry(() => client
          .from("podcast_episodes")
          .select(SELECT_FIELDS)
          .in("source", additionalSources)
          .in("podcast_key", podcastKeys));
        if (error) throw postgrestFailure("Cross-source episode identity select failed", error);
        rows.push(...(data || []));
      }

      // Manual catalogue mappings are the identity authority even when the
      // canonical episode row originally came from RSS/DR. Load mapped UUIDs
      // by podcast key so a feed can enrich that row without replacing it.
      if (podcastKeys.length) {
        const mappedEpisodeIds = new Set<string>();
        for (const keyBatch of chunk([...new Set(podcastKeys)], BATCH_SIZE)) {
          const { data: mappings, error: mappingError } = await requestWithPgrst303Retry(() => client
            .from("manual_catalogue_episode_map")
            .select("episode_id")
            .in("podcast_key", keyBatch)
            .eq("is_active", true));
          if (mappingError) throw postgrestFailure("Manual catalogue mapping select failed", mappingError);
          (mappings || []).forEach((mapping: { episode_id?: string | null } | null) => {
            if (mapping?.episode_id) mappedEpisodeIds.add(mapping.episode_id);
          });
        }

        for (const idBatch of chunk([...mappedEpisodeIds], BATCH_SIZE)) {
          const { data, error } = await requestWithPgrst303Retry(() => client
            .from("podcast_episodes")
            .select(SELECT_FIELDS)
            .in("id", idBatch)
            .eq("is_active", true));
          if (error) throw postgrestFailure("Manual catalogue episode select failed", error);
          rows.push(...(data || []).map((row: PodcastEpisodeRow) => ({
            ...row,
            metadata: {
              ...(row.metadata || {}),
              manual_catalogue_identity: true
            }
          })));
        }
      }

      return [...new Map(
        rows.map((row) => [`${row.source}\u0000${row.external_guid}`, row]),
      ).values()];
    },

    async loadAutoFeedGuidOwners(externalGuids: string[]) {
      const rows: PodcastEpisodeRow[] = [];
      for (const guidBatch of chunk([...new Set(externalGuids)], EXISTING_EPISODE_GUID_BATCH_SIZE)) {
        if (!guidBatch.length) continue;
        const { data, error } = await client.from("podcast_episodes").select(SELECT_FIELDS)
          .in("external_guid", guidBatch);
        if (error) throw new Error("Automatic RSS GUID ownership preflight failed");
        rows.push(...(data || []));
      }
      return rows;
    },

    async loadAutoFeedIdentityInventory(podcastKey: string) {
      const episodes: PodcastEpisodeRow[] = [];
      for (let offset = 0; ; offset += BATCH_SIZE) {
        const { data, error } = await requestWithPgrst303Retry(() => client.from("podcast_episodes").select(SELECT_FIELDS)
          .eq("podcast_key", podcastKey).order("id").range(offset, offset + BATCH_SIZE - 1));
        if (error || !Array.isArray(data)) throw postgrestFailure("Automatic RSS podcast identity inventory failed", error);
        episodes.push(...data);
        if (data.length < BATCH_SIZE) break;
      }
      const episodeIds = episodes.map(episode => episode.id).filter((id): id is string => Boolean(id));
      const ratedIds = new Set<string>();
      const manualIds = new Set<string>();
      for (const idBatch of chunk(episodeIds, BATCH_SIZE)) {
        if (!idBatch.length) continue;
        const [{ data: ratings, error: ratingError }, { data: mappings, error: mappingError }] = await Promise.all([
          client.from("episode_ratings").select("episode_id").in("episode_id", idBatch),
          client.from("manual_catalogue_episode_map").select("episode_id").in("episode_id", idBatch).eq("is_active", true)
        ]);
        if (ratingError || mappingError) throw new Error("Automatic RSS rating and manual identity inventory failed");
        (ratings || []).forEach((row: { episode_id?: string | null }) => { if (row.episode_id) ratedIds.add(row.episode_id); });
        (mappings || []).forEach((row: { episode_id?: string | null }) => { if (row.episode_id) manualIds.add(row.episode_id); });
      }
      return { episodes, rated_episode_ids: [...ratedIds], manual_episode_ids: [...manualIds] };
    },

    async upsertEpisodes(rows: PodcastEpisodeRow[]) {
      if (!rows.length) return;
      const { error } = await requestWithPgrst303Retry(() => client
        .from("podcast_episodes")
        .upsert(rows, { onConflict: "source,external_guid" }));
      if (error) throw postgrestFailure("Episode batch upsert failed", error);
    },

    async loadPodcastEpisodes(podcastKey: string) {
      const rows: PodcastEpisodeRow[] = [];
      for (let offset = 0; ; offset += BATCH_SIZE) {
        const { data, error } = await requestWithPgrst303Retry(() => client.from("podcast_episodes").select(SELECT_FIELDS)
          .eq("podcast_key", podcastKey).order("id").range(offset, offset + BATCH_SIZE - 1));
        if (error || !Array.isArray(data)) throw new Error("Podcast identity inventory failed");
        rows.push(...data);
        if (data.length < BATCH_SIZE) return rows;
      }
    },

    async updateEpisodeMetadata(current, next) {
      if (!current.id) throw new Error("Missing existing episode identity");
      // Update only metadata by exact UUID. Never write identity namespaces,
      // active state, ratings, or the manual catalogue mapping.
      const { id: _id, source: _source, external_guid: _guid, podcast_key: _key, is_active: _active, ...patch } = next;
      let query = client.from("podcast_episodes").update(patch).eq("id", current.id)
        .eq("source", current.source).eq("external_guid", current.external_guid).eq("podcast_key", current.podcast_key);
      query = current.external_episode_id === null ? query.is("external_episode_id", null) : query.eq("external_episode_id", current.external_episode_id);
      const { data, error } = await requestWithPgrst303Retry(() => query.select("id"));
      if (error || data?.length !== 1 || data[0].id !== current.id) throw new Error("Episode identity changed; skipped update");
    },

    async updateImportRun(id: string, input) {
      const { error } = await requestWithPgrst303Retry(() => client.from("episode_import_runs").update(input).eq("id", id));
      if (error) throw postgrestFailure("Import log update failed", error);
    }
  };
}
