import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const note = "Check the complement before inserting.";
const takeaway = { id: "one", cardId: "algo.two_sum", cardType: "leetcode", cardTitle: "Two Sum", note };
const hard = {
  cardId: "algo.merge_intervals", cardTitle: "Merge Intervals", cardType: "leetcode",
  skillIds: [], againCount: 1, hardCount: 0, takeaways: [],
};

async function openCram(page: Page, zh: boolean, empty = false) {
  await page.route("**/api/history", route => route.fulfill({ json: {
    sessions: [], weaknesses: [], transferMetric: { assessedCount: 0, confirmedCount: 0 },
    cram: {
      generatedAt: "2026-12-31", weakCriteria: [], syntaxLookups: [],
      takeaways: empty ? [] : [takeaway], hardCards: empty ? [] : [hard],
    },
  } }));
  await page.goto("/review");
  if (zh) await page.locator(".locale-button").click();
  await page.getByRole("button", { name: zh ? "考前冲刺" : "Cram Mode" }).click();
  return page.getByRole("textbox");
}

for (const { width, zh } of [{ width: 1440, zh: false }, { width: 1024, zh: true }]) {
  test(`Cram search distinguishes no matches from empty history and restores focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    const search = await openCram(page, zh);
    const hardSection = page.getByRole("button", { name: /Cards Rated Again/ });
    const masked = page.getByRole("button", { name: "Click to reveal pitfall note" });
    const clearLabel = zh ? "清空搜索" : "Clear search";
    const clear = page.getByRole("button", { name: clearLabel });
    await hardSection.click();
    await page.getByRole("button", { name: "Quick-Flip" }).click();
    await expect(masked).toBeVisible();
    await search.fill("softmax");
    await expect(page.getByRole("status")).toHaveText(zh ? "没有匹配结果" : "No matches");
    await expect(page.getByText(/No personal takeaways|No partial or failed|No cards have|No syntax cheatsheet/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Personal Takeaways|Weak Criteria|Cards Rated|Frequently Looked/ })).toHaveCount(0);
    await expect(search).toHaveAccessibleName(zh ? "筛选题目、技能和笔记" : "Filter cards, skills, notes");
    await expect(clear).toHaveAttribute("title", clearLabel);
    await search.press("Tab");
    await expect(clear).toBeFocused();
    if (zh) await clear.press("Enter");
    else await clear.click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await expect(clear).toHaveCount(0);
    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(masked).toBeVisible();
    await expect(page.getByText(note)).toHaveCount(0);
    await expect(hardSection).toBeVisible();
    await expect(page.getByText(hard.cardTitle)).toBeHidden();
    await hardSection.click();
    await expect(page.getByText(hard.cardTitle)).toBeVisible();
    await search.fill("  MERGE ");
    await expect(page.getByText(hard.cardTitle)).toBeVisible();
    await expect(page.getByText(/No personal takeaways/)).toHaveCount(0);
    await expect(page.getByRole("status")).toHaveCount(0);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Markdown" }).click();
    const markdown = await readFile(await (await download).path(), "utf8");
    expect(markdown).toContain(hard.cardTitle);
    expect(markdown).not.toContain(note);
  });
}

test("Cram keeps first-use guidance when there are no records to search", async ({ page }) => {
  const search = await openCram(page, false, true);
  await search.fill("softmax");
  await expect(page.getByText(/No personal takeaways saved yet/)).toBeVisible();
  await expect(page.getByText(/No syntax cheatsheet lookups/)).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("Cram bulk controls and shortcuts only affect visible search sections", async ({ page }) => {
  const search = await openCram(page, false);
  const bulk = page.getByRole("button", { name: /Collapse All|Expand All/ });
  const hardSection = page.getByRole("button", { name: /Cards Rated Again/ });
  const hardCard = page.getByText(hard.cardTitle);
  const takeawayNote = page.getByText(note);
  const emptyCriteria = page.getByText(/No partial or failed criteria/);
  await hardSection.click();
  await search.fill("Two Sum");
  await expect(takeawayNote).toBeVisible();
  await expect(bulk).toHaveAccessibleName("Collapse All");
  await bulk.click();
  await expect(takeawayNote).toBeHidden();
  await expect(bulk).toHaveAccessibleName("Expand All");
  await bulk.click();
  await expect(takeawayNote).toBeVisible();
  await search.clear();
  await expect(hardCard).toBeHidden();

  await search.fill("Two Sum");
  await bulk.press("c");
  await expect(takeawayNote).toBeHidden();
  await search.clear();
  await expect(emptyCriteria).toBeVisible();
  await search.fill("Two Sum");
  await bulk.press("e");
  await expect(takeawayNote).toBeVisible();
  await search.clear();
  await expect(hardCard).toBeHidden();

  await search.fill("softmax");
  await expect(bulk).toBeDisabled();
  await expect(bulk).not.toHaveAttribute("aria-keyshortcuts");
  await bulk.hover();
  await expect(bulk.locator("kbd")).toBeHidden();
  await page.getByRole("button", { name: "Quick-Flip" }).press("e");
  await search.clear();
  await expect(hardSection).toBeVisible();
  await expect(hardCard).toBeHidden();
  await expect(takeawayNote).toBeVisible();
});
