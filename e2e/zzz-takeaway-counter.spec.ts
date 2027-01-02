import { expect, test, type Page } from "@playwright/test";

async function checkCounter(page: Page, length: number) {
  const count = page.getByText(length + "/280", { exact: true });
  await expect(count).toBeVisible();
  const layout = await count.evaluate(el => {
    // React renders the number and the limit as separate text nodes.
    const range = document.createRange();
    range.selectNodeContents(el);
    const tops = Array.from(range.getClientRects(), rect => Math.round(rect.top));
    const header = el.parentElement!;
    return {
      lines: new Set(tops).size,
      fits: header.scrollWidth <= header.clientWidth && el.scrollWidth <= el.clientWidth,
      singleRow: header.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)),
    };
  });
  expect(layout).toEqual({ lines: 1, fits: true, singleRow: true });
}

for (const width of [1024, 1440]) {
  test(`takeaway label and count fit the debrief at ${width}px and its minimum pane width`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1024 ? 768 : 900 });
    const csrf = await page.request.get("/api/csrf");
    const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
    const created = await page.request.post("/api/sessions", { headers, data: { cardId: "algo.two_sum", mode: "practice" } });
    expect(created.status()).toBe(201);
    const { session } = await created.json();
    try {
      await page.goto("/coding/" + session.id);
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      await button("Give Up / Reveal Solution").click();
      await button("Give Up & Reveal").click();
      const field = page.getByRole("textbox", { name: "Personal takeaway", exact: true });
      await expect(field).toBeVisible();
      await checkCounter(page, 0);
      const label = page.locator("label").filter({ hasText: /takeaway.*optional/i });
      await expect(label).toBeVisible();
      await label.click();
      await expect(field).toBeFocused();
      await expect(page.getByText("What would you remind yourself next time?")).toHaveCount(0);
      await field.fill("x".repeat(54));
      await checkCounter(page, 54);
      const note = "x".repeat(280);
      await field.fill(note + "y");
      await expect(field).toHaveValue(note);
      await checkCounter(page, 280);
      await expect(field).toHaveAccessibleDescription("280/280");
      const divider = page.getByRole("separator", { name: "Resize right panel" });
      for (let i = 0; i < 5; i++) await divider.press("ArrowRight");
      await expect(divider).toHaveAttribute("aria-valuenow", "280");
      await checkCounter(page, 280);

      await page.getByRole("combobox", { name: "Associate takeaway with skill" }).selectOption("");
      await page.locator(".locale-button").click();
      const localized = page.getByRole("textbox", { name: "个人笔记", exact: true });
      await expect(localized).toHaveValue(note);
      await expect(localized).toHaveAccessibleDescription("280/280");
      const localizedLabel = page.locator("label").filter({ hasText: /个人笔记.*可选/ });
      await expect(localizedLabel).toBeVisible();
      await localizedLabel.click();
      await expect(localized).toBeFocused();
      await expect(page.getByText("写下下次要提醒自己的一件事。")).toHaveCount(0);
      await checkCounter(page, 280);
      const writes: unknown[] = [];
      await page.route("**/api/takeaways", route => {
        if (route.request().method() !== "POST") return route.continue();
        writes.push(route.request().postDataJSON());
        return writes.length === 1
          ? route.fulfill({ status: 503, json: { error: "Retry saving" } })
          : route.fulfill({ status: 201, json: {} });
      });
      await localized.press("Enter");
      await expect(page.getByText("Retry saving")).toBeVisible();
      await expect(localized).toHaveValue(note);
      await checkCounter(page, 280);
      await button("保存").click();
      await expect(localized).toHaveValue("");
      await checkCounter(page, 0);
      await expect(localized).toHaveAccessibleDescription("0/280");
      const body = { cardId: "algo.two_sum", sessionId: session.id, skillId: null, note };
      expect(writes).toEqual([body, body]);
    } finally {
      const discarded = await page.request.post("/api/sessions/" + session.id + "/discard", { headers, data: {} });
      expect(discarded.ok()).toBeTruthy();
    }
  });
}
