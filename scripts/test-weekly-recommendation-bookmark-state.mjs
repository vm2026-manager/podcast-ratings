import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const [app, style, mobileCss, index] = await Promise.all([
  readFile(new URL("../app.js", import.meta.url), "utf8"),
  readFile(new URL("../style.css", import.meta.url), "utf8"),
  readFile(new URL("../mobile-featured-detail.css", import.meta.url), "utf8"),
  readFile(new URL("../index.html", import.meta.url), "utf8")
]);

const featuredStart = app.indexOf("function renderHomeFeatured(");
const featuredEnd = app.indexOf("\nfunction ", featuredStart + 1);
assert.ok(featuredStart >= 0, "the homepage recommendation renderer exists");
const featuredRenderer = app.slice(featuredStart, featuredEnd);

assert.match(
  featuredRenderer,
  /home-featured__mobile-meta-row[\s\S]*home-featured__favorite--mobile/u,
  "the mobile favorite button sits beside the recommendation tags"
);
assert.match(
  featuredRenderer,
  /querySelectorAll\("\.home-featured__favorite"\)[\s\S]*renderFavoriteButton\(favoriteButton, featuredPodcastKey\)[\s\S]*handleFavoriteToggle\(event, podcast\)/u,
  "desktop and mobile buttons share favorite state and toggle behavior"
);
assert.match(
  app,
  /button\.classList\.toggle\("is-saved", isFavorite\)[\s\S]*button\.setAttribute\("aria-pressed", String\(Boolean\(isFavorite\)\)\)/u,
  "saved state is exposed visually and to assistive technology"
);

const mobileRulesStart = mobileCss.indexOf("@media (max-width: 768px)");
const mobileRules = mobileCss.slice(mobileRulesStart);
assert.match(
  mobileRules,
  /home-featured__favorite--mobile:not\(\.is-saved\)[\s\S]*color:\s*#fff\s*!important/u,
  "an unsaved recommendation has a white bookmark on mobile"
);
assert.match(
  mobileRules,
  /home-featured__favorite--mobile:not\(\.is-saved\) \.favorite-button__icon path[\s\S]*stroke:\s*#fff\s*!important/u,
  "the unsaved bookmark outline itself is white"
);
assert.match(
  mobileRules,
  /home-featured__favorite--mobile\.is-saved[\s\S]*color:\s*#ff6a2b\s*!important/u,
  "a saved recommendation has an orange bookmark on mobile"
);
assert.match(
  mobileRules,
  /home-featured__favorite--mobile\.is-saved \.favorite-button__icon path[\s\S]*fill:\s*currentColor\s*!important[\s\S]*stroke:\s*currentColor\s*!important/u,
  "the saved bookmark is filled orange"
);
assert.doesNotMatch(
  mobileRules,
  /home-featured__favorite--mobile[^{}]*display:\s*none/u,
  "the mobile bookmark is not hidden"
);
assert.match(
  index,
  /mobile-featured-detail\.css\?v=20261212-home-bookmark-state-v1/u,
  "the mobile stylesheet cache version is updated"
);

const browser = await chromium.launch({ headless: true });
try {
  for (const width of [320, 375, 390, 768]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.setContent(`
      <!doctype html>
      <html><head><style>${style}</style><style>${mobileCss}</style></head>
      <body class="page-forside">
        <div id="pageIntroPanel"><div class="home-featured__content">
          <div class="home-featured__mobile-meta-row">
            <button class="favorite-button home-featured__favorite home-featured__favorite--mobile" aria-pressed="false">
              <span><svg class="favorite-button__icon" viewBox="0 0 24 24"><path d="M6.5 4.5h11a1 1 0 0 1 1 1v15l-6.5-4-6.5 4v-15a1 1 0 0 1 1-1Z" /></svg></span>
            </button>
            <button class="favorite-button home-featured__favorite home-featured__favorite--mobile is-saved" aria-pressed="true">
              <span><svg class="favorite-button__icon" viewBox="0 0 24 24"><path d="M6.5 4.5h11a1 1 0 0 1 1 1v15l-6.5-4-6.5 4v-15a1 1 0 0 1 1-1Z" /></svg></span>
            </button>
          </div>
        </div></div>
      </body></html>
    `);

    const states = await page.locator(".home-featured__favorite--mobile").evaluateAll((buttons) =>
      buttons.map((button) => {
        const path = button.querySelector("path");
        return {
          display: getComputedStyle(button).display,
          color: getComputedStyle(button).color,
          fill: getComputedStyle(path).fill,
          stroke: getComputedStyle(path).stroke,
          width: getComputedStyle(button).width
        };
      })
    );
    assert.notEqual(states[0].display, "none", `${width}px unsaved button is visible`);
    assert.equal(states[0].color, "rgb(255, 255, 255)", `${width}px unsaved button is white`);
    assert.equal(states[0].stroke, "rgb(255, 255, 255)", `${width}px unsaved outline is white`);
    assert.equal(states[0].fill, "none", `${width}px unsaved outline stays hollow`);
    assert.equal(states[0].width, "46px", `${width}px bookmark keeps its touch target`);
    assert.equal(states[1].color, "rgb(255, 106, 43)", `${width}px saved button is orange`);
    assert.equal(states[1].stroke, "rgb(255, 106, 43)", `${width}px saved outline is orange`);
    assert.equal(states[1].fill, "rgb(255, 106, 43)", `${width}px saved bookmark is filled`);
    await page.close();
  }

  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await desktop.setContent(`<html><head><style>${style}</style><style>${mobileCss}</style></head><body class="page-forside"><div id="pageIntroPanel"><div class="home-featured__mobile-meta-row"></div></div></body></html>`);
  assert.equal(
    await desktop.locator(".home-featured__mobile-meta-row").evaluate((element) => getComputedStyle(element).display),
    "none",
    "the mobile-only action row stays hidden on desktop"
  );
  await desktop.close();
} finally {
  await browser.close();
}

console.log("Weekly recommendation bookmark state checks passed.");
