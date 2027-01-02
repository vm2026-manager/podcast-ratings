import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "package.json"));
const { chromium } = require("playwright");
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://localhost").pathname;
    const filename = path.resolve(root, `.${pathname === "/" ? "/index.html" : decodeURIComponent(pathname)}`);
    if (!filename.startsWith(root + path.sep)) throw Error("outside root");
    const body = await readFile(filename);
    const types = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" };
    res.writeHead(200, { "content-type": types[path.extname(filename)] || "text/html" }); res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
const records = [];
async function snapshot(page, label) {
  const data = await page.evaluate(() => {
    const f = window.__rankingAudit;
    const candidates = getFilteredPodcasts().filter(p => getPodcastKey(p).startsWith("fixture-ranking-"));
    const keys = candidates.map(getPodcastKey);
    const domKeys = [...document.querySelectorAll("#podcastGrid .podcast-card[data-key]")].map(e => e.dataset.key);
    const fields = {};
    for (const id of ["fixture-ranking-a", "fixture-ranking-b", "fixture-ranking-c"]) {
      const p = state.podcastById[id]; const es = getPodcastEpisodeState(p);
      const row = document.querySelector(`#podcastGrid [data-key="${id}"]`);
      fields[id] = { stored: getUserRating(id), displayedFunction: getUserRatingForPodcast(p), rankingValue: getEffectiveOwnRatingForRanking(p), resolved: getPodcastRatingEditState(p).resolved,
        position: keys.indexOf(id) + 1, inDom: Boolean(row), domPosition: domKeys.indexOf(id) + 1, domRank: row?.querySelector(".desktop-ranking-row__number")?.textContent?.trim() || null,
        ownText: row?.querySelector(".desktop-ranking-row__own strong, .desktop-ranking-own-score strong, .podcast-card__mobile-score-field--own strong")?.textContent?.trim() || null,
        error: es.parentUserRatingsError || "" };
    }
    return { diagnostics: { visibleCount: state.visibleCount, gridText: elements.podcastGrid?.textContent?.slice(0,160), html:elements.podcastGrid?.innerHTML?.slice(0,200), body:document.body.className, route:location.hash, status:getDesktopRankingDataState() }, fields, order: keys, domOrder: domKeys.filter(k=>k.startsWith("fixture-ranking-")), calls: structuredClone(f.calls), writes: structuredClone(f.writes), detailOpened: state.activePodcastDetailKey, sortActive: hasDesktopOwnRatingSort(), cacheVersion: state.rankingListCacheVersion };
  });
  records.push({ label, ...data });
  console.log(`PASS browser checkpoint: ${label}`);
  return data;
}
async function session({ fail = false, delay = false, width = 1440, manual = false, savedFail = false, directFail = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/u, route => route.abort());
  await page.goto(origin + "/#ranglister", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => state.podcasts.length > 1000 && state.podcastDataStatus === "ready");
  await page.evaluate(async ({ fail, delay, manual, savedFail, directFail }) => {
    const f = window.__rankingAudit = { calls: [], writes: [], fail, delay, savedFail, directFail, release: null };
    const rows = [];
    function row(id, title, placement, feed = false) { return { "Podcast-ID": id, catalogue_id: `catalogue-${id}`, Titel: title, Udgiver: "Synthetic publisher", Genre: "Historie", "Vuring (1-10)": "7", Placering: String(placement), ...(feed ? { Feed: `https://fixture.invalid/${id}.xml` } : {}) }; }
    rows.push(row("fixture-ranking-a", "Synthetic delayed A", 80, true));
    rows.push(row("fixture-ranking-b", "Synthetic direct B", 1));
    rows.push(row("fixture-ranking-c", "Synthetic episodes-only C", 90, true));
    for (let i=0;i<40;i++) rows.push(row(`fixture-ranking-filler-${i}`, `Synthetic filler ${i}`, i+2));
    if (manual) rows.push({ ...row("fixture-ranking-manual", "Synthetic manual list", 100), manualEpisodes: ["Synthetic manual one", "Synthetic manual two"] });
    state.supabase = null;
    applyPodcastDataRefresh(rows, [], {}, []);
    state.authUser = { id: "fixture-ranking-account" }; state.userScopedRequestGeneration++;
    const direct = [{ podcast_key: "fixture-ranking-a", rating: 6.3 }, { podcast_key: "fixture-ranking-b", rating: 8 }, ...Array.from({ length: 40 }, (_, i) => ({ podcast_key: `fixture-ranking-filler-${i}`, rating: 7 }))];
    f.direct = direct;
    if (manual) {
      direct.push({podcast_key:"fixture-ranking-manual",rating:6.3});
      const episodes = getPodcastManualEpisodes(state.podcastById["fixture-ranking-manual"]);
      window.localStorage.setItem(LOCAL_EPISODE_RATINGS_STORAGE_KEY, JSON.stringify({ [state.authUser.id]: Object.fromEntries(episodes.map((e,i)=>[e.id,{podcastKey:"fixture-ranking-manual",rating:i?9.4:0}])) }));
    }
    state.supabase = { from(table) {
      const filters = {}; let operation = "select";
      const q = { gt: (k,v) => {filters[k+":gt"]=v;return q;}, select: () => q, eq: (k,v) => { filters[k] = v; return q; }, in: () => q, order: () => q, limit: () => q, range: () => q,
        upsert: () => { operation = "upsert"; f.writes.push({table,operation}); throw Error("No writes permitted in audit"); },
        delete: () => { operation = "delete"; f.writes.push({table,operation}); throw Error("No writes permitted in audit"); },
        then: async (resolve, reject) => {
          const originalResolve = resolve;
          resolve = result => originalResolve({ ...result, count: Array.isArray(result.data) ? result.data.length : null });
          try {
            f.calls.push({ table, operation, filters: {...filters} });
            if (table === "saved_podcasts" && f.savedFail) return resolve({data:null,error:{message:"Synthetic saved read failure"}});
            if (table === "user_ratings" && f.directFail) return resolve({data:null,error:{message:"Synthetic direct-rating read failure"}});
            if (table === "user_ratings") return resolve({ data: state.authUser.id === "fixture-account-b" ? [{podcast_key:"fixture-ranking-a",rating:2}] : direct, error: null });
            if (table === "episode_ratings") {
              if (filters["podcast_episodes.podcast_key"]) throw Error("ranking must not issue one episode-rating query per podcast");
              if (f.delay) await new Promise(r=>{f.release=r;});
              if (f.fail) return resolve({data:null,error:{message:"Synthetic read failure"}});
              const keys = filters.user_id === "fixture-account-b" ? ["fixture-ranking-a"] : ["fixture-ranking-a","fixture-ranking-c"];
              return resolve({data:keys.map(key=>({episode_id:`fixture-episode-${key}`,rating:filters.user_id==="fixture-account-b"?4:key.endsWith("-a")?9:8.7,podcast_episodes:{podcast_key:key,is_active:true,source:"rss",description:"",metadata:{}}})),error:null});
            }
            return resolve({ data: [], error: null });
          } catch (e) { return reject(e); }
        }
      }; return q;
    } };
    await fetchUserState();
    state.rankingSource = "mads"; state.desktopRankingLayout = "list";
    state.desktopOwnRatingSortActive = true; state.ownRatingDirection = "desc";
    state.searchTerm = ""; state.activeFilter = null; state.activeHostFilter = null; state.activePublisherFilter = null; state.activeMainSeriesFilter = null;
    state.minimumRating = 0; state.visibleCount = 24; state.currentRoute = "ranglister";
    state.podcastDataStatus = "ready"; state.popularNowActive = false;
    state.communityStatsStatus = "ready"; state.communityStatsHasSuccessfulLoad = true;
    invalidateRankingListCache(); render();
  }, { fail, delay, manual, savedFail, directFail });
  await page.waitForTimeout(600);
  assert.deepEqual(errors, [], "Actual app must not produce runtime errors");
  return { context, page, errors };
}
try {
  const cold = await session();
  await cold.page.waitForFunction(()=>state.ownRatingHydration?.status==="ready");
  const loaded = await snapshot(cold.page,"new-session-complete-before-sort");
  assert.equal(loaded.fields["fixture-ranking-a"].ownText,"9,0");
  assert.equal(loaded.fields["fixture-ranking-a"].domPosition,1);
  assert.equal(loaded.fields["fixture-ranking-c"].domPosition,2);
  assert.equal(loaded.fields["fixture-ranking-b"].domPosition,3);
  assert.equal(loaded.calls.filter(c=>c.table==="episode_ratings").length,1);
  assert.deepEqual(cold.errors,[]);await cold.context.close();
  const delayed = await session({delay:true});
  const pending = await snapshot(delayed.page,"delay-blocks-personal-order");
  assert.equal(pending.fields["fixture-ranking-a"].rankingValue,null);
  assert.equal(pending.domOrder.length,0);
  assert.equal(await delayed.page.locator("#podcastGrid [role=status]").count(),1);
  await delayed.page.evaluate(()=>{renderPodcastGrid();renderPodcastGrid();renderPodcastGrid();});
  await delayed.page.evaluate(()=>{window.__detailPending=fetchPodcastEpisodeParentRatings(state.podcastById["fixture-ranking-a"]);});
  assert.equal(await delayed.page.evaluate(()=>window.__rankingAudit.calls.filter(c=>c.table==="episode_ratings").length),1);
  await delayed.page.evaluate(()=>{window.__rankingAudit.delay=false;window.__rankingAudit.release();});
  await delayed.page.evaluate(()=>window.__detailPending);
  await delayed.page.waitForFunction(()=>document.querySelector('[data-key="fixture-ranking-a"] .desktop-ranking-row__own strong')?.textContent==="9,0");
  const completed = await snapshot(delayed.page,"delay-auto-reorders-and-updates-rank");
  assert.equal(completed.fields["fixture-ranking-a"].domRank,"#1");
  assert.equal(completed.fields["fixture-ranking-c"].domPosition,2);
  assert.deepEqual(delayed.errors,[]);await delayed.context.close();
  const failed = await session({fail:true});
  assert.equal(await failed.page.locator("[data-own-rating-retry]").count(),1);
  await failed.page.evaluate(()=>{renderPodcastGrid();renderPodcastGrid();});
  assert.equal(await failed.page.evaluate(()=>window.__rankingAudit.calls.filter(c=>c.table==="episode_ratings").length),1);
  await failed.page.evaluate(()=>{window.__rankingAudit.fail=false;});
  await failed.page.locator("[data-own-rating-retry]").click();
  await failed.page.waitForFunction(()=>document.querySelector('[data-key="fixture-ranking-a"] .desktop-ranking-row__own strong')?.textContent==="9,0");
  const retried = await snapshot(failed.page,"explicit-retry-recovers-full-order");
  assert.equal(retried.fields["fixture-ranking-a"].domPosition,1);
  assert.equal(retried.calls.filter(c=>c.table==="episode_ratings").length,2);
  assert.deepEqual(failed.errors,[]);await failed.context.close();
  for (const width of [320,390,768]) {
    const mobile = await session({width,delay:true});
    await mobile.page.evaluate(()=>{state.searchTerm="Synthetic delayed A";invalidateRankingListCache();renderPodcastGrid();});
    const unknown=await snapshot(mobile.page,`mobile-${width}-unknown-during-read`);
    assert.equal(unknown.fields["fixture-ranking-a"].ownText,null);
    await mobile.page.evaluate(()=>{window.__rankingAudit.delay=false;window.__rankingAudit.release();});
    await mobile.page.waitForFunction(()=>document.querySelector('.podcast-card__mobile-score-field--own strong')?.textContent==="9,0");
    const known=await snapshot(mobile.page,`mobile-${width}-auto-updated`);
    assert.equal(known.fields["fixture-ranking-a"].ownText,"9,0");
    assert.equal(await mobile.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(mobile.errors,[]);await mobile.context.close();
  }
  const focus=await session({width:390,delay:true});
  await focus.page.evaluate(()=>{state.searchTerm="Synthetic delayed A";invalidateRankingListCache();renderPodcastGrid();});
  const focusButton=focus.page.locator('[data-key="fixture-ranking-a"] .rate-button[data-action="open-rating"]');
  assert.doesNotMatch(await focus.page.locator('[data-key="fixture-ranking-a"] .rating-summary--community').getAttribute("aria-label") || "",/6,3/);
  await focusButton.focus();
  const anchorBefore=await focus.page.evaluate(()=>{window.scrollTo(0,150);const card=document.querySelector('[data-key="fixture-ranking-a"]');return {top:card.getBoundingClientRect().top,action:document.activeElement?.getAttribute("data-action")};});
  await focus.page.evaluate(()=>{window.__rankingAudit.delay=false;window.__rankingAudit.release();});
  await focus.page.waitForFunction(()=>document.querySelector('.podcast-card__mobile-score-field--own strong')?.textContent==="9,0");
  const anchorAfter=await focus.page.evaluate(()=>({top:document.querySelector('[data-key="fixture-ranking-a"]').getBoundingClientRect().top,action:document.activeElement?.getAttribute("data-action")}));
  assert.ok(Math.abs(anchorAfter.top-anchorBefore.top)<=2,"async hydration preserves the visible card anchor");
  assert.equal(anchorAfter.action,anchorBefore.action,"async DOM replacement restores keyboard focus");
  assert.deepEqual(focus.errors,[]);await focus.context.close();
  const saved=await session({savedFail:true});
  await saved.page.waitForFunction(()=>state.ownRatingHydration?.status==="ready");
  assert.equal(await saved.page.evaluate(()=>getUserRatingForPodcast(state.podcastById["fixture-ranking-a"])),9);
  assert.equal(await saved.page.evaluate(()=>state.personalizationUserStateStatus),"error");
  await saved.context.close();
  const directError=await session({directFail:true});
  assert.equal(await directError.page.locator("[data-own-rating-retry]").count(),1);
  await directError.page.evaluate(()=>window.__rankingAudit.directFail=false);
  await directError.page.locator("[data-own-rating-retry]").click();
  await directError.page.waitForFunction(()=>document.querySelector('[data-key="fixture-ranking-a"] .desktop-ranking-row__own strong')?.textContent==="9,0");
  assert.equal(await directError.page.evaluate(()=>window.__rankingAudit.calls.filter(c=>c.table==="episode_ratings").length),1);
  assert.deepEqual(directError.errors,[]);await directError.context.close();
  const manual=await session({manual:true});
  await manual.page.waitForFunction(()=>state.ownRatingHydration?.status==="ready");
  assert.equal(await manual.page.evaluate(()=>getUserRatingForPodcast(state.podcastById["fixture-ranking-manual"])),4.7);
  assert.equal(await manual.page.evaluate(()=>getEpisodePodcastConfig(state.podcastById["fixture-ranking-manual"])),null);
  assert.deepEqual(manual.errors,[]);await manual.context.close();
  const switched=await session({delay:true});
  await switched.page.evaluate(async()=>{
    const f=window.__rankingAudit;f.oldRelease=f.release;f.delay=false;
    invalidateUserScopedRequests();clearUserScopedState();state.authUser={id:"fixture-account-b"};
    await fetchUserState();renderPodcastGrid();
  });
  await switched.page.waitForFunction(()=>state.ownRatingHydration?.status==="ready");
  assert.equal(await switched.page.evaluate(()=>getUserRatingForPodcast(state.podcastById["fixture-ranking-a"])),4);
  await switched.page.evaluate(()=>window.__rankingAudit.oldRelease());
  await switched.page.waitForTimeout(100);
  assert.equal(await switched.page.evaluate(()=>getUserRatingForPodcast(state.podcastById["fixture-ranking-a"])),4);
  assert.deepEqual(switched.errors,[]);await switched.context.close();
  assert.ok(records.every(r=>r.writes.length===0));
  console.log("PASS: complete cold-session own ranking, read deduplication, delayed/error/retry, manual zero+decimal, mobile refresh and account isolation; zero parent writes");
} finally {await browser.close();await new Promise(r=>server.close(r));}
