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

for (const width of [1024, 1536]) for (const zh of [false, true]) {
  test(`Cram action hints follow hover and keyboard focus without shifting at ${width}px (${zh ? "zh" : "en"})`, async ({ page }) => {
    await openCram(page, width, zh);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const keys = page.locator(".review-desk .kbd:visible");
    await expect(page.getByText(/Shortcuts:|quick-flip recall/)).toHaveCount(0);
    await expect(keys).toHaveCount(0);
    const actions = page.locator(".review-desk button[aria-keyshortcuts]");
    await expect(actions).toHaveCount(3);
    const bounds = () => actions.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
    const original = await bounds();
    expect(original[0].right).toBeLessThan(original[1].left);
    expect(original[1].right).toBeLessThan(original[2].left);
    expect(original[2].right).toBeLessThanOrEqual(width);

    async function expectHint(label: string, key: string) {
      const action = button(label);
      await expect(action).toHaveAttribute("aria-keyshortcuts", key);
      await expect(action).not.toHaveAttribute("title");
      await expect(keys).toHaveCount(1);
      await expect(action.locator("kbd")).toBeInViewport({ ratio: 1 });
      await expect(action.locator("kbd")).toHaveText(key.toUpperCase());
      await expect(action).toHaveAccessibleName(label);
      expect(await bounds()).toEqual(original);
    }
    for (const [label, key] of [["Quick-Flip", "h"], ["Collapse All", "c"], ["Export Markdown", "m"]] as const) {
      await button(label).hover();
      await expectHint(label, key);
    }
    const filter = page.getByRole("textbox");
    await filter.click();
    await expect(keys).toHaveCount(0);
    await filter.press("Tab");
    await expectHint("Quick-Flip", "h");
    await page.keyboard.press("h");
    await expectHint("Reveal All", "h");
    await page.keyboard.press("Tab");
    await expectHint("Collapse All", "c");
    await page.keyboard.press("c");
    await expectHint("Expand All", "e");
    await page.keyboard.press("e");
    await expectHint("Collapse All", "c");
    await page.keyboard.press("Tab");
    await expectHint("Export Markdown", "m");
    await page.keyboard.press("Tab");
    await expect(keys).toHaveCount(0);
  });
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
