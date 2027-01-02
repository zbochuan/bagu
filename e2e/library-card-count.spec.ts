import { expect, test } from "@playwright/test";

for (const width of [1024, 1440]) {
  test(`Library counts matching cards across language changes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto("/library?tab=python-course");
    const search = page.getByRole("searchbox");
    const lesson = "pycourse.04_dicts_lookup";
    const locale = page.locator(".locale-button");
    const check = async (text: string, count: number) => {
      await expect(page.getByText(text, { exact: true })).toBeInViewport();
      await expect(page.locator(".question")).toHaveCount(count);
    };

    await check("12 cards", 12);
    await search.fill("no-such-lesson");
    await check("0 cards", 0);
    await search.fill(lesson);
    await check("1 card", 1);
    await locale.click();
    await expect(search).toHaveValue(lesson);
    await check("1 题", 1);
    await search.fill("no-such-lesson");
    await check("0 题", 0);
    await page.getByRole("button", { name: "Clear", exact: true }).press("Enter");
    await expect(search).toHaveValue("");
    await check("12 题", 12);
    await locale.click();
    await check("12 cards", 12);
  });
}
