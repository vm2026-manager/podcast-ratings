import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../app.js", import.meta.url), "utf8").replace(/\r/g, "");
function extract(name, optional = false) {
  const start = source.search(new RegExp(`^(?:async )?function ${name}\\(`, "m"));
  if (optional && start < 0) return "";
  assert.ok(start >= 0, `Missing ${name}`);
  const tail = source.slice(start);
  const end = /^}$/m.exec(tail);
  assert.ok(end, `Missing end of ${name}`);
  return tail.slice(0, end.index + 1);
}
const names = [
  "normalizeText", "parseNumber", "getUserScopedRequestContext", "isCurrentUserScopedRequest",
  "readEpisodeParentRatingBackups", "writeEpisodeParentRatingBackups", "getEpisodeParentRatingBackup",
  "captureEpisodeParentRatingBackup", "clearEpisodeParentRatingBackup", "hasProtectedDisplayGroupSeasonRating",
  "getEpisodeParentRatingKey", "getPodcastEpisodeUserRatingSummary", "synchronizeEpisodeDerivedParentRating",
  "reconcileExistingEpisodeDerivedParentRating", "saveActiveEpisodeRating", "finalizeSavedEpisodeRating",
  "deleteActiveEpisodeRating", "getUserRatingForPodcast"
];
const runtimeSource = names.map(name => extract(name)).join("\n") + "\n" + extract("persistEffectiveParentRating", true);
function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}
async function until(predicate) {
  for (let i = 0; i < 100; i += 1) {
    if (predicate()) return;
    await Promise.resolve();
  }
  assert.fail("Controlled async operation did not reach its checkpoint");
}

// Every row and identifier below is fictitious. This harness has no network or
// production configuration; database and localStorage operations are in-memory.
function fixture(options = {}) {
  const key = options.key || "fixture-podcast";
  const user = "fixture-account-a";
  const server = options.server || { direct: new Map(), episodes: new Map(), calls: [] };
  if (!server.direct.has(`${user}|${key}`) && options.direct !== null) {
    server.direct.set(`${user}|${key}`, options.direct ?? 8.3);
  }
  const memory = options.memory || new Map();
  if (options.backup !== undefined) memory.set("backup", JSON.stringify({ [user]: { [key]: options.backup } }));
  const initialStorage = memory.get("backup");
  const episode = { id: "fixture-episode", podcast_key: key, source: "fixture", title: "Synthetic episode", dataSource: options.manual ? "manual" : "feed" };
  const persistenceConfig = {
    persistence: options.local ? "local" : "supabase",
    ownRatingMode: options.mode || "",
    ...(options.season ? { displayGroupId: "fixture-group", seasonNumber: 1, stateKey: key } : {})
  };
  const config = options.noConfig ? null : persistenceConfig;
  const initialRatings = options.rated ? { [episode.id]: 7 } : {};
  if (options.rated) server.episodes.set(`${user}|${episode.id}`, 7);
  let episodeState = {
    items: [episode], userRatingsById: { ...initialRatings }, parentUserRatingsById: { ...initialRatings },
    parentUserRatingsResolvedFor: user, parentEpisodesById: {}, eligibilityResolved: true, loading: false
  };
  const state = {
    authUser: { id: user }, userScopedRequestGeneration: 1,
    activeEpisodeRatingId: episode.id, activeEpisodeRatingContext: { episodeId: episode.id, episode, podcastKey: key, canSyncParent: true },
    userRatingsByKey: server.direct.has(`${user}|${key}`) ? { [key]: server.direct.get(`${user}|${key}`) } : {},
    episodeParentRatingEditPendingKeys: new Set(), episodeParentRatingSyncPendingKeys: new Set(),
    episodeParentRatingSyncSignatures: {}, profileEpisodeRatings: { episodeMetaById: {} }, manualCanonicalEpisodeMappings: new Map()
  };
  const ui = [];
  const noop = () => {};
  let statsCalls = 0;
  function from(table) {
    let action, payload;
    const filters = {};
    const query = {
      delete() { action = "delete"; return query; },
      upsert(row) { action = "upsert"; payload = row; return query; },
      eq(field, value) { filters[field] = value; return query; },
      in() { return query; },
      async then(resolve, reject) {
        try {
          const call = { table, action, user: payload?.user_id || filters.user_id };
          server.calls.push(call);
          if (options.mutationDelay) await options.mutationDelay.promise;
          if ((options.failSave && action === "upsert") || (options.failDelete && action === "delete")) {
            return resolve({ error: new Error("Synthetic storage failure") });
          }
          const owner = payload?.user_id || filters.user_id;
          if (table === "user_ratings") {
            const id = `${owner}|${payload?.podcast_key || filters.podcast_key}`;
            if (action === "delete") server.direct.delete(id); else server.direct.set(id, payload.rating);
          } else if (table === "episode_ratings") {
            const id = `${owner}|${payload?.episode_id || filters.episode_id}`;
            if (action === "delete") server.episodes.delete(id); else server.episodes.set(id, payload.rating);
          } else assert.fail(`Unexpected table ${table}`);
          return resolve({ error: null });
        } catch (error) { return reject(error); }
      }
    };
    return query;
  }
  state.supabase = { from };
  const context = {
    state, console: { log() {}, warn() {}, error() {} },
    window: { localStorage: {
      getItem: name => { if (options.storageFail) throw Error("Synthetic storage failure"); return memory.get(name) || null; },
      setItem: (name, value) => { if (options.storageFail) throw Error("Synthetic storage failure"); memory.set(name, value); }
    } },
    document: { getElementById: () => null }, EPISODE_PARENT_RATING_BACKUP_STORAGE_KEY: "backup",
    getLocalEpisodePodcastKey: v => v, getEpisodePodcastKey: v => typeof v === "object" ? key : v,
    resolveCanonicalPodcastId: v => v, resolvePodcastByStoredKey: () => ({ podcastId: key, legacyKey: key }),
    getLegacyPodcastKey: p => p?.legacyKey || "", getPodcastId: p => p?.podcastId || "", getPodcastKey: () => key,
    isDisplayGroupRatingKey: () => false, podcastSupportsEpisodes: () => true,
    getEpisodePodcastConfig: () => config, getPodcastEpisodeState: () => episodeState,
    getEpisodeKey: v => v?.id || "", getGenstartEpisodeById: () => episode,
    getAppleSeasonEpisodeNumber: () => ({ season: 1 }), episodeMatchesPodcastSourceBoundary: () => true,
    resolveManualEpisodeRatingMapping: async () => { if (options.mappingDelay) await options.mappingDelay.promise; return true; },
    getEpisodeRatingContext: () => state.activeEpisodeRatingContext, getEpisodeRatingPersistenceConfig: () => persistenceConfig,
    getPodcastDetailEpisodeRatingState: () => ({ resolved: options.resolved !== false,
      ...context.getPodcastEpisodeUserRatingSummary(key) }),
    normalizeRatingInputField: noop, parseRatingInputValue: v => Number(v),
    elements: { ratingInput: { value: "7" }, ratingSaveButton: { textContent: "Save" } },
    episodeFeedRatedIds: new Set(), renderEpisodeFeed: noop,
    setAuthBusy: v => ui.push(["busy", v]), updateRatingDialogMessage: v => ui.push(["message", v]),
    setAuthMessage: v => ui.push(["auth", v]), closeRatingDialog: noop,
    updateProfileEpisodeRatingAfterDelete: () => ui.push(["profile-delete"]),
    updateProfileEpisodeRatingAfterSave: () => ui.push(["profile-save"]),
    updatePodcastEpisodeOverviewRatingRow: () => ui.push(["row"]), updateOpenEpisodeDetailScores: () => ui.push(["scores"]),
    updateGenstartEpisodeSection: noop, updateProfileEpisodeRatingsSection: noop, updatePodcastEpisodeOverview: noop,
    refreshSingleEpisodeStat: async () => {
      statsCalls += 1;
      if (options.statsDelay && statsCalls === 1) await options.statsDelay.promise;
      if (options.failStats) throw Error("Synthetic statistics failure");
    },
    updateLocalCommunityStatForRating: noop, invalidateRankingListCache: () => ui.push(["ranking-invalidated"]), invalidateExplorePersonalSnapshot: noop,
    rebuildUserRanks: noop, render: noop, refreshOpenPodcastDetailSheet: noop,
    formatCompactRating: v => String(v), usesLocalEpisodePersistence: () => Boolean(options.local),
    saveLocalEpisodeRating: (_key, id, value) => {
      if (options.storageFail) return false;
      episodeState.userRatingsById[id] = value; return true;
    },
    deleteLocalEpisodeRating: (_key, id) => {
      if (options.storageFail) return false;
      episodeState.userRatingsById[id] = null; return true;
    }
  };
  vm.createContext(context);
  vm.runInContext(runtimeSource, context);
  const podcast = { podcastId: key, title: "Synthetic manual-list podcast", manualEpisodes: ["Synthetic episode", "Synthetic second episode"] };
  if (options.noConfig) {
    // Exercise the real support predicate, loading/error checks and summary with
    // a genuinely null config. No fixture-provided resolved flag is substituted.
    context.MINIMUM_RATEABLE_EPISODE_COUNT = 2;
    context.getKirstenDisplayGroupRatingEditState = () => null;
    vm.runInContext([
      "parseManualEpisodeEntries", "parseManualEpisodeTitles", "getPodcastManualEpisodeTitles",
      "podcastHasManualEpisodeList", "podcastHasEpisodeConfiguration", "podcastSupportsEpisodes",
      "getEpisodeIdsForQuery", "getPodcastDetailEpisodeRatingState", "getEffectiveOwnRatingForRanking", "getMobileRankingScoreFields"
    ].map(name => extract(name)).join("\n"), context);
    context.isLoggedIn = () => Boolean(state.authUser);
    context.getCommunityStat = () => null;
    const second = { ...episode, id: "fixture-second-episode", title: "Synthetic second episode" };
    episodeState.items.push(second);
    episodeState.parentUserRatingsResolvedFor = "";
    const values = options.values || [8.3, 9.7];
    episodeState.userRatingsById = { [episode.id]: values[0], [second.id]: values[1] };
    episodeState.eligibilityResolved = options.resolved !== false;
    episodeState.loading = Boolean(options.loading);
    episodeState.userRatingError = options.loadError || "";
  }
  return { context, state, server, memory, initialStorage, key, episode, podcast, ui,
    get statsCalls() { return statsCalls; },
    get episodeState() { return episodeState; },
    switchAccount() {
      state.authUser = { id: "fixture-account-b" }; state.userScopedRequestGeneration += 1;
      state.userRatingsByKey = { [key]: 0 }; state.episodeParentRatingEditPendingKeys = new Set([key]);
      episodeState = { ...episodeState, userRatingsById: {}, parentUserRatingsById: {}, parentUserRatingsResolvedFor: "fixture-account-b" };
    }
  };
}
const cases = [];
const check = (name, fn) => cases.push([name, fn]);
const parentCalls = f => f.server.calls.filter(c => c.table === "user_ratings");
function preserved(f, value = 8.3) {
  assert.equal(f.server.direct.get(`fixture-account-a|${f.key}`), value, "stored parent value must be preserved");
  assert.equal(parentCalls(f).length, 0, "episode operations must never issue a parent mutation");
  assert.equal(f.memory.get("backup"), f.initialStorage, "legacy snapshots must not be rewritten or discarded");
}

for (const [label, backup] of [
  ["missing", undefined], ["legacy true", { hasManualRating: true, manualRating: 4.2 }],
  ["legacy false", { hasManualRating: false, manualRating: null }],
  ["claimed known", { version: 2, provenance: "explicit-manual-action", hasManualRating: true, manualRating: 4.2 }]
]) check(`last episode: ${label} backup cannot authorize parent replacement`, async () => {
  const f = fixture({ rated: true, backup });
  await f.context.deleteActiveEpisodeRating();
  assert.equal(f.server.episodes.size, 0); preserved(f);
});

check("zero is preserved and shown after the last episode", async () => {
  const f = fixture({ direct: 0, rated: true, backup: { hasManualRating: true, manualRating: 9 } });
  await f.context.deleteActiveEpisodeRating(); preserved(f, 0);
  assert.equal(f.context.getUserRatingForPodcast({}), 0);
});
check("no direct parent is invented when only episodes exist", async () => {
  const f = fixture({ direct: null }); await f.context.saveActiveEpisodeRating();
  assert.equal(f.server.episodes.size, 1); assert.equal(f.server.direct.size, 0);
  assert.equal(f.context.getUserRatingForPodcast({}), 7);
  assert.ok(f.ui.some(([kind]) => kind === "ranking-invalidated"), "cached own-rating ordering must be invalidated after save");
  f.ui.length = 0;
  await f.context.deleteActiveEpisodeRating(); assert.equal(f.server.direct.size, 0);
  assert.ok(f.ui.some(([kind]) => kind === "ranking-invalidated"), "cached own-rating ordering must be invalidated after delete");
  assert.equal(f.context.getUserRatingForPodcast({}), null);
});
check("saving waits for finalization and a concurrent delete stays blocked", async () => {
  const statsDelay = deferred(); const f = fixture({ statsDelay });
  const saving = f.context.saveActiveEpisodeRating(); await until(() => f.statsCalls === 1);
  assert.ok(f.state.episodeParentRatingEditPendingKeys.has(f.key));
  await f.context.deleteActiveEpisodeRating();
  assert.equal(f.server.calls.filter(c => c.action === "delete").length, 0);
  statsDelay.resolve(); await saving;
  assert.equal(f.state.episodeParentRatingEditPendingKeys.size, 0);
  await f.context.deleteActiveEpisodeRating(); preserved(f);
});
check("a delayed old finalizer after delete and lost backup cannot delete the parent", async () => {
  const statsDelay = deferred(); const f = fixture({ rated: true, statsDelay });
  const late = f.context.finalizeSavedEpisodeRating({ episodeId: f.episode.id, podcastKey: f.key,
    rating: 7, episodeRatingContext: { canSyncParent: true }, userRequest: f.context.getUserScopedRequestContext() });
  await until(() => f.statsCalls === 1); await f.context.deleteActiveEpisodeRating();
  f.memory.clear(); const uiAfterDelete = f.ui.length;
  statsDelay.resolve(); await late; preserved(f);
  assert.equal(f.ui.length, uiAfterDelete, "the late finalizer must not resurrect the deleted profile rating");
});
check("background reconciliation never promotes a server value into a manual backup", async () => {
  const f = fixture({ rated: true }); await f.context.reconcileExistingEpisodeDerivedParentRating(f.key); preserved(f);
});
check("episode save failure leaves zero parent, episodes and backup intact", async () => {
  const f = fixture({ direct: 0, failSave: true, backup: { hasManualRating: true, manualRating: 5 } });
  await f.context.saveActiveEpisodeRating(); preserved(f, 0); assert.equal(f.server.episodes.size, 0);
});
check("episode delete failure never compensates with an unsafe upsert", async () => {
  const f = fixture({ direct: 0, rated: true, failDelete: true });
  await f.context.deleteActiveEpisodeRating(); preserved(f, 0); assert.equal(f.server.episodes.size, 1);
  assert.equal(f.server.calls.filter(c => c.action === "upsert").length, 0);
});
check("statistics failure after successful deletion cannot recreate an episode", async () => {
  const f = fixture({ rated: true, failStats: true }); await f.context.deleteActiveEpisodeRating();
  preserved(f); assert.equal(f.server.episodes.size, 0);
  assert.equal(f.server.calls.filter(c => c.action === "upsert").length, 0);
});
check("blocked browser storage cannot put a server parent at risk", async () => {
  const f = fixture({ direct: 0, storageFail: true }); await f.context.saveActiveEpisodeRating();
  assert.equal(f.server.episodes.size, 1); preserved(f, 0);
});
check("local episode storage failure leaves parent and previous episode untouched", async () => {
  const f = fixture({ direct: 0, local: true, rated: true, storageFail: true });
  await f.context.deleteActiveEpisodeRating(); preserved(f, 0);
  assert.equal(f.episodeState.userRatingsById[f.episode.id], 7);
});
for (const action of ["save", "delete"]) check(`account switch during ${action} identity mapping has no new-account side effects`, async () => {
  const mappingDelay = deferred(); const f = fixture({ manual: true, mappingDelay, rated: action === "delete" });
  const pending = action === "save" ? f.context.saveActiveEpisodeRating() : f.context.deleteActiveEpisodeRating();
  f.switchAccount(); const uiBefore = f.ui.length; mappingDelay.resolve(); await pending;
  assert.equal(f.ui.length, uiBefore); assert.equal(f.server.calls.length, 0);
  assert.ok(f.state.episodeParentRatingEditPendingKeys.has(f.key)); preserved(f);
});
check("failed local save reports the storage error and retains the previous episode", async () => {
  const f = fixture({ direct: 0, local: true, rated: true, storageFail: true });
  await f.context.saveActiveEpisodeRating(); preserved(f, 0);
  assert.equal(f.episodeState.userRatingsById[f.episode.id], 7);
  assert.ok(f.ui.some(([kind, message]) => kind === "message" && message === "Kunne ikke gemme episodevurderingen lokalt."));
  assert.equal(f.state.episodeParentRatingEditPendingKeys.size, 0);
});
check("an episode score of zero is a value, including its display overlay", async () => {
  const f = fixture(); f.context.elements.ratingInput.value = "0";
  await f.context.saveActiveEpisodeRating(); preserved(f);
  assert.equal(f.server.episodes.get(`fixture-account-a|${f.episode.id}`), 0);
  assert.equal(f.context.getUserRatingForPodcast({}), 0);
});
for (const action of ["save", "delete"]) check(`account switch during ${action} cannot mutate new-account cache or lock`, async () => {
  const mutationDelay = deferred(); const f = fixture({ rated: action === "delete", mutationDelay });
  const pending = action === "save" ? f.context.saveActiveEpisodeRating() : f.context.deleteActiveEpisodeRating();
  await until(() => f.server.calls.length > 0); f.switchAccount(); const uiBefore = f.ui.length;
  mutationDelay.resolve(); await pending;
  assert.equal(f.state.userRatingsByKey[f.key], 0); assert.ok(f.state.episodeParentRatingEditPendingKeys.has(f.key));
  assert.equal(f.episodeState.userRatingsById[f.episode.id], undefined); assert.equal(f.ui.length, uiBefore);
  preserved(f);
});
check("account switch during finalization ignores the late callback", async () => {
  const statsDelay = deferred(); const f = fixture({ statsDelay });
  const saving = f.context.saveActiveEpisodeRating(); await until(() => f.statsCalls === 1);
  f.switchAccount(); const uiBefore = f.ui.length; statsDelay.resolve(); await saving;
  assert.equal(f.ui.length, uiBefore); assert.equal(f.state.userRatingsByKey[f.key], 0);
  assert.ok(f.state.episodeParentRatingEditPendingKeys.has(f.key)); preserved(f);
});
check("independent devices and shared-storage tabs preserve a concurrent explicit parent value", async () => {
  for (const sharedStorage of [false, true]) {
    const server = { direct: new Map(), episodes: new Map(), calls: [] };
    const memory = new Map(), statsDelay = deferred();
    const a = fixture({ server, memory, statsDelay });
    const saving = a.context.saveActiveEpisodeRating(); await until(() => a.statsCalls === 1);
    // Simulates an explicit manual edit in another client; never done by this patch.
    server.direct.set(`fixture-account-a|${a.key}`, 0);
    const b = fixture({ server, memory: sharedStorage ? memory : new Map(), rated: true });
    await b.context.deleteActiveEpisodeRating(); statsDelay.resolve(); await saving;
    assert.equal(server.direct.get(`fixture-account-a|${a.key}`), 0); assert.equal(parentCalls(a).length, 0);
  }
});
for (const key of ["magten", "kampen om historien dr"]) check(`${key}: display-only score and preserved direct zero`, async () => {
  const f = fixture({ key, direct: 0, mode: "episode-derived" }); await f.context.saveActiveEpisodeRating();
  assert.equal(f.context.getUserRatingForPodcast({}), 7);
  await f.context.deleteActiveEpisodeRating(); preserved(f, 0);
  assert.equal(f.context.getUserRatingForPodcast({}), 0);
});
check("season membership keeps its explicit parent value and legacy backup", async () => {
  const f = fixture({ key: "display-season:fixture:1", season: true, direct: 0,
    backup: { hasManualRating: true, manualRating: 9 } });
  await f.context.saveActiveEpisodeRating();
  assert.equal(f.context.getUserRatingForPodcast({}), 0, "an explicit season zero retains season priority");
  await f.context.deleteActiveEpisodeRating(); preserved(f, 0);
});
check("unresolved ordinary reads remain unknown without authorizing writes", () => {
  const f = fixture({ rated: true, resolved: false }); assert.equal(f.context.getUserRatingForPodcast({}), null); preserved(f);
});
for (const key of ["magten", "kampen om historien dr"]) check(`${key}: unresolved display-only score remains pending`, () => {
  const f = fixture({ key, mode: "episode-derived", rated: true, resolved: false });
  assert.equal(f.context.getUserRatingForPodcast({}), null); preserved(f);
});

for (const direct of [6.3, null, 0]) check(`manual list without config: stored ${direct}, episode average 9`, () => {
  const f = fixture({ noConfig: true, direct });
  assert.equal(f.context.getEpisodePodcastConfig(f.podcast), null);
  assert.equal(f.context.podcastSupportsEpisodes(f.podcast), true);
  assert.equal(f.context.getPodcastDetailEpisodeRatingState(f.podcast).resolved, true);
  assert.equal(f.context.getUserRatingForPodcast(f.podcast), 9);
  assert.equal(f.context.getEffectiveOwnRatingForRanking(f.podcast), 9);
  assert.equal(f.context.getMobileRankingScoreFields(f.podcast).find(field => field.type === "own").value, 9);
  assert.equal(parentCalls(f).length, 0);
  assert.equal(f.server.direct.get(`fixture-account-a|${f.key}`), direct === null ? undefined : direct);
});
for (const [label, values, expected] of [
  ["zero", [0, 0], 0], ["decimals", [8.2, 9.2], 8.7], ["rounded tenths", [8.1, 9.6], 8.9]
]) check(`manual list without config: ${label} stays numeric`, () => {
  const f = fixture({ noConfig: true, direct: 6.3, values });
  assert.equal(f.context.getUserRatingForPodcast(f.podcast), expected);
  assert.equal(f.context.getEffectiveOwnRatingForRanking(f.podcast), expected);
  assert.equal(f.context.getMobileRankingScoreFields(f.podcast).find(field => field.type === "own").value, expected);
  preserved(f, 6.3);
});
for (const [label, options] of [
  ["not yet eligible", { resolved: false }], ["loading", { loading: true }],
  ["unloaded row", { values: [9, undefined] }], ["failed read", { loadError: "Synthetic read failure" }]
]) check(`manual list without config: ${label} remains unknown`, () => {
  for (const direct of [6.3, null, 0]) {
    const f = fixture({ noConfig: true, direct, ...options });
    assert.equal(f.context.getPodcastDetailEpisodeRatingState(f.podcast).resolved, false);
    assert.equal(f.context.getUserRatingForPodcast(f.podcast), null);
    assert.equal(f.context.getEffectiveOwnRatingForRanking(f.podcast), null);
    assert.equal(parentCalls(f).length, 0);
    assert.equal(f.server.direct.get(`fixture-account-a|${f.key}`), direct === null ? undefined : direct);
  }
});
check("manual list without config: no episode scores reveals the stored value including zero", () => {
  for (const direct of [6.3, null, 0]) {
    const f = fixture({ noConfig: true, direct, values: [null, null] });
    assert.equal(f.context.getPodcastDetailEpisodeRatingState(f.podcast).resolved, true);
    assert.equal(f.context.getUserRatingForPodcast(f.podcast), direct);
    assert.equal(parentCalls(f).length, 0);
  }
});
check("no config and no supported manual list does not invent an episode overlay", () => {
  const f = fixture({ noConfig: true, direct: 6.3 }); f.podcast.manualEpisodes = [];
  assert.equal(f.context.podcastSupportsEpisodes(f.podcast), false);
  assert.equal(f.context.getUserRatingForPodcast(f.podcast), 6.3); preserved(f, 6.3);
});
for (const direct of [6.3, null, 0]) check(`manual list without config: local save/delete preserves stored ${direct}`, async () => {
  const f = fixture({ noConfig: true, local: true, manual: true, direct, values: [null, null] });
  f.context.elements.ratingInput.value = "9";
  await f.context.saveActiveEpisodeRating();
  assert.equal(f.context.getUserRatingForPodcast(f.podcast), 9);
  await f.context.deleteActiveEpisodeRating();
  assert.equal(f.context.getUserRatingForPodcast(f.podcast), direct);
  assert.equal(f.server.calls.length, 0, "unmapped local manual episodes must not issue any database writes");
  assert.equal(f.server.direct.get(`fixture-account-a|${f.key}`), direct === null ? undefined : direct);
  assert.equal(f.memory.get("backup"), f.initialStorage);
});

for (const direct of [6.3, null]) check(`season priority with stored ${direct} remains unchanged`, async () => {
  const f = fixture({ key: "display-season:fixture:1", season: true, direct });
  await f.context.saveActiveEpisodeRating();
  assert.equal(f.context.getUserRatingForPodcast({}), direct === null ? 7 : direct);
  await f.context.deleteActiveEpisodeRating();
  assert.equal(f.context.getUserRatingForPodcast({}), direct);
  assert.equal(parentCalls(f).length, 0);
  assert.equal(f.server.direct.get(`fixture-account-a|${f.key}`), direct === null ? undefined : direct);
});

let failures = 0;
for (const [name, run] of cases) {
  try { await run(); console.log(`PASS ${name}`); }
  catch (error) { failures += 1; console.error(`FAIL ${name}\n${error.stack}`); }
}
assert.equal(failures, 0, `${failures}/${cases.length} parent-rating safety scenarios failed`);
console.log(`Episode parent rating safety: ${cases.length} fictional-data scenarios passed; no external I/O.`);
