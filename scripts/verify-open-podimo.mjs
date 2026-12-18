import { parsePodimoShowFeed } from "../supabase/functions/import-podcast-episodes/feed-syntax.mjs";
import { existingPodimoOwners, matchesPodimoShow } from "../supabase/functions/import-podcast-episodes/open-podimo.mjs";
import { mergeSheetFeedConfigs } from "../supabase/functions/import-podcast-episodes/runtime-feed-config.ts";

async function lookup(id) {
  const response = await fetch("https://graphql.podimo.com/graphql", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(7000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query: 'query($id:UUID!){show:openPodcastById(id:$id,region:"dk"){id title authorName}}',
      variables: { id }
    })
  });
  if (!response.ok) throw new Error("Podimo lookup failed");
  const result = await response.json();
  if (result.errors?.length || !result.data?.show) throw new Error("Podimo show unavailable");
  return result.data.show;
}

// Run after the public RSS verifier. Preserve verified sources and historical
// mappings. A first link on an existing, empty row is eligible too.
export async function verifyOpenPodimo(rows, previous, fetchShow = lookup, budget = 20) {
  const owners = Object.values(mergeSheetFeedConfigs({ rows }).configs);
  const old = new Map(previous.map(row => [row["Podcast-ID"], row]));
  const reserved = new Set(existingPodimoOwners.values());
  const ids = rows.map(row => parsePodimoShowFeed(row.Feed)?.showId);
  let checked = 0;
  // Give untested links priority over repeatedly unavailable or mismatched shows.
  const candidates = [...rows.entries()].sort(([, a], [, b]) =>
    Number(a.episodeFeedVerification?.verification_kind === "open_podimo_graphql") -
    Number(b.episodeFeedVerification?.verification_kind === "open_podimo_graphql"));
  for (const [i, row] of candidates) {
    const id = row["Podcast-ID"];
    const showId = ids[i];
    const prior = old.get(id);
    const evidence = row.episodeFeedVerification;
    if (checked >= budget) break;
    if (!showId || !id || !row.catalogue_id || !row.Titel || !row.Udgiver ||
        ["normalized_podcast_id_collision", "feed_owned_by_multiple_catalogue_ids",
          "historically_owned_feed_url", "catalogue_id_missing_or_ambiguous",
          "verification_budget_exceeded"].includes(evidence?.reason) ||
        existingPodimoOwners.has(id) || reserved.has(showId) || row.manualEpisodes?.length ||
        ids.indexOf(showId) !== ids.lastIndexOf(showId) ||
        owners.some(c => c.podcast_key === id || c.owned_podcast_keys?.includes(id) ||
          c.podcast_id === showId || c.podimo_show_id === showId) ||
        (prior && prior.catalogue_id !== row.catalogue_id) ||
        (prior?.episodeFeedVerification?.reason === "feed_change_requires_code_approval" && prior?.Feed) ||
        (prior?.Feed && parsePodimoShowFeed(prior.Feed)?.showId !== showId) ||
        (prior?.Feed && evidence?.reason === "feed_change_requires_code_approval") ||
        previous.some(p => p["Podcast-ID"] !== id && parsePodimoShowFeed(p.Feed)?.showId === showId) ||
        evidence?.status === "verified") continue;
    checked++;
    const record = { version: 1, verification_kind: "open_podimo_graphql", podcast_id: id,
      catalogue_id: row.catalogue_id, feed_url: row.Feed, official_url: String(row.Link ?? "").trim(),
      publisher: row.Udgiver, channel_title: row.Titel, podimo_show_id: showId };
    try {
      const show = await fetchShow(showId);
      row.episodeFeedVerification = matchesPodimoShow(row, showId, show)
        ? { ...record, status: "verified", author: show.authorName, podimo_title: show.title }
        : { ...record, status: "review_required", reason: "podimo_show_identity_mismatch" };
    } catch {
      row.episodeFeedVerification = { ...record, status: "review_required", reason: "podimo_lookup_unavailable" };
    }
  }
  return checked;
}
