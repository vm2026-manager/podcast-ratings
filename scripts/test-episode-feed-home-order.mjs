import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const read = (file) => readFile(fileURLToPath(new URL(file, import.meta.url)), "utf8");
const [app, css, index] = await Promise.all([
  read("../app.js"),
  read("../episode-feed.css"),
  read("../index.html")
]);

const feedMarkup = app.match(/<section class="episode-feed"[\s\S]*?<\/section>/u)?.[0] || "";
assert.ok(feedMarkup, "homepage includes the followed-episode section");
assert.match(css, /\.episode-feed\s*\{[^}]*order:\s*3\s*;/u,
  "feed follows the hero shortcuts and genre row in the home grid");
assert.match(css, /\.episode-feed\s*\{[^}]*grid-column:\s*1\s*\/\s*-1\s*;/u,
  "feed spans the homepage grid");
assert.match(css, /\.episode-follow-bell\.is-following\s*\{[^}]*background:\s*#fff0e5[^}]*box-shadow:/u,
  "followed state has a stronger orange surface and ring");
assert.match(css, /\.episode-follow-bell\.is-following\s+svg\s+path:first-child\s*\{\s*fill:\s*currentColor;/u,
  "followed bell body is filled");
assert.match(css, /\.episode-feed-row\s*\{[^}]*grid-template-columns:\s*58px minmax\(0, 1fr\) 150px 275px/u,
  "desktop date and action columns have stable widths regardless of publisher text");
assert.match(css, /\.episode-feed__list\s*\{[^}]*scrollbar-gutter:\s*stable/u,
  "episode rows reserve scrollbar space before expansion so the first rows do not reflow");
assert.match(app, /data-episode-feed-key="\$\{escapeHtml\(episodeId\)\}"/u,
  "episode rows have stable keys so expand/collapse reuses existing cards");
assert.match(app, /current\.outerHTML === row\.outerHTML/u,
  "unchanged episode cards keep their existing DOM nodes across feed renders");
assert.match(app, /episodeFeedCollapsePending\s*=\s*wasExpanded/u,
  "collapse keeps expanded rows mounted until the height animation completes");
assert.match(app, /duration:\s*300,\s*easing:\s*"cubic-bezier\(\.22, 1, \.36, 1\)"/u,
  "feed height uses a smooth, consistent animation duration");
assert.match(app, /button\.onclick\s*=\s*\(\)\s*=>/u,
  "re-rendering reused episode cards replaces click handlers instead of stacking them");
assert.match(index, /episode-feed\.css\?v=20261204-pc-mobile-episode-feed-smooth-v6/u,
  "homepage requests the updated feed stylesheet");
assert.match(index, /episode-feed-smooth-20261204-v1=1/u,
  "homepage requests the updated feed renderer");
assert.match(index, /episode-feed-mobile-spacing-20261204-v1=1/u,
  "homepage requests the updated mobile feed renderer");
assert.match(app, /<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5 3\.5v9l7-4\.5-7-4\.5Z"><\/path><\/svg><span>Lyt hos \$\{escapeHtml\(publisher\)\}<\/span>/u,
  "listen action uses a crisp inline SVG icon rather than a platform-dependent text glyph");
assert.match(css, /html body\.page-forside #pageIntroPanel \.episode-feed\s*\{[^}]*width: calc\(100% \+ var\(--home-mobile-pad, 14px\) \+ var\(--home-mobile-pad, 14px\)\)/u,
  "mobile feed cancels the duplicated inset from the page shell and intro panel");

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  for (const width of [320, 375, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.setContent(`<!doctype html><html><head><style>
      ${css}
      * { box-sizing: border-box; }
      body { margin: 0; font: 16px Arial, sans-serif; }
      .page-shell { padding-inline: 14px; }
      #pageIntroPanel { --home-mobile-pad: 14px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding-inline: 14px; }
      .home-hero { order: 1; min-height: 100px; }
      .home-quick-cards { order: 2; min-height: 60px; }
      .home-primary-row { order: 4; min-height: 60px; }
      .home-secondary-row { display: contents; }
      .home-genres { order: 3; min-height: 60px; }
      .home-popular { order: 6; min-height: 40px; }
      .episode-feed-row__cover { width: 58px; height: 58px; background: #f8e6d7; }
      .episode-feed-row__actions > * { min-width: 0; }
    </style></head><body class="page-forside"><main class="page-shell"><div id="pageIntroPanel">
      <div class="home-hero">Hero</div><div class="home-quick-cards">Genveje</div>
      <div class="home-primary-row">Ugens anbefaling</div>
      <div class="home-secondary-row"><section class="home-genres">Top i genrer</section></div>
      <section class="episode-feed"><div class="episode-feed__heading"><div><h2>Nye episoder</h2></div><button class="episode-feed__all">Se alle</button></div><div class="episode-feed__list">
        ${Array.from({ length: 10 }, (_, index) => {
          const publisher = ["DR", "RADIO IIII", "Jyllands-Posten"][index % 3];
          return `<article class="episode-feed-row"><span class="episode-feed-row__cover"></span><div class="episode-feed-row__copy"><a class="episode-feed-row__title">En titel, der gerne må være lang og gå over flere linjer</a></div><time class="episode-feed-row__date"><span>Udgivet</span>2. december 2026</time><div class="episode-feed-row__actions"><a class="episode-feed-row__listen"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5 3.5v9l7-4.5-7-4.5Z"></path></svg><span>Lyt hos ${publisher}</span></a><button class="episode-feed-row__rate">Vurdér</button></div></article>`;
        }).join("")}
      </div></section>
      <section class="home-popular">Populært</section>
      <button class="episode-follow-bell is-following"><svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg></button>
    </div></main></body></html>`);

    const geometry = await page.evaluate(() => {
      const panel = document.querySelector("#pageIntroPanel");
      const shell = document.querySelector(".page-shell");
      const list = panel.querySelector(".episode-feed__list");
      const rows = [...list.children];
      rows.slice(3).forEach((row) => row.remove());
      const firstThree = () => rows.slice(0, 3).map((row) => {
        const rect = row.getBoundingClientRect();
        return [Math.round(rect.width * 10) / 10, Math.round(rect.height * 10) / 10];
      });
      const collapsedRows = firstThree();
      list.classList.add("is-expanded");
      rows.slice(3).forEach((row) => list.append(row));
      const expandedRows = firstThree();
      const top = (selector) => Math.round(panel.querySelector(selector).getBoundingClientRect().top);
      const dates = [...panel.querySelectorAll(".episode-feed-row__date")].map((el) => Math.round(el.getBoundingClientRect().left));
      const actions = [...panel.querySelectorAll(".episode-feed-row__actions")].map((el) => el.getBoundingClientRect());
      const listen = panel.querySelector(".episode-feed-row__listen");
      const listenIcon = listen.querySelector("svg");
      const bell = panel.querySelector(".episode-follow-bell");
      return {
        hero: top(".home-hero"), quick: top(".home-quick-cards"), genres: top(".home-genres"),
        feed: top(".episode-feed"), featured: top(".home-primary-row"), dates,
        feedLeft: Math.round(panel.querySelector(".episode-feed").getBoundingClientRect().left),
        shellContentLeft: Math.round(shell.getBoundingClientRect().left + 14),
        listenHeight: Math.round(listen.getBoundingClientRect().height),
        listenRadius: getComputedStyle(listen).borderRadius,
        listenIconWidth: Math.round(listenIcon.getBoundingClientRect().width),
        listenColor: getComputedStyle(listen).color,
        actionsWithinViewport: actions.every((rect) => rect.right <= document.documentElement.clientWidth),
        documentWidth: document.documentElement.scrollWidth,
        bellFill: getComputedStyle(bell.querySelector("path")).fill,
        collapsedRows, expandedRows,
        scrollbarGutter: getComputedStyle(list).scrollbarGutter
      };
    });
    assert.ok(geometry.feed > geometry.hero && geometry.feed > geometry.quick && geometry.feed > geometry.genres,
      `${width}px feed appears after the hero and shortcut/genre row`);
    assert.ok(geometry.feed < geometry.featured, `${width}px feed appears before the weekly recommendation`);
    assert.equal(new Set(geometry.dates).size, 1, `${width}px release dates share one aligned column`);
    assert.ok(geometry.actionsWithinViewport, `${width}px listen/rate actions remain within the viewport`);
    assert.ok(geometry.documentWidth <= width, `${width}px page has no horizontal overflow`);
    assert.equal(geometry.bellFill, "rgb(244, 81, 11)", `${width}px followed bell is orange-filled`);
    assert.deepEqual(geometry.expandedRows, geometry.collapsedRows,
      `${width}px the first three episode cards keep the same size when the feed expands`);
    if (width > 768) assert.match(geometry.scrollbarGutter, /stable/u, `${width}px episode list reserves a stable scrollbar gutter`);
    else {
      assert.equal(geometry.scrollbarGutter, "auto", `${width}px mobile feed has no internal scrollbar gutter`);
      assert.equal(geometry.feedLeft, geometry.shellContentLeft,
        `${width}px mobile feed aligns with the other homepage content instead of receiving a double inset`);
      assert.ok(geometry.listenHeight >= 50, `${width}px mobile listen and rate actions have comfortable tap targets`);
      assert.equal(geometry.listenRadius, "14px", `${width}px mobile listen action matches the rate button shape`);
      assert.ok(geometry.listenIconWidth >= 15, `${width}px mobile listen action renders its SVG play icon`);
      assert.equal(geometry.listenColor, "rgb(244, 90, 18)", `${width}px mobile listen action uses the site's orange text color`);
    }
  }
} finally {
  await browser.close();
}

console.log("Followed episode feed order, aligned dates, responsive bounds and filled bell state passed.");
