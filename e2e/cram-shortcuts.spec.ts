import { expect, test, type Page } from "@playwright/test";

const note = "Check the complement before inserting the number.";

async function openCram(page: Page, width: number, zh: boolean) {
  await page.setViewportSize({ width, height: 850 });
  await page.route("**/api/history", route => route.fulfill({ json: {
    sessions: [], weaknesses: [], transferMetric: { assessedCount: 0, confirmedCount: 0 },
    cram: {
      generatedAt: "2026-12-31", weakCriteria: [], hardCards: [], syntaxLookups: [],
      takeaways: [{ id: "one", note, cardId: "algo.two_sum", cardTitle: "Two Sum", cardType: "leetcode" }],
    },
  } }));
  await page.goto("/review");
  if (zh) await page.getByRole("button", { name: "Switch to Chinese" }).click();
  await page.getByRole("button", { name: zh ? "考前冲刺" : "Cram Mode" }).click();
  await expect(page.getByText(note)).toBeVisible();
}

for (const { width, zh } of [{ width: 1536, zh: false }, { width: 1024, zh: true }]) {
  test(`holding H keeps the note masked until a fresh press at ${width}px`, async ({ page }) => {
    await openCram(page, width, zh);
    const hidden = page.getByRole("button", { name: "Click to reveal pitfall note" });
    await page.keyboard.down("h");
    await expect(hidden).toBeVisible();
    await page.keyboard.down("h");
    await page.keyboard.up("h");
    await expect(hidden).toBeVisible();
    await expect(page.getByText(note)).toBeHidden();
    await page.keyboard.press("h");
    await expect(page.getByText(note)).toBeVisible();
    await page.getByRole("button", { name: "Quick-Flip" }).click();
    await expect(hidden).toBeVisible();
    await page.getByRole("button", { name: "Reveal All" }).click();
    await expect(page.getByText(note)).toBeVisible();
  });

  test(`holding M downloads once and Cram shortcuts pause while typing or confirming at ${width}px`, async ({ page }) => {
    await openCram(page, width, zh);
    const downloads: string[] = [];
    page.on("download", file => downloads.push(file.suggestedFilename()));
    const filter = page.getByPlaceholder(zh ? "筛选题目、技能和笔记…" : "Filter cards, skills, notes...");
    await filter.pressSequentially("hm");
    await expect(filter).toHaveValue("hm");
    await filter.clear();
    await page.getByRole("button", { name: zh ? "删除笔记" : "Delete takeaway" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("h");
    await page.keyboard.press("m");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByText(note)).toBeVisible();
    expect(downloads).toHaveLength(0);

    async function expectOneExport(action: () => Promise<void>) {
      const count = downloads.length;
      const [file] = await Promise.all([page.waitForEvent("download"), action()]);
      expect(await file.failure()).toBeNull();
      expect(file.suggestedFilename()).toBe("bagu-cram-sheet-2026-12-31.md");
      expect(downloads).toHaveLength(count + 1);
    }

    await expectOneExport(async () => {
      await page.keyboard.down("m");
      await page.keyboard.down("m");
      await page.keyboard.up("m");
    });
    await expectOneExport(() => page.keyboard.press("m"));
    const button = page.getByRole("button", { name: "Export Markdown" });
    await button.hover();
    await expectOneExport(() => button.click());
    expect(downloads).toHaveLength(3);
  });
}
