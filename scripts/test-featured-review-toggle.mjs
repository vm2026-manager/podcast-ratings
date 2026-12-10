import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const mobileCss = readFileSync(new URL("../mobile-featured-detail.css", import.meta.url), "utf8");

assert.match(
  app,
  /featuredReviewToggle\.hidden = !isMobile \|\| !hasOverflow/u,
  "the read-more toggle is enabled only on mobile when the saved review exceeds its collapsed layout"
);
assert.match(
  app,
  /featuredReview\.scrollHeight > featuredReview\.clientHeight \+ 1/u,
  "the saved review must contain clipped text before the toggle is enabled"
);
assert.match(
  mobileCss,
  /\.home-featured__review-toggle\[hidden\][\s\S]*?display:\s*none\s*!important/u,
  "mobile toggle styling must not override the hidden state when no more review text exists"
);

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent(`
    <body class="page-forside">
      <div id="pageIntroPanel">
        <div class="home-featured__review-wrap">
          <p class="home-featured__review">En kort anmeldelse uden mere gemt tekst.</p>
          <button class="home-featured__review-toggle" type="button" hidden>Læs mere</button>
        </div>
      </div>
    </body>
  `);
  await page.addStyleTag({ content: mobileCss });

  const toggle = page.locator(".home-featured__review-toggle");
  assert.equal(await toggle.evaluate((element) => getComputedStyle(element).display), "none",
    "a recommendation with no overflow must not visibly render the toggle");

  await toggle.evaluate((element) => { element.hidden = false; });
  assert.equal(await toggle.evaluate((element) => getComputedStyle(element).display), "inline-flex",
    "the toggle remains visible when the review contains more text");
} finally {
  await browser.close();
}

console.log("Featured review read-more visibility checks passed.");
