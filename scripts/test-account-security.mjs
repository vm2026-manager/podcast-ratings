import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

// This test never contacts Supabase or sends mail.
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [320, 390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== "https://local.test") return route.abort();
      const file = url.pathname.slice(1) || "index.html";
      if (!/^[\w-]+\.(?:js|css|html)$/.test(file)) return route.abort();
      await route.fulfill({ path: file });
    });
    await page.goto("https://local.test/");
    const calls = await page.evaluate(async () => {
      const events = [];
      const record = name => async () => {
        events.push(name);
        return { error: { message: "Synthetic response" } };
      };
      state.supabase = { auth: {
        signInWithPassword: record("login"), signUp: record("signup"),
        updateUser: record("update"), getUser: async () => ({ data: { user: state.authUser } })
      } };
      for (const [mode, length] of [["login", 6], ["signup", 0], ["signup", 1], ["signup", 15]]) {
        elements.authEmail.value = "test@example.invalid";
        elements.authPassword.value = "x".repeat(length);
        await handleAuthAction(mode);
      }
      state.authUser = { id: "test", email: "test@example.invalid" };
      state.passwordRecovery = { status: "valid", userId: "test" };
      for (const length of [0, 1, 15]) {
        elements.passwordRecoveryPassword.value = elements.passwordRecoveryPasswordRepeat.value = "x".repeat(length);
        await submitPasswordRecovery();
      }
      elements.passwordRecoveryPasswordRepeat.value = "different";
      await submitPasswordRecovery();
      events.push("profile");
      document.body.className = "page-profil";
      const container = elements.pageIntroPanel;
      container.hidden = false;
      container.classList.remove("is-hidden");
      renderProfileSettingsPage(container);
      const form = container.querySelector("[name=password]").form;
      for (const length of [0, 1, 15]) {
        form.elements.password.value = form.elements.password_repeat.value = "x".repeat(length);
        await updateProfilePassword(form);
      }
      form.elements.password_repeat.value = "different";
      await updateProfilePassword(form);
      return events;
    });
    assert.deepEqual(calls, ["login", "signup", "signup", "update", "update", "profile", "update", "update"]);
    assert.equal(await page.locator('input[type="password"]:is([minlength], [maxlength])').count(), 0);
    const link = page.locator("[data-profile-delete-account]");
    assert.equal(await link.getAttribute("href"), "mailto:podcastlisten.dk@gmail.com?subject=Anmodning%20om%20kontosletning");
    assert.ok(await link.isVisible());
    const box = await link.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width, JSON.stringify(box));
    assert.match(await page.locator('[data-settings-card="danger"]').innerText(), /selv sende mailen/);
    await page.close();
    console.log("Account controls passed at", width);
  }
  assert.doesNotMatch(await readFile("app.js", "utf8"), /delete_current_user|Intern note|mindst 15 tegn/);
} finally {
  await browser.close();
}
