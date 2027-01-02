import { expect, test } from "@playwright/test";

for (const { width, zh } of [{ width: 1440, zh: false }, { width: 1024, zh: true }]) {
  test(`Library resumes a lesson with an active weakness through the draft filter at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    const csrf = await page.request.get("/api/csrf");
    const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
    const cardId = "pycourse.04_dicts_lookup";
    const created = await page.request.post("/api/sessions", {
      headers, data: { cardId, mode: "learning", assistLevel: "L1" },
    });
    expect(created.status()).toBe(201);
    const { session } = await created.json();
    const path = "/api/sessions/" + session.id;
    const draftCode = "# Resume this dictionary lookup";
    try {
      const saved = await page.request.post(path + "/checkpoint", { headers, data: { draftCode } });
      expect(saved.ok()).toBeTruthy();
      await page.route("**/api/cards?type=syntax_drill", async route => {
        const response = await route.fetch();
        const data = await response.json();
        const mastery = data.masteryByCardId[cardId];
        mastery.status = "weakness";
        mastery.weaknessTitle = "Dictionary lookups";
        await route.fulfill({ response, json: data });
      });
      await page.goto("/library?tab=python-course");
      const row = page.locator(`[id="question-${cardId}"]`);
      const resume = row.getByRole("link", { name: /^(Continue Learning draft|继续学习) · 04/ });
      await expect(resume).toHaveAttribute("href", "/drills/" + session.id);
      if (zh) await page.locator(".locale-button").click();
      await page.getByRole("button", { name: "Filters", exact: true }).press("Enter");
      const status = page.getByLabel("Mastery status");
      await status.selectOption("weakness");
      await expect(row.getByTitle("Dictionary lookups")).toBeVisible();
      await status.selectOption("draft");
      await expect(resume).toHaveText(zh ? "继续" : "Continue");
      await resume.press("Enter");
      await expect(page).toHaveURL("/drills/" + session.id);
      await expect(page.locator(".cm-content")).toContainText(draftCode);
    } finally {
      const discarded = await page.request.post(path + "/discard", { headers, data: {} });
      expect(discarded.ok()).toBeTruthy();
    }
  });
}
