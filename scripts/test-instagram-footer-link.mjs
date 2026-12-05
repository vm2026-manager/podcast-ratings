import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const read = (file) => readFile(fileURLToPath(new URL(file, import.meta.url)), "utf8");
const [app, index, baseCss, homeCss, mobileCss] = await Promise.all([
  read("../app.js"),
  read("../index.html"),
  read("../style.css"),
  read("../desktop-home-mockup.css"),
  read("../mobile-layout-regressions.css")
]);

const homeFooterStart = app.indexOf("function renderDesktopHomeFooter(");
const homeFooterEnd = app.indexOf("\nfunction ", homeFooterStart + 10);
assert.ok(homeFooterStart >= 0 && homeFooterEnd > homeFooterStart, "homepage has a generated footer");
const homeFooter = app.slice(homeFooterStart, homeFooterEnd);
const instagramHref = "https://www.instagram.com/podcastlisten.dk/";
const assertInstagramLink = (markup, context) => {
  assert.ok(markup.includes(`href="${instagramHref}"`), `${context} points to the exact Podcastlisten Instagram profile`);
  assert.match(markup, /target="_blank"[\s\S]*?rel="noopener noreferrer"/u, `${context} opens safely in a new tab`);
  assert.match(markup, /aria-label="Følg Podcastlisten på Instagram/u, `${context} has an accessible name`);
  assert.match(markup, /<svg[\s\S]*?aria-hidden="true"[\s\S]*?<rect/u, `${context} includes a decorative Instagram icon`);
};
assertInstagramLink(homeFooter, "homepage footer");
const staticFooter = index.match(/<footer class="site-footer">[\s\S]*?<\/footer>/u)?.[0] || "";
assert.ok(staticFooter, "ranking page has its existing footer");
assertInstagramLink(staticFooter, "ranking footer");
assert.match(index, /footer-instagram-(?:20261204-)?v1=1/u, "homepage requests the latest footer link renderer");

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.setContent(`<!doctype html><html lang="da"><head><style>
      ${baseCss}\n${homeCss}\n${mobileCss}
      * { box-sizing: border-box; }
      body { margin: 0; }
      .page-intro-panel { display: grid; width: 100%; }
      .desktop-home-footer__brand, .desktop-home-footer__mail, .desktop-home-footer__dialog { display: none; }
      .desktop-home-footer__nav { margin: auto; }
      .desktop-home-footer__instagram { display: inline-flex; }
      .site-footer { display: flex; justify-content: center; }
      .ranking-layout { display: flex; flex-direction: column; }
    </style></head><body class="page-forside"><section id="pageIntroPanel" class="page-intro-panel">
      <footer class="desktop-home-footer"><nav class="desktop-home-footer__nav" aria-label="Links i sidefoden">
        <button type="button">Om Podcastlisten.dk</button>
        <a class="desktop-home-footer__instagram" href="${instagramHref}" target="_blank" rel="noopener noreferrer" aria-label="Følg Podcastlisten på Instagram (åbner i en ny fane)">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle class="desktop-home-footer__instagram-dot" cx="17.5" cy="6.5" r="1"></circle></svg><span>Instagram</span>
        </a>
      </nav></footer>
    </section></body></html>`);

    const home = await page.locator(".desktop-home-footer__instagram").evaluate((link) => {
      const rect = link.getBoundingClientRect();
      const footer = getComputedStyle(link.closest(".desktop-home-footer"));
      return {
        visible: rect.width > 0 && rect.height > 0 && getComputedStyle(link).visibility === "visible",
        display: getComputedStyle(link).display,
        footerDisplay: footer.display,
        width: rect.width,
        right: rect.right,
        href: link.href,
        rel: link.rel,
        accessibleName: link.getAttribute("aria-label")
      };
    });
    const shouldBeVisible = width > 768;
    assert.equal(home.visible, shouldBeVisible, `${width}px homepage Instagram link matches the mobile/desktop visibility rule`);
    if (shouldBeVisible) {
      assert.ok(home.width >= 44 && home.right <= width, `${width}px homepage Instagram link has a tappable target without overflow`);
    } else {
      assert.equal(home.display, "none", `${width}px homepage Instagram link is removed from the mobile layout`);
    }
    assert.equal(home.href, instagramHref, `${width}px homepage link destination is exact`);
    assert.equal(home.rel, "noopener noreferrer", `${width}px homepage link is safe in a new tab`);
    assert.match(home.accessibleName, /Podcastlisten på Instagram/u, `${width}px link has an accessible name`);
    assert.equal(home.footerDisplay, width <= 1100 ? "flex" : "grid", `${width}px footer uses its responsive layout`);

    await page.setContent(`<!doctype html><html lang="da"><head><style>
      ${baseCss}\n${homeCss}\n${mobileCss}
      * { box-sizing: border-box; }
      body { margin: 0; }
      .page-shell { width: 100%; }
      .ranking-layout { display: flex; flex-direction: column; }
      .visitor-counter { display: inline-flex; }
    </style></head><body class="page-ranglister"><main class="page-shell"><div class="ranking-layout">
      <footer class="site-footer"><span class="visitor-counter">Besøgstal</span>
        <a class="site-footer__instagram" href="${instagramHref}" target="_blank" rel="noopener noreferrer" aria-label="Følg Podcastlisten på Instagram (åbner i en ny fane)">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle class="site-footer__instagram-dot" cx="17.5" cy="6.5" r="1"></circle></svg><span>Instagram</span>
        </a>
      </footer>
    </div></main></body></html>`);
    const ranking = await page.locator(".site-footer__instagram").evaluate((link) => {
      const rect = link.getBoundingClientRect();
      return {
        visible: rect.width > 0 && rect.height > 0,
        width: rect.width,
        right: rect.right,
        visitorCounterDisplay: getComputedStyle(document.querySelector(".visitor-counter")).display
      };
    });
    assert.ok(ranking.visible, `${width}px ranking Instagram link is visible`);
    assert.ok(ranking.width >= 44 && ranking.right <= width, `${width}px ranking Instagram link has a tappable target without overflow`);
    assert.equal(ranking.visitorCounterDisplay, width <= 1100 ? "none" : "flex", `${width}px ranking footer preserves compact tablet/mobile layout`);
  }
} finally {
  await browser.close();
}

console.log("Instagram link passed mobile homepage hiding, desktop homepage visibility, ranking footer visibility, exact destination, safe target, accessible label, touch target and overflow checks.");
