import { expect, test, type Locator } from "@playwright/test";

async function checkSource(link: Locator, zh = false) {
  const label = zh ? "LeetCode #1 · 两数之和 ↗" : "LeetCode #1 ↗";
  await expect(link).toBeVisible();
  await link.hover();
  await link.focus();
  await expect(link).toBeFocused();
  await expect(link).toHaveText(label);
  await expect(link).toHaveAccessibleName(label);
  await expect(link).toHaveAttribute("href", "https://leetcode.cn/problems/two-sum/");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noreferrer");
}

for (const completed of [false, true]) {
  test(`Hot 100 source link follows the language of a ${completed ? "completed" : "resumed"} exercise`, async ({ page }) => {
    if (completed) await page.setViewportSize({ width: 1024, height: 768 });
    await page.route("https://leetcode.cn/**", route => route.abort());
    const csrf = await page.request.get("/api/csrf");
    const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
    async function post(path: string, data: object) {
      const response = await page.request.post("/api/sessions" + path, { headers, data });
      expect(response.ok(), path).toBeTruthy();
      return (await response.json()).session;
    }
    const { id } = await post("", { cardId: "algo.two_sum", mode: completed ? "learning" : "practice" });
    const draftCode = "# preserve my Two Sum draft";
    const saved = await post("/" + id + "/checkpoint", { draftCode });
    try {
      if (completed) {
        const done = await post("/" + id + "/complete", { expectedSessionVersion: saved.version, rating: null });
        expect(done.stage).toBe("COMPLETED");
        await page.goto("/");
        await page.getByRole("link", { name: /Last session/ }).press("Enter");
      } else {
        await page.goto("/library?tab=algorithms");
        await page.getByRole("searchbox").fill("两数之和");
        const row = page.locator('[id="question-algo.two_sum"]');
        await row.locator("summary").click();
        await checkSource(row.getByRole("link", { name: /LeetCode/ }));
        await page.keyboard.press("Escape");
        await row.getByRole("link", { name: "Continue Practice draft · Two Sum" }).click();
      }
      const pane = page.locator(".problem-pane");
      const source = pane.getByRole("link", { name: /LeetCode/ });
      for (const [index, language] of ["en", "zh", "en"].entries()) {
        if (index > 0) await page.locator(".locale-button").click();
        await expect(page.locator("html")).toHaveAttribute("lang", language);
        await checkSource(source, language === "zh");
        await expect(page).toHaveURL("/coding/" + id);
        await expect(pane).toContainText("Find two different indices");
        await expect(page.locator(".cm-content").first()).toContainText(draftCode);
      }
    } finally {
      if (!completed) await post("/" + id + "/discard", {});
    }
  });
}
