import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const mobileStyles = await readFile(new URL("../mobile-home-profile.css", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const finalMobileBlock = mobileStyles.slice(mobileStyles.lastIndexOf("@media (max-width: 768px) {"));
const profileStart = app.indexOf("function renderProfilePage() {");
const profileEnd = app.indexOf("\nfunction ", profileStart + 20);
const profile = app.slice(profileStart, profileEnd);
const mobileStats = profile.match(/<div class="profile-stats profile-stats--overview"[\s\S]*?<\/div>\s*<a class="profile-header__edit"/)?.[0] || "";

test("mobile profile statistics use six matching cards without duplicate labels", () => {
  assert.match(finalMobileBlock, /profile-stats--overview \{\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\) !important;/);
  assert.match(finalMobileBlock, /profile-stats--overview \.profile-stat-card \{[\s\S]*?min-height: 88px !important;\s*height: 88px !important;/);
  assert.match(finalMobileBlock, /profile-stats--overview \.profile-stat-card__label::after \{\s*display: none !important;\s*content: none !important;/);
  assert.equal((mobileStats.match(/class="profile-stat-card(?:\s|")/g) || []).length, 6);
  assert.match(index, /href="mobile-home-profile\.css\?[^"]*profile-stat-layout-20261208=1"/);
});
