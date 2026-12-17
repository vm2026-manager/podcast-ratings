import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { homeFiles } from "./build-homepage.mjs";

// Exercise the Pages build without contacting the live site or writing fixtures.
const root = new URL("../", import.meta.url);
const html = (await readFile(new URL("index.html", root), "utf8"))
  .replace("window.homepageAssets = false;", "window.homepageAssets = true;");
const browser = await chromium.launch();
try {
  for (const width of [320, 390, 820, 1440, null]) {
    const page = await browser.newPage({ viewport: { width: width ?? 390, height: 844 }, hasTouch: width < 1000 });
    const errors = [];
    const requested = new Set();
    page.on("pageerror", error => errors.push(error.message));
    if (width === 320) await page.emulateMedia({ reducedMotion: "reduce" });
    let releasePreview;
    const pendingPreview = new Promise(resolve => { releasePreview = resolve; });
    let resume;
    const delayed = new Promise(resolve => { resume = resolve; });
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== "https://local.invalid") return route.abort();
      const name = url.pathname.slice(1);
      requested.add(name);
      if (!name) return route.fulfill({ contentType: "text/html", body: html });
      if (homeFiles.has(name)) {
        if (!width) return route.abort();
        if (name === "data/homepage.json") await pendingPreview;
        return route.fulfill({ contentType: "application/json", body: homeFiles.get(name) });
      }
      if (name === "data/podcasts.json" && width) await delayed;
      const file = new URL(name, root);
      if (!file.href.startsWith(root.href)) return route.abort();
      try {
        await route.fulfill({ path: fileURLToPath(file) });
      } catch {
        await route.abort();
      }
    });
    try {
      await page.goto("https://local.invalid/#forside", { waitUntil: "domcontentloaded" });
      const snapshot = () => page.evaluate(() => ({
        keys: getHomeHeroPodcasts().map(getPodcastKey),
        titles: getHomeFeaturedReviewQueue().map(r => r.title),
        overflow: document.documentElement.scrollWidth > innerWidth
      }));
      if (width) {
        const pending = page.locator(".home-featured__content .home-loading-card");
        await pending.waitFor({ state: "attached" });
        assert.equal(await pending.getAttribute("aria-hidden"), "true");
        assert.equal((await snapshot()).overflow, false);
        assert.ok(await page.locator(".home-popular__grid .home-loading-card").count());
        const animation = await pending.evaluate(el => getComputedStyle(el.firstElementChild, "::after").animationName);
        assert.equal(animation, width === 320 ? "none" : "home-data-sweep");
        releasePreview();
        await page.waitForFunction(() => state.homePreview);
        assert.equal(await pending.count(), 0);
        assert.equal(await page.locator(".home-rail-loading").count(), 0);
        const first = await snapshot();
        assert.equal(first.overflow, false);
        assert.equal(await page.locator(".home-featured__track").count(), 0, "hidden slides wait for the catalogue");
        assert.equal(requested.has("ranking-movement.js"), false);
        assert.equal(requested.has("ranking-sidebar-refinement.css"), false);
        const cover = page.locator('[data-home-hero-slot="0"]');
        if (await cover.isVisible()) await cover.press("Enter");
        else await cover.evaluate(button => button.click());
        resume();
        await page.waitForFunction(() => state.podcastDataStatus === "ready" && state.activePodcastDetailKey);
        assert.equal(await page.evaluate(() => state.activePodcastDetailKey), first.keys[0]);
        assert.deepEqual(await snapshot(), first);
        if (width >= 1101) assert.equal(await page.locator(".home-featured__track").count(), 1);
        assert.equal(await page.locator(".home-loading-block").count(), 0);
        const fixed = page.locator(".home-hero__fixed-cover--center img");
        assert.equal(await fixed.getAttribute("sizes"), "72px", "fixed Genstart cover uses the small display size");
        assert.match(await fixed.getAttribute("srcset"), /genstart-.*480w/, "fixed cover retains the registered source");
        await page.keyboard.press("Escape");
        await page.evaluate(() => { location.hash = "ranglister"; });
        await page.waitForFunction(() => window.PodcastRankingMovement);
        assert.ok(requested.has("ranking-sidebar-refinement.css"));
      } else {
        await page.waitForFunction(() => state.podcastDataStatus === "ready");
        assert.ok(requested.has("data/podcast-cover-manifest.json"));
        assert.ok((await snapshot()).keys.length);
      }
      assert.deepEqual(errors, []);
      console.log("Homepage OK", width ?? "without generated files");
    } finally {
      releasePreview();
      resume();
      await page.close();
    }
  }
} finally {
  await browser.close();
}
