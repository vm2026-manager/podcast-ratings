import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = path.resolve(root, `.${pathname === "/" ? "/index.html" : pathname}`);
    if (!file.startsWith(`${root}${path.sep}`) && file !== path.join(root, "index.html")) throw new Error("outside root");
    if (!(await stat(file)).isFile()) throw new Error("not a file");
    const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
    response.writeHead(200, { "content-type": types[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404).end("Not found");
  }
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, hasTouch: true });
  page.on("pageerror", (error) => { throw error; });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/u, (route) => route.abort());
  await page.goto(`http://127.0.0.1:${server.address().port}/#ranglister`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => state.podcasts?.length > 0 && getRankingCandidates().some((podcast) => getPodcastId(podcast) === "krig"));

  const searchPerformance = await page.evaluate(() => {
    const catalogueSize = getRankingCandidates().length;
    const coldStart = performance.now();
    const coldResults = getHeaderSearchMatches("sig d");
    const coldHeaderMs = performance.now() - coldStart;

    const input = elements.desktopHeaderSearchInput;
    input.value = "sig de";
    const visibleStart = performance.now();
    renderHeaderSearchResults();
    const visibleSuggestionMs = performance.now() - visibleStart;
    const visibleTarget = [...(elements.desktopHeaderSearchResults?.querySelectorAll("[data-header-search-index]") || [])]
      .some((option) => option.textContent.includes("Sig det' løgn"));

    let warmTotalMs = 0;
    for (let index = 0; index < 12; index += 1) {
      const start = performance.now();
      getHeaderSearchMatches(index % 2 ? "sig d" : "sig de");
      warmTotalMs += performance.now() - start;
    }
    return {
      catalogueSize,
      coldHeaderMs,
      visibleSuggestionMs,
      warmAverageHeaderMs: warmTotalMs / 12,
      coldResultCount: coldResults.length,
      visibleTarget
    };
  });
  assert.ok(searchPerformance.catalogueSize >= 1000, `performance sample uses the full catalogue: ${searchPerformance.catalogueSize}`);
  assert.ok(searchPerformance.coldHeaderMs < 300, `cold full-catalogue search is under 300ms: ${JSON.stringify(searchPerformance)}`);
  assert.ok(searchPerformance.visibleSuggestionMs < 300, `visible suggestion rendering is under 300ms: ${JSON.stringify(searchPerformance)}`);
  assert.ok(searchPerformance.warmAverageHeaderMs < 300, `warm full-catalogue search is under 300ms: ${JSON.stringify(searchPerformance)}`);
  assert.ok(searchPerformance.coldResultCount > 0 && searchPerformance.visibleTarget, `cold matching and visible suggestions both include the title-sequence result: ${JSON.stringify(searchPerformance)}`);

  const results = await page.evaluate(() => {
    const bakspejlTitles = ["Kolonien", "Koloni til salg"];
    const bakspejl = getRankingCandidates().filter((podcast) =>
      bakspejlTitles.includes(podcast.title) &&
      podcast.host === "Martin Grønne" &&
      normalizeSearchValue(podcast.mainSeries) === "bakspejl"
    );
    const bakspejlQueries = ["kolonien grønne", "kolonien grønn", "grønn kolonien", "koloni grønn", "bakspejl mart"];
    const bakspejlRanking = Object.fromEntries(bakspejlQueries.map((query) => [query,
      bakspejl.some((podcast) => matchesRankingEnhancedSearch(podcast, query))
    ]));
    const bakspejlQueryTitles = Object.fromEntries(bakspejlQueries.map((query) => [query,
      bakspejl.filter((podcast) => matchesRankingEnhancedSearch(podcast, query)).map((podcast) => podcast.title).sort()
    ]));
    const bakspejlHeader = Object.fromEntries(bakspejlQueries.map((query) => [query,
      getHeaderSearchMatches(query).some(({ podcast }) =>
        (query.startsWith("bakspejl ")
          ? normalizeSearchValue(podcast.mainSeries) === "bakspejl" && normalizeSearchValue(podcast.host).includes("martin grønne")
          : bakspejlTitles.includes(podcast.title) && podcast.host === "Martin Grønne")
      )
    ]));
    const getIds = (query) => getFilteredPodcasts().filter((podcast) => matchesRankingEnhancedSearch(podcast, query)).map(getPodcastId);
    const candidate = getRankingCandidates().find((podcast) => getPodcastId(podcast) === "krig");
    const rating = candidate.ratingValue;
    const queries = ["tamm krig", "krig tamm", "Martin Tamm Andersen Krig", "krig", "tamm"];
    const header = Object.fromEntries(queries.map((query) => [query,
      getHeaderSearchMatches(query).some(({ podcast }) => getPodcastId(podcast) === "krig")]));
    const ranking = Object.fromEntries(queries.map((query) => {
      state.searchTerm = query;
      return [query, getIds(query).includes("krig")];
    }));
    const shortTitleQueries = ["hox", "hoxh", "enver hoxha"];
    const shortTitleSearch = Object.fromEntries(shortTitleQueries.map((query) => {
      state.searchTerm = query;
      const rankingMatches = getFilteredPodcasts().filter((podcast) => matchesRankingEnhancedSearch(podcast, query));
      const headerMatches = getHeaderSearchMatches(query);
      return [query, {
        ranking: rankingMatches.some((podcast) => getPodcastId(podcast) === "enver hoxha"),
        rankingFirst: getPodcastId(rankingMatches[0]) === "enver hoxha",
        header: headerMatches.some(({ podcast }) => getPodcastId(podcast) === "enver hoxha"),
        headerFirst: getPodcastId(headerMatches[0]?.podcast) === "enver hoxha"
      }];
    }));
    state.searchTerm = "ho";
    const twoLetterHeaderMatches = getHeaderSearchMatches("ho");
    const shortTwoLetterTitleSearch = {
      ranking: getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "enver hoxha"),
      header: twoLetterHeaderMatches.some(({ podcast }) => String(podcast.title || "").toLocaleLowerCase("da").startsWith("ho")),
      genericTitleWord: matchesRankingEnhancedSearch({ title: "Hobbitten" }, "ho"),
      noGenericSubstring: matchesRankingEnhancedSearch({ title: "Hobbitten" }, "ob")
    };
    const hostPrefixTarget = getRankingCandidates().find((podcast) => getPodcastId(podcast) === "ikke et ord om politik");
    const hostPrefixQueries = ["Morten me", "Morten mes", "Morten mess"];
    const hostPrefixSearch = Object.fromEntries(hostPrefixQueries.map((query) => {
      state.searchTerm = query;
      const rankingMatches = getFilteredPodcasts().filter((podcast) => matchesRankingEnhancedSearch(podcast, query));
      const headerTarget = getHeaderSearchMatches(query).find(({ podcast }) => getPodcastId(podcast) === "ikke et ord om politik");
      return [query, {
        ranking: rankingMatches.some((podcast) => getPodcastId(podcast) === "ikke et ord om politik"),
        header: Boolean(headerTarget),
        label: headerTarget?.matchLabel || null
      }];
    }));
    const sigTarget = getRankingCandidates().find((podcast) => getPodcastId(podcast) === "sig det løgn");
    const numericTarget = getRankingCandidates().find((podcast) => getPodcastId(podcast) === "112 for knuste hjerter");
    const ampersandTarget = getRankingCandidates().find((podcast) => podcast.title === "Q&CO");
    const numberSearch = {
      catalogueTarget: numericTarget && { id: getPodcastId(numericTarget), title: numericTarget.title },
      ranking112: matchesRankingEnhancedSearch(numericTarget, "112"),
      header112: getHeaderSearchMatches("112").some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"),
      header112First: getPodcastId(getHeaderSearchMatches("112")[0]?.podcast),
      ranking112Fo: matchesRankingEnhancedSearch(numericTarget, "112 fo"),
      header112Fo: getHeaderSearchMatches("112 fo").some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"),
      no11Prefix: matchesRankingEnhancedSearch(numericTarget, "11"),
      no11LongNumberFragment: matchesRankingEnhancedSearch({ title: "Podcast 1124" }, "11"),
      noNumericPrefixInTitleSequence: matchesRankingEnhancedSearch({ title: "Sig 112" }, "sig 11"),
      noMiddleDigitsInLongNumber: matchesRankingEnhancedSearch({ title: "Podcast 12345" }, "234"),
      start: matchesRankingEnhancedSearch({ title: "112 i starten" }, "112"),
      middle: matchesRankingEnhancedSearch({ title: "Podcast 112 i midten" }, "112"),
      end: matchesRankingEnhancedSearch({ title: "Podcast slutter med 112" }, "112"),
      exactSingleDigit: matchesRankingEnhancedSearch({ title: "1. verdenskrig" }, "1"),
      noSingleDigitPrefix: matchesRankingEnhancedSearch({ title: "10-20-30" }, "1"),
      noNumericMetadata: matchesRankingEnhancedSearch({ title: "Podcast uden nummer", host: "112" }, "112"),
      singleDigitHeaderReady: isPodcastSearchQueryReady("1"),
      oneLetterTextHeaderReady: isPodcastSearchQueryReady("h")
    };
    const specialCharacterSearch = {
      slash: matchesRankingEnhancedSearch({ title: "Radio 24/7" }, "24/7"),
      slashSpaced: matchesRankingEnhancedSearch({ title: "Radio 24/7" }, "24 7"),
      ampersandTarget: ampersandTarget && { id: getPodcastId(ampersandTarget), title: ampersandTarget.title },
      ampersand: matchesRankingEnhancedSearch(ampersandTarget, "Q&CO"),
      ampersandHeader: getHeaderSearchMatches("Q&CO").some(({ podcast }) => podcast.title === "Q&CO"),
      apostrophe: matchesRankingEnhancedSearch(sigTarget, "sig det' løgn"),
      hyphen: matchesRankingEnhancedSearch({ title: "Rwanda - verdens hurtigste folkemord" }, "verdens-hurtigste"),
      enver: matchesRankingEnhancedSearch(getRankingCandidates().find((podcast) => getPodcastId(podcast) === "enver hoxha"), "Enver Hoxha"),
      bakspejl: bakspejl.some((podcast) => matchesRankingEnhancedSearch(podcast, "Bakspejl"))
    };
    state.searchTerm = "112";
    numberSearch.rankingList112 = getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "112 for knuste hjerter");
    state.searchTerm = "112 fo";
    numberSearch.rankingList112Fo = getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "112 for knuste hjerter");
    state.searchTerm = "11";
    numberSearch.rankingList11IsNot112 = !getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "112 for knuste hjerter");
    state.searchTerm = "";
    const sigTypeaheadQueries = ["sig", "sig ", "sig d", "sig de", "sig det", "sig det'", "sig det' l", "sig det' løgn"];
    const sigTypeahead = Object.fromEntries(sigTypeaheadQueries.map((query) => {
      state.searchTerm = query;
      const rankingMatches = getFilteredPodcasts().filter((podcast) => matchesRankingEnhancedSearch(podcast, query));
      const headerMatches = getHeaderSearchMatches(query);
      return [query, {
        ranking: rankingMatches.some((podcast) => getPodcastId(podcast) === "sig det løgn"),
        header: headerMatches.some(({ podcast }) => getPodcastId(podcast) === "sig det løgn"),
        headerFirst: getPodcastId(headerMatches[0]?.podcast) === "sig det løgn"
      }];
    }));
    const shortMiddleTitleSequences = [];
    for (const podcast of getRankingCandidates()) {
      const titleTokens = normalizeSearchValue(podcast.title).split(" ").filter(Boolean);
      if (titleTokens.length < 3 || titleTokens[1].length > 3 || titleTokens[2].length < 2) continue;
      const query = `${titleTokens[0]} ${titleTokens[1]} ${titleTokens[2].slice(0, 2)}`;
      if (!matchesRankingEnhancedSearch(podcast, query)) continue;
      shortMiddleTitleSequences.push({ id: getPodcastId(podcast), title: podcast.title, query });
      if (shortMiddleTitleSequences.length >= 8) break;
    }
    const negative = {
      ranking: (state.searchTerm = "tamm mørkeland", getIds(state.searchTerm).includes("krig")),
      header: getHeaderSearchMatches("tamm mørkeland").some(({ podcast }) => getPodcastId(podcast) === "krig"),
      noFuzzyIdentity: matchesRankingEnhancedSearch({ title: "Krig", host: "Martin Tamm Andersen", searchTopics: [] }, "tamm moerkeland"),
      noSubstringAcrossFields: matchesRankingEnhancedSearch({ title: "Ukolonien", host: "Magrønne" }, "kolonien grønn"),
      noShortPrefixCollision: matchesRankingEnhancedSearch({ title: "Kolonien", host: "Martin Grønne" }, "kolonien mar"),
      noMidWordTitleMatch: matchesRankingEnhancedSearch({ title: "Ukolonien" }, "loni"),
      noShortHostOnlyMatch: matchesRankingEnhancedSearch({ title: "Kolonien", host: "Martin Grønne" }, "mar"),
      noTwoLetterHostPrefixCollision: matchesRankingEnhancedSearch({ title: "Kolonien", host: "Martin Grønne" }, "kolonien ma"),
      noOneLetterHostPrefix: matchesRankingEnhancedSearch({ title: "Podcast", host: "Morten Messerschmidt" }, "Morten m"),
      noCrossFieldHostPrefix: matchesRankingEnhancedSearch({ title: "Morten", host: "Messerschmidt" }, "Morten me"),
      noMisorderedHostPrefix: matchesRankingEnhancedSearch({ title: "Podcast", host: "Morten Messerschmidt" }, "Messerschmidt mo"),
      noUnrelatedHostPrefix: matchesRankingEnhancedSearch({ title: "Podcast", host: "Martin Grønne" }, "Morten me"),
      noShortGeneralHostPrefix: matchesRankingEnhancedSearch({ title: "Podcast", host: "Morten Messerschmidt" }, "mor"),
      fourLetterGeneralHostPrefix: matchesRankingEnhancedSearch({ title: "Podcast", host: "Morten Messerschmidt" }, "mort"),
      noTwoLetterSubstring: matchesRankingEnhancedSearch({ title: "Tyran: Enver Hoxha" }, "ox"),
      noShortQuery: matchesRankingEnhancedSearch({ title: "Martin Tamm Andersen" }, "m"),
      noOneLetterPrefix: matchesRankingEnhancedSearch({ title: "Hoxha" }, "h"),
      noTwoLetterMultiwordPrefix: matchesRankingEnhancedSearch({ title: "Hobbitten" }, "ho bi"),
      noStopWordCrossFieldCombination: matchesRankingEnhancedSearch({ title: "Sig noget klogt", host: "De Lange" }, "sig de"),
      noUnrelatedSigTitle: getRankingCandidates()
        .filter((podcast) => /^sig /u.test(normalizeSearchValue(podcast.title)) && getPodcastId(podcast) !== "sig det løgn")
        .some((podcast) => matchesRankingEnhancedSearch(podcast, "sig de")),
      noRomanPrefixInTitleSequence: matchesRankingEnhancedSearch({ title: "Sig Ivan" }, "sig iv"),
      noNumericPrefixInTitleSequence: matchesRankingEnhancedSearch({ title: "Sig 1234" }, "sig 12"),
      noShortStopWord: ["the", "en"].some((query) => matchesRankingEnhancedSearch({ title: "Enver Hoxha" }, query)),
      noShortNumericOrRoman: ["123", "xiv", "12", "iv"].some((query) => matchesRankingEnhancedSearch({ title: "XIV Hoxha" }, query))
    };
    const aliases = {
      radio24: matchesRankingEnhancedSearch({ title: "Radio 24/7" }, "Radio24syv"),
      radio4: matchesRankingEnhancedSearch({ title: "Radio IIII" }, "Radio 4"),
      danish: matchesRankingEnhancedSearch({ title: "Rådet om ÆØÅ" }, "raadet aeoeaa")
    };
    const secondWarQueries = ["2. ve", "2. verd", "2. verdenskri", "2. verdenskrig", "2 verdenskrig", "anden verdenskrig", "world war ii", "world war ll", "ww2", "wwii"];
    const secondWarResults = Object.fromEntries(secondWarQueries.map((query) => [query,
      getRankingCandidates().filter((podcast) => matchesRankingEnhancedSearch(podcast, query))
        .map((podcast) => getPodcastId(podcast)).sort()
    ]));
    const secondWarRatings = Object.fromEntries(getRankingCandidates()
      .filter((podcast) => secondWarResults["2. verdenskrig"].includes(getPodcastId(podcast)))
      .map((podcast) => [getPodcastId(podcast), podcast.ratingValue]));
    const firstWarQuery = getRankingCandidates()
      .filter((podcast) => matchesRankingEnhancedSearch(podcast, "1. verd"))
      .map((podcast) => getPodcastId(podcast)).sort();
    const topicSearchIds = (query) => getRankingCandidates()
      .filter((podcast) => matchesRankingEnhancedSearch(podcast, query))
      .map((podcast) => getPodcastId(podcast)).sort();
    const coldWarQueries = ["den kolde krig", "kolde krig", "cold war", "den kolde kr", "kolde kr", "cold wa"];
    const coldWarResults = Object.fromEntries(coldWarQueries.map((query) => [query, topicSearchIds(query)]));
    const sovietIds = topicSearchIds("sovjetunionen");
    const berlinWallResults = Object.fromEntries(["murens fald", "murens fal", "Berlinmurens fald"].map((query) => [query, topicSearchIds(query)]));
    const broadKoldResults = topicSearchIds("kold");
    const worldWarAmbiguity = {
      first: topicSearchIds("world war i"),
      ambiguous: topicSearchIds("world war"),
      loneRomanPrefix: topicSearchIds("world war l")
    };
    state.searchTerm = "tamm krig";
    setActiveFilter("genre", "Dokumentar");
    const matchingGenreFilter = getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "krig");
    setActiveFilter("genre", "Finans");
    const nonmatchingGenreFilter = getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "krig");
    clearActiveFilter();
    state.searchTerm = "";
    const afterFilterRating = getRankingCandidates().find((podcast) => getPodcastId(podcast) === "krig").ratingValue;
    return { bakspejlTitles, bakspejl: bakspejl.map(({ title, host, mainSeries }) => ({ title, host, mainSeries })), bakspejlRanking, bakspejlQueryTitles, bakspejlHeader, queries, header, ranking, shortTitleSearch, shortTwoLetterTitleSearch, hostPrefixTarget: hostPrefixTarget && { id: getPodcastId(hostPrefixTarget), title: hostPrefixTarget.title, host: hostPrefixTarget.host }, hostPrefixSearch, sigTarget: sigTarget && { id: getPodcastId(sigTarget), title: sigTarget.title }, numberSearch, specialCharacterSearch, sigTypeaheadQueries, sigTypeahead, shortMiddleTitleSequences, negative, aliases, secondWarQueries, secondWarResults, secondWarRatings, firstWarQuery, coldWarQueries, coldWarResults, sovietIds, berlinWallResults, broadKoldResults, worldWarAmbiguity, matchingGenreFilter, nonmatchingGenreFilter, rating, afterFilterRating };
  });
  assert.ok(results.bakspejl.length > 0, `catalogue must contain verified Bakspejl titles and Martin Grønne: ${JSON.stringify(results.bakspejl)}`);
  assert.deepEqual(results.bakspejl.map(({ title }) => title).sort(), results.bakspejlTitles.slice().sort(), "both current Bakspejl title rows retain Martin Grønne as the verified host");
  for (const query of Object.keys(results.bakspejlRanking)) {
    assert.equal(results.bakspejlRanking[query], true, `Bakspejl ranking prefix query ${query}`);
    assert.equal(results.bakspejlHeader[query], true, `Bakspejl header prefix query ${query}`);
  }
  for (const query of ["kolonien grønne", "kolonien grønn", "grønn kolonien"]) {
    assert.deepEqual(results.bakspejlQueryTitles[query], ["Koloni til salg", "Kolonien"], `complete and unfinished word queries preserve both relevant Bakspejl results: ${query}`);
  }
  for (const query of results.queries) {
    assert.equal(results.header[query], true, `header cross-field query ${query}`);
    assert.equal(results.ranking[query], true, `ranking cross-field query ${query}`);
  }
  for (const [query, matches] of Object.entries(results.shortTitleSearch)) {
    assert.equal(matches.ranking, true, `short title prefix ranking query ${query}`);
    assert.equal(matches.header, true, `short title prefix header query ${query}`);
    assert.equal(matches.rankingFirst, true, `short title prefix ranks the canonical podcast first in ranking results: ${query}`);
    assert.equal(matches.headerFirst, true, `short title prefix ranks the canonical podcast first in header suggestions: ${query}`);
  }
  assert.deepEqual(results.shortTwoLetterTitleSearch, { ranking: true, header: true, genericTitleWord: true, noGenericSubstring: false });
  assert.deepEqual(results.hostPrefixTarget, { id: "ikke et ord om politik", title: "Ikke Et Ord Om Politik", host: "Morten Messerschmidt" }, "host-prefix regression uses the existing catalogue podcast and host");
  for (const [query, matches] of Object.entries(results.hostPrefixSearch)) {
    assert.equal(matches.ranking, true, `short ordered host prefix matches in ranking search: ${query}`);
    assert.equal(matches.header, true, `short ordered host prefix appears in header search: ${query}`);
    assert.equal(matches.label, "Vært", `host-prefix result is labelled Vært: ${query}`);
  }
  assert.deepEqual(results.sigTarget, { id: "sig det løgn", title: "Sig det' løgn" }, "the typeahead regression is anchored to the actual catalogue identity");
  assert.deepEqual(results.numberSearch.catalogueTarget, { id: "112 for knuste hjerter", title: "112 for knuste hjerter" }, "the number regression is anchored to the existing catalogue identity");
  assert.equal(results.numberSearch.ranking112, true, "a complete numeric title word matches without requiring the whole title");
  assert.equal(results.numberSearch.header112, true, "header and mobile suggestion matching find the numeric title word");
  assert.equal(results.numberSearch.header112First, "112 for knuste hjerter", "an exact numeric title word ranks above weak metadata matches");
  assert.equal(results.numberSearch.ranking112Fo, true, "numeric title typeahead keeps the existing multiword title match");
  assert.equal(results.numberSearch.header112Fo, true, "header typeahead keeps the existing 112 fo match");
  assert.equal(results.numberSearch.rankingList112, true, "the ranking list returns the actual podcast for query 112");
  assert.equal(results.numberSearch.rankingList112Fo, true, "the ranking list retains the 112 fo result");
  assert.equal(results.numberSearch.rankingList11IsNot112, true, "ranking search does not expand 11 to 112");
  assert.deepEqual(Object.fromEntries(Object.entries(results.numberSearch).filter(([key]) => key.startsWith("no"))), {
    no11Prefix: false,
    no11LongNumberFragment: false,
    noNumericPrefixInTitleSequence: false,
    noMiddleDigitsInLongNumber: false,
    noSingleDigitPrefix: false,
    noNumericMetadata: false
  }, "numeric queries reject prefixes, interior substrings, and metadata-only matches");
  assert.equal(results.numberSearch.singleDigitHeaderReady, true, "one-digit input can open exact numeric title results in header and mobile search");
  assert.equal(results.numberSearch.oneLetterTextHeaderReady, false, "one-letter text searches stay disabled");
  assert.deepEqual(Object.fromEntries(Object.entries(results.numberSearch).filter(([key]) => ["start", "middle", "end", "exactSingleDigit"].includes(key))), {
    start: true,
    middle: true,
    end: true,
    exactSingleDigit: true
  }, "numeric title words match at every title position, including a precise one-digit word");
  assert.deepEqual(results.specialCharacterSearch, {
    slash: true,
    slashSpaced: true,
    ampersandTarget: { id: "q og co", title: "Q&CO" },
    ampersand: true,
    ampersandHeader: true,
    apostrophe: true,
    hyphen: true,
    enver: true,
    bakspejl: true
  }, "slash, ampersand, apostrophe, hyphen, Danish, and existing title searches stay intact");
  for (const query of results.sigTypeaheadQueries) {
    assert.deepEqual(results.sigTypeahead[query], { ranking: true, header: true, headerFirst: true }, `Sig det' løgn remains the visible top suggestion through title typing: ${JSON.stringify(query)}`);
  }
  assert.ok(results.shortMiddleTitleSequences.length >= 3, `several catalog titles with short middle words stay searchable as ordered typeahead prefixes: ${JSON.stringify(results.shortMiddleTitleSequences)}`);
  assert.equal(new Set(results.shortMiddleTitleSequences.map(({ id }) => id)).size, results.shortMiddleTitleSequences.length, "typeahead examples use distinct canonical podcast identities");
  assert.deepEqual(results.negative, { ranking: false, header: false, noFuzzyIdentity: false, noSubstringAcrossFields: false, noShortPrefixCollision: false, noMidWordTitleMatch: false, noShortHostOnlyMatch: false, noTwoLetterHostPrefixCollision: false, noOneLetterHostPrefix: false, noCrossFieldHostPrefix: false, noMisorderedHostPrefix: false, noUnrelatedHostPrefix: false, noShortGeneralHostPrefix: false, fourLetterGeneralHostPrefix: true, noTwoLetterSubstring: false, noShortQuery: false, noOneLetterPrefix: false, noTwoLetterMultiwordPrefix: false, noStopWordCrossFieldCombination: false, noUnrelatedSigTitle: false, noRomanPrefixInTitleSequence: false, noNumericPrefixInTitleSequence: false, noShortStopWord: false, noShortNumericOrRoman: false });
  assert.deepEqual(results.aliases, { radio24: true, radio4: true, danish: true });
  assert.ok(results.secondWarQueries.every((query) => results.secondWarResults[query].length > 0), "all WWII partial and complete queries find actual catalogue entries");
  for (const query of results.secondWarQueries.slice(1)) {
    assert.deepEqual(results.secondWarResults[query], results.secondWarResults["2. ve"], `partial WWII query ${query} preserves the exact relevant podcast ID set`);
  }
  assert.equal(results.secondWarResults["2. ve"].length, 10, "partial WWII search retains all ten existing topic results");
  assert.equal(results.firstWarQuery.some((id) => results.secondWarResults["2. ve"].includes(id)), false, "first-world-war partial query never returns second-world-war IDs");
  for (const query of results.coldWarQueries.slice(1)) {
    assert.deepEqual(results.coldWarResults[query], results.coldWarResults["den kolde krig"], `Cold War synonym and partial query ${query} retain the curated result IDs`);
  }
  assert.ok(results.coldWarResults["den kolde krig"].includes("rust i jerntæppet"), "Cold War query includes the actual Rust i jerntæppet catalogue ID");
  assert.ok(results.coldWarResults["den kolde krig"].includes("operation romeo"), "Cold War query includes the actual Operation Romeo catalogue ID");
  assert.ok(results.coldWarResults["den kolde krig"].includes("manden bag glasset"), "Cold War query includes the actual Manden bag glasset catalogue ID");
  assert.equal(results.coldWarResults["den kolde krig"].includes("katynskovens hemmelighed"), false, "Katyn is not automatically classified as a Cold War result");
  assert.equal(results.coldWarResults["den kolde krig"].includes("sovjetunionen lenin og stalins danske agent"), false, "the Lenin podcast is not automatically classified as a Cold War result");
  assert.deepEqual(results.berlinWallResults["murens fald"], ["grænsevagten der væltede berlinmuren"], "Berlin Wall relation is limited to exact, catalogue-backed topic evidence");
  assert.deepEqual(results.berlinWallResults["murens fal"], results.berlinWallResults["murens fald"], "related topic query safely updates while typing its final word");
  assert.deepEqual(results.berlinWallResults["Berlinmurens fald"], results.berlinWallResults["murens fald"], "direct topic search and its documented relation reach the same actual ID");
  for (const id of ["katynskovens hemmelighed", "manden bag glasset", "monsteret i tjernobyl", "eksplosionen der maske ændrede verden", "lenin"]) {
    assert.ok(results.sovietIds.includes(id), `Soviet Union search includes existing direct catalogue evidence: ${id}`);
  }
  assert.ok(results.broadKoldResults.length > 0, "short kold query still searches ordinary existing word prefixes");
  assert.equal(results.worldWarAmbiguity.first.some((id) => results.secondWarResults["2. ve"].includes(id)), false, "World War I remains distinct from World War II");
  assert.deepEqual(results.worldWarAmbiguity.ambiguous, [], "ambiguous world war query does not expand into either war group");
  assert.deepEqual(results.worldWarAmbiguity.loneRomanPrefix, [], "single-letter Roman numeral does not prefix-expand to World War II");
  assert.ok(Object.values(results.secondWarRatings).some((rating) => Number.isFinite(Number(rating))), "search results retain their catalogue ratings");
  assert.equal(results.matchingGenreFilter, true, "active matching genre filters still apply alongside search");
  assert.equal(results.nonmatchingGenreFilter, false, "active nonmatching genre filters still exclude the podcast");
  assert.equal(results.afterFilterRating, results.rating, "search and filters do not alter the rating shown");

  const deepLink = `http://127.0.0.1:${server.address().port}/?s=tamm%20krig#ranglister`;
  await page.goto(deepLink, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => state.searchTerm === "tamm krig" && getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "krig"));
  for (const width of [320, 375, 390, 768, 1024, 1101, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 430 ? 844 : 900 });
    const layout = await page.evaluate(() => ({
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      searchValue: document.getElementById("searchInput")?.value,
      match: getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "krig")
    }));
    assert.ok(layout.documentWidth <= width + 1, `horizontal overflow at ${width}px: ${JSON.stringify(layout)}`);
    assert.equal(layout.searchValue, "tamm krig");
    assert.equal(layout.match, true);
  }

  await page.goto(`http://127.0.0.1:${server.address().port}/?s=112#ranglister`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => state.searchTerm === "112" && getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "112 for knuste hjerter"));
  assert.equal(await page.locator("#searchInput").inputValue(), "112", "shareable ranking URLs retain numeric search terms");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => state.podcasts?.length > 0);
  const desktopSearchInput = page.locator("#desktopHeaderSearchInput");
  await desktopSearchInput.fill("enver hoxha");
  const desktopHoxResult = page.locator("[data-header-search-index]").filter({ hasText: "Enver Hoxha" }).first();
  await desktopHoxResult.waitFor({ state: "visible" });
  assert.ok((await desktopHoxResult.innerText()).includes("Enver Hoxha"), "desktop suggestions show the exact podcast for a specific name query");
  await desktopHoxResult.click();
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("Enver Hoxha"), "desktop suggestion opens the matching podcast");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });

  await desktopSearchInput.fill("");
  await desktopSearchInput.pressSequentially("112");
  await page.waitForFunction(() => headerSearchState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  await desktopSearchInput.fill("112");
  const desktop112Result = page.locator("[data-header-search-index]").filter({ hasText: "112 for knuste hjerter" }).first();
  await desktop112Result.waitFor({ state: "visible" });
  assert.equal(await page.evaluate(() => getPodcastId(headerSearchState.matches[0]?.podcast)), "112 for knuste hjerter", "desktop header puts the exact numeric title result first");
  await desktopSearchInput.press("ArrowDown");
  await desktopSearchInput.press("Enter");
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("112 for knuste hjerter"), "desktop Enter opens the numeric title result");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });
  await desktopSearchInput.fill("11");
  await page.waitForFunction(() => !headerSearchState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  await desktopSearchInput.fill("112 fo");
  await page.waitForFunction(() => headerSearchState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  await desktopSearchInput.fill("2. ve");
  await page.waitForFunction(() => headerSearchState.matches.some(({ podcast }) => getPodcastId(podcast) === "granatmysteriet tv2 ost"));
  await desktopSearchInput.fill("2. verdenskri");
  await page.waitForFunction(() => headerSearchState.matches.some(({ podcast }) => getPodcastId(podcast) === "granatmysteriet tv2 ost"));
  assert.ok(await page.locator("[data-header-search-index]").count() > 0, "desktop header visibly refreshes suggestions while typing a partial synonym");
  for (const query of ["cold war", "murens fal"]) {
    await desktopSearchInput.fill(query);
    if (query === "cold war") {
      await page.waitForFunction(() => headerSearchState.matches.length > 0);
      const headerDebug = await page.evaluate(() => ({ value: elements.desktopHeaderSearchInput.value, matches: headerSearchState.matches.map(({ podcast }) => [getPodcastId(podcast), podcast.title]) }));
      assert.ok(headerDebug.matches.some(([id]) => results.coldWarResults["cold war"].includes(id)), `desktop Cold War suggestions must include catalogue-backed results: ${JSON.stringify(headerDebug)}`);
    } else {
      await page.waitForFunction(() => headerSearchState.matches.some(({ podcast }) => getPodcastId(podcast) === "grænsevagten der væltede berlinmuren"));
    }
    assert.ok(await page.locator("[data-header-search-index]").count() > 0, `desktop header renders curated topic results for ${query}`);
  }
  await desktopSearchInput.fill("");
  await page.waitForFunction(() => headerSearchState.matches.length === 0);

  await desktopSearchInput.fill("");
  let desktopTypedQuery = "";
  for (const character of Array.from("sig det' løgn")) {
    await desktopSearchInput.pressSequentially(character);
    desktopTypedQuery += character;
    if (desktopTypedQuery.startsWith("sig")) {
      await page.waitForFunction(() => headerSearchState.matches.some(({ podcast }) => getPodcastId(podcast) === "sig det løgn"));
      const suggestion = page.locator("[data-header-search-index]").filter({ hasText: "Sig det' løgn" }).first();
      await suggestion.waitFor({ state: "visible" });
      const firstSuggestionId = await page.evaluate(() => getPodcastId(headerSearchState.matches[0]?.podcast));
      assert.equal(firstSuggestionId, "sig det løgn", `title suggestion remains first while typing ${JSON.stringify(desktopTypedQuery)}`);
    }
  }
  await desktopSearchInput.press("ArrowDown");
  assert.ok(await desktopSearchInput.getAttribute("aria-activedescendant"), "desktop ArrowDown activates a suggestion");
  await desktopSearchInput.press("Enter");
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("Sig det' løgn"), "desktop Enter opens the selected title-sequence match");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });
  assert.equal(await desktopSearchInput.inputValue(), "", "opening a desktop result clears the old query");
  await desktopSearchInput.fill("Morten me");
  await page.waitForFunction(() => headerSearchState.matches.some(({ podcast }) => getPodcastId(podcast) === "ikke et ord om politik"));
  const desktopHostMatch = await page.evaluate(() => {
    const index = headerSearchState.matches.findIndex(({ podcast }) => getPodcastId(podcast) === "ikke et ord om politik");
    return { index, label: headerSearchState.matches[index]?.matchLabel || null, focused: document.activeElement?.id === "desktopHeaderSearchInput" };
  });
  assert.equal(desktopHostMatch.label, "Vært", "desktop host-prefix suggestion is labelled Vært");
  assert.equal(desktopHostMatch.focused, true, "desktop search input retains focus while showing host suggestions");
  for (let index = 0; index <= desktopHostMatch.index; index += 1) await desktopSearchInput.press("ArrowDown");
  await desktopSearchInput.press("Enter");
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("Ikke Et Ord Om Politik"), "desktop keyboard navigation opens the host-prefix result");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });

  const rankingPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  rankingPage.on("pageerror", (error) => { throw error; });
  await rankingPage.route(/^https?:\/\/(?!127\.0\.0\.1)/u, (route) => route.abort());
  await rankingPage.goto(`http://127.0.0.1:${server.address().port}/#ranglister`, { waitUntil: "domcontentloaded" });
  await rankingPage.waitForFunction(() => state.podcasts?.length > 0);
  await rankingPage.evaluate(() => handleRankingSourceChange("mads"));
  await rankingPage.waitForFunction(() => state.rankingSource === "mads");
  const rankingSearch = rankingPage.locator("#searchInput");
  await rankingSearch.click();
  await rankingSearch.fill("2. ve");
  await rankingPage.waitForFunction(() => state.searchTerm === "2. ve" && getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "granatmysteriet tv2 ost"));
  const rankingWarResult = rankingPage.locator('#podcastGrid [data-key="granatmysteriet tv2 ost"]').first();
  await rankingWarResult.waitFor({ state: "visible" });
  await rankingSearch.fill("2. verdenskri");
  await rankingPage.waitForFunction(() => state.searchTerm === "2. verdenskri" && getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "granatmysteriet tv2 ost"));
  await rankingWarResult.waitFor({ state: "visible" });
  await rankingSearch.fill("");
  await rankingSearch.click();
  await rankingSearch.fill("ho");
  await rankingPage.waitForFunction(() => state.searchTerm === "ho" && getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "enver hoxha"));
  const rankingHoxResult = rankingPage.locator('#podcastGrid [data-key="enver hoxha"]').first();
  for (let batch = 0; batch < 40 && !(await rankingHoxResult.isVisible()); batch += 1) {
    const loadMore = rankingPage.locator(".load-more-button:visible").last();
    if (!(await loadMore.count())) break;
    await loadMore.press("Enter");
  }
  try {
    await rankingHoxResult.waitFor({ state: "visible" });
  } catch (error) {
    const diagnostic = await rankingPage.evaluate(() => {
      const result = document.querySelector('#podcastGrid [data-key="enver hoxha"]');
      const rect = result?.getBoundingClientRect();
      const filtered = getFilteredPodcasts();
      return {
        route: location.href,
        viewport: innerWidth,
        search: state.searchTerm,
        rankingSource: state.rankingSource,
        filteredCount: filtered.length,
        targetIndex: filtered.findIndex((podcast) => getPodcastId(podcast) === "enver hoxha"),
        renderedCount: document.querySelectorAll("#podcastGrid [data-key]").length,
        resultExists: Boolean(result),
        resultStyle: result && { display: getComputedStyle(result).display, visibility: getComputedStyle(result).visibility, rect: { width: rect.width, height: rect.height, top: rect.top } },
        gridClass: document.querySelector("#podcastGrid")?.className,
        inputValue: document.querySelector("#searchInput")?.value,
        inputReadOnly: document.querySelector("#searchInput")?.readOnly
      };
    });
    throw new Error(`Hoxha ranking result did not render visibly: ${JSON.stringify(diagnostic)}`, { cause: error });
  }
  assert.equal(await rankingHoxResult.isVisible(), true, "ranking search renders the two-letter title prefix result visibly");
  await rankingHoxResult.click();
  await rankingPage.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await rankingPage.locator("#podcastDetailSheet").innerText()).includes("Enver Hoxha"), "ranking result opens the matching podcast");
  await rankingPage.keyboard.press("Escape");
  await rankingPage.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });

  await rankingSearch.fill("112");
  await rankingPage.waitForFunction(() => state.searchTerm === "112" && getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "112 for knuste hjerter"));
  const ranking112Result = rankingPage.locator('#podcastGrid [data-key="112 for knuste hjerter"]').first();
  await ranking112Result.waitFor({ state: "visible" });
  await ranking112Result.click();
  await rankingPage.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await rankingPage.locator("#podcastDetailSheet").innerText()).includes("112 for knuste hjerter"), "ranking search opens the numeric title result");
  await rankingPage.keyboard.press("Escape");
  await rankingPage.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });

  await rankingSearch.fill("");
  for (const query of ["2. ve", "2. verd", "2. verdenskri"]) {
    await rankingSearch.fill(query);
    await rankingPage.waitForFunction(() => state.searchTerm && getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "granatmysteriet tv2 ost"));
    await rankingPage.locator('#podcastGrid [data-key="granatmysteriet tv2 ost"]').first().waitFor({ state: "visible" });
  }
  await rankingSearch.fill("murens fal");
  await rankingPage.waitForFunction(() => getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "grænsevagten der væltede berlinmuren"));
  await rankingPage.locator('#podcastGrid [data-key="grænsevagten der væltede berlinmuren"]').first().waitFor({ state: "visible" });
  await rankingSearch.fill("");
  let rankingTypedQuery = "";
  for (const character of Array.from("sig det' løgn")) {
    await rankingSearch.pressSequentially(character);
    rankingTypedQuery += character;
    if (rankingTypedQuery.startsWith("sig")) {
      await rankingPage.waitForFunction(() => state.searchTerm.startsWith("sig") && getFilteredPodcasts().some((podcast) => getPodcastId(podcast) === "sig det løgn"));
      const rankingSigResult = rankingPage.locator('#podcastGrid [data-key="sig det løgn"]').first();
      await rankingSigResult.waitFor({ state: "visible" });
    }
  }
  await rankingPage.locator('#podcastGrid [data-key="sig det løgn"]').first().click();
  await rankingPage.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await rankingPage.locator("#podcastDetailSheet").innerText()).includes("Sig det' løgn"), "ranking search result opens the matching podcast");
  await rankingPage.keyboard.press("Escape");
  await rankingPage.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });
  await rankingSearch.fill("");
  assert.equal(await rankingSearch.inputValue(), "", "ranking search can be cleared after opening a result");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => state.podcasts?.length > 0);
  await page.locator("[data-home-podcast-search-input]").tap();
  await page.locator("#mobileHomeSearchOverlayInput").waitFor({ state: "visible" });
  await page.locator("#mobileHomeSearchOverlayInput").fill("112");
  await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  assert.equal(await page.evaluate(() => getPodcastId(mobileHomeSearchOverlayState.matches[0]?.podcast)), "112 for knuste hjerter", "mobile search overlay puts the numeric title result first");
  await page.locator("#mobileHomeSearchOverlayInput").fill("11");
  await page.waitForFunction(() => !mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  await page.locator("#mobileHomeSearchOverlayInput").fill("112 fo");
  await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  await page.locator("#mobileHomeSearchOverlayInput").fill("2. ve");
  await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "granatmysteriet tv2 ost"));
  await page.locator("#mobileHomeSearchOverlayInput").fill("2. verdenskri");
  await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "granatmysteriet tv2 ost"));
  assert.ok(await page.locator("#mobileHomeSearchOverlayResults [data-mobile-home-search-index]").count() > 0, "mobile overlay updates visible suggestions during partial synonym typing");
  await page.locator("#mobileHomeSearchOverlayInput").fill("cold war");
  await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.length > 0);
  assert.ok(await page.locator("#mobileHomeSearchOverlayResults [data-mobile-home-search-index]").count() > 0, "mobile overlay renders Cold War suggestions from the same enhanced matcher");
  await page.locator("#mobileHomeSearchOverlayInput").fill("murens fal");
  await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "grænsevagten der væltede berlinmuren"));
  await page.locator("#mobileHomeSearchOverlayInput").fill("112 fo");
  await page.locator("#mobileHomeSearchOverlayResults [data-mobile-home-search-index]").first().tap();
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("112 for knuste hjerter"), "mobile touch opens the numeric search result");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });
  await page.locator("[data-home-podcast-search-input]").focus();
  await page.locator("#mobileHomeSearchOverlayInput").waitFor({ state: "visible" });
  const mobileOverlayInput = page.locator("#mobileHomeSearchOverlayInput");
  await mobileOverlayInput.pressSequentially("112");
  await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  await mobileOverlayInput.fill("112");
  await mobileOverlayInput.press("Backspace");
  await page.waitForFunction(() => document.getElementById("mobileHomeSearchOverlayInput").value === "11" && !mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  await mobileOverlayInput.fill("112");
  await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "112 for knuste hjerter"));
  await page.locator("#mobileHomeSearchOverlayResults [data-mobile-home-search-index]").first().tap();
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("112 for knuste hjerter"), "mobile touch opens the 112 result");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });
  await page.locator("[data-home-podcast-search-input]").focus();
  await page.locator("#mobileHomeSearchOverlayInput").waitFor({ state: "visible" });
  await page.locator("#mobileHomeSearchOverlayInput").fill("tamm krig");
  await page.waitForFunction(() => getHeaderSearchMatches("tamm krig").some(({ podcast }) => getPodcastId(podcast) === "krig"));
  await page.locator("#mobileHomeSearchOverlayClear").click();
  assert.equal(await page.locator("#mobileHomeSearchOverlayInput").inputValue(), "", "mobile overlay clear control empties the query");
  await page.locator("#mobileHomeSearchOverlayInput").fill("tamm krig");
  await page.locator("#mobileHomeSearchOverlayInput").press("ArrowDown");
  assert.ok(await page.locator("#mobileHomeSearchOverlayInput").getAttribute("aria-activedescendant"), "keyboard navigation activates a mobile suggestion");
  await page.locator("#mobileHomeSearchOverlayInput").press("Enter");
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("Krig"), "Enter opens the selected search result");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });
  await page.locator("[data-home-podcast-search-input]").focus();
  await page.locator("#mobileHomeSearchOverlayInput").waitFor({ state: "visible" });
  await page.locator("#mobileHomeSearchOverlayInput").fill("tamm krig");
  await page.locator("#mobileHomeSearchOverlayInput").press("Escape");
  assert.equal(await page.locator("#mobileHomeSearchOverlay").getAttribute("aria-hidden"), "true");
  await page.locator("[data-home-podcast-search-input]").focus();
  await page.locator("#mobileHomeSearchOverlayInput").waitFor({ state: "visible" });
  await page.locator("#mobileHomeSearchOverlayInput").fill("enver hoxha");
  await page.waitForFunction(() => getHeaderSearchMatches("enver hoxha").some(({ podcast }) => getPodcastId(podcast) === "enver hoxha"));
  const mobileHoxResult = page.locator('[data-mobile-home-search-index]').filter({ hasText: "Enver Hoxha" }).first();
  await mobileHoxResult.waitFor({ state: "visible" });
  assert.ok((await mobileHoxResult.innerText()).includes("Enver Hoxha"), "mobile overlay shows the matching podcast title");
  await mobileHoxResult.tap();
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("Enver Hoxha"), "mobile touch opens the matching podcast");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });

  await page.locator("[data-home-podcast-search-input]").focus();
  await page.locator("#mobileHomeSearchOverlayInput").waitFor({ state: "visible" });
  const mobileSearchInput = page.locator("#mobileHomeSearchOverlayInput");
  let mobileTypedQuery = "";
  for (const character of Array.from("sig det' løgn")) {
    await mobileSearchInput.pressSequentially(character);
    mobileTypedQuery += character;
    if (mobileTypedQuery.startsWith("sig")) {
      await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "sig det løgn"));
      const suggestion = page.locator("[data-mobile-home-search-index]").filter({ hasText: "Sig det' løgn" }).first();
      await suggestion.waitFor({ state: "visible" });
      const firstSuggestionId = await page.evaluate(() => getPodcastId(mobileHomeSearchOverlayState.matches[0]?.podcast));
      assert.equal(firstSuggestionId, "sig det løgn", `mobile title suggestion remains first while typing ${JSON.stringify(mobileTypedQuery)}`);
    }
  }
  await mobileSearchInput.press("ArrowDown");
  assert.ok(await mobileSearchInput.getAttribute("aria-activedescendant"), "mobile ArrowDown activates a suggestion");
  await mobileSearchInput.press("Enter");
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("Sig det' løgn"), "mobile Enter opens the selected title-sequence match");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });

  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator("[data-home-podcast-search-input]").focus();
    const hostSearchInput = page.locator("#mobileHomeSearchOverlayInput");
    await hostSearchInput.waitFor({ state: "visible" });
    await hostSearchInput.fill("Morten me");
    await page.waitForFunction(() => mobileHomeSearchOverlayState.matches.some(({ podcast }) => getPodcastId(podcast) === "ikke et ord om politik"));
    const hostMatch = await page.evaluate(() => {
      const match = mobileHomeSearchOverlayState.matches.find(({ podcast }) => getPodcastId(podcast) === "ikke et ord om politik");
      return {
        label: match?.matchLabel || null,
        focused: document.activeElement?.id === "mobileHomeSearchOverlayInput",
        documentWidth: document.documentElement.scrollWidth,
        suggestionCount: document.querySelectorAll("#mobileHomeSearchOverlayResults [data-mobile-home-search-index]").length
      };
    });
    assert.equal(hostMatch.label, "Vært", `mobile host search retains the Vært label at ${width}px`);
    assert.equal(hostMatch.focused, true, `mobile search input receives focus at ${width}px`);
    assert.ok(hostMatch.documentWidth <= width + 1, `mobile host results fit ${width}px without horizontal overflow: ${JSON.stringify(hostMatch)}`);
    assert.ok(hostMatch.suggestionCount > 0, `mobile host results render at ${width}px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mobileHomeSearchOverlayInput").press("ArrowDown");
  const mobileHostActiveIndex = await page.evaluate(() => mobileHomeSearchOverlayState.activeIndex);
  const mobileHostTargetIndex = await page.evaluate(() => mobileHomeSearchOverlayState.matches.findIndex(({ podcast }) => getPodcastId(podcast) === "ikke et ord om politik"));
  for (let index = mobileHostActiveIndex; index < mobileHostTargetIndex; index += 1) {
    await page.locator("#mobileHomeSearchOverlayInput").press("ArrowDown");
  }
  assert.ok(await page.locator("#mobileHomeSearchOverlayInput").getAttribute("aria-activedescendant"), "mobile keyboard navigation activates the host-prefix result");
  await page.locator("#mobileHomeSearchOverlayInput").press("Enter");
  await page.locator("#podcastDetailSheet:not(.is-hidden)").waitFor({ state: "visible" });
  assert.ok((await page.locator("#podcastDetailSheet").innerText()).includes("Ikke Et Ord Om Politik"), "mobile Enter opens the host-prefix result");
  await page.keyboard.press("Escape");
  await page.locator("#podcastDetailSheet.is-hidden").waitFor({ state: "attached" });
  console.log(`Cross-field podcast search regression: PASS (${JSON.stringify({ ...searchPerformance, coldHeaderMs: Number(searchPerformance.coldHeaderMs.toFixed(1)), visibleSuggestionMs: Number(searchPerformance.visibleSuggestionMs.toFixed(1)), warmAverageHeaderMs: Number(searchPerformance.warmAverageHeaderMs.toFixed(1)) })})`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
