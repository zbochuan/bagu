import { expect, test } from "@playwright/test";

for (const zh of [false, true]) {
  test("Theory finds the skill shown in question details " + (zh ? "(Chinese, 1024px)" : "(English, desktop)"), async ({ page }) => {
    if (zh) await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto("/library?tab=theory");
    if (zh) await page.getByRole("button", { name: "Switch to Chinese" }).click();
    const flash = page.locator('[id="question-bagu.flash_attention"]');
    const details = flash.locator("summary");
    await details.hover();
    await details.press("Enter");
    const label = "Memory Bandwidth";
    await expect(flash.getByText(label)).toBeInViewport();
    await details.press("Escape");
    await expect(details).toBeFocused();

    const search = page.getByRole("searchbox");
    const rows = page.locator(".question");
    const ids = () => rows.evaluateAll(elements => elements.map(el => el.id).sort());
    await search.fill("memory_bandwidth");
    await expect(rows).toHaveCount(4);
    const byId = await ids();
    for (const query of [label, " mEmOrY bAnDwIdTh ", "systems.memory_bandwidth"]) {
      await search.fill(query);
      await expect(rows).toHaveCount(4);
      expect(await ids()).toEqual(byId);
      await expect(flash).toBeVisible();
    }
    await search.fill(label);
    await page.getByRole("button", { name: "Filters" }).click();
    await page.getByRole("combobox", { name: "Difficulty" }).selectOption("hard");
    await expect(rows).toHaveCount(2);
    expect(await ids()).toEqual(["question-bagu.distributed_ddp_fsdp", "question-bagu.flash_attention"]);
    await expect(search).toHaveValue(label);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  });
}
