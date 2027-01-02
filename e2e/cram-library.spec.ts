import { expect, test } from "@playwright/test";

const cards = [
  { cardId: "algo.two_sum", cardType: "leetcode", cardDomain: "algorithms", cardTitle: "Two Sum", tab: "algorithms" },
  { cardId: "pycourse.04_dicts_lookup", cardType: "syntax_drill", cardDomain: "python_basics",
    cardTitle: "04 · Dictionaries & Fast Lookup (Two Sum)", tab: "python-course" },
  { cardId: "drill.python_count_pairs", cardType: "syntax_drill", cardDomain: "algorithms",
    cardTitle: "Count Pairs With a Target Sum", tab: "drills" },
  { cardId: "softmax.stable", cardType: "ai_coding", cardDomain: "transformers",
    cardTitle: "Numerically Stable Softmax", tab: "ai-coding" },
  { cardId: "bagu.transformer_kv_cache", cardType: "bagu", cardDomain: "inference",
    cardTitle: "Transformer KV Cache, GQA & PagedAttention", tab: "theory" },
];

const cram = {
  generatedAt: "2026-12-31", weakCriteria: [], syntaxLookups: [],
  takeaways: cards.map(card => ({ ...card, id: card.cardId, note: "A reminder", sessionId: "past-session" })),
  hardCards: cards.map(card => ({ ...card, skillIds: [], takeaways: [], againCount: 1, hardCount: 0 })),
};

for (const section of ["Personal Takeaways", "Cards Rated Again / Hard"]) {
  const keyboard = section === "Personal Takeaways";
  test(`${section} locates the card in its Library tab without starting practice`, async ({ page }) => {
    const mutations: string[] = [];
    await page.route("**/api/sessions**", route => {
      mutations.push(route.request().method());
      return route.fulfill({ status: 409, json: {} });
    });
    await page.route("**/api/history", route => route.fulfill({ json: {
      sessions: [], weaknesses: [], transferMetric: { assessedCount: 0, confirmedCount: 0 }, cram,
    } }));
    await page.route("**/api/cards?type=leetcode", async route => {
      const data = await (await route.fetch()).json();
      data.activeDraftsByCardId = keyboard ? {} : {
        "algo.two_sum": { sessionId: "existing-draft", mode: "practice", stage: "CODING",
          count: 1, version: 3, elapsedSeconds: 18, updatedAt: "2026-12-28T14:23:30Z" },
      };
      await route.fulfill({ json: data });
    });
    if (!keyboard) await page.setViewportSize({ width: 1024, height: 768 });
    for (const card of cards) {
      const tabUrl = "/library?tab=" + card.tab;
      const row = page.locator(`[id="question-${card.cardId}"]`);
      const search = page.getByRole("searchbox");
      await page.goto(tabUrl);
      await row.locator("..").locator(".topic").click();
      await expect(row).toBeHidden();
      await search.fill("unmatched saved filter");
      await expect(page.getByText("No cards match these filters.")).toBeVisible();

      await page.goto("/review");
      if (!keyboard && card === cards[0]) await page.locator(".locale-button").click();
      await page.getByRole("button", { name: keyboard ? "Cram Mode" : "考前冲刺" }).click();
      const link = page.locator("section").filter({ hasText: section })
        .getByRole("link", { name: card.cardTitle, exact: true });
      if (keyboard) await link.press("Enter");
      else await link.click();
      await expect(page).toHaveURL(tabUrl + "&card=" + encodeURIComponent(card.cardId));
      await expect(row).toBeInViewport();
      await expect(row.locator(".launch")).toBeFocused();
      await expect(row).toContainText(card.cardTitle);
      if (card.cardId === "algo.two_sum") {
        if (keyboard) await expect(row.getByRole("button", { name: "Start" })).toBeFocused();
        else await expect(row.getByRole("link", { name: "继续练习 · Two Sum" })).toHaveAttribute("href", "/coding/existing-draft");
      }
      expect(mutations).toEqual([]);

      // Leaving the card link restores the tab's prior filters and collapsed topics.
      const tabs = page.locator(".library-tabs");
      const title = await tabs.locator('button[aria-pressed="true"]').innerText();
      if (card.tab === "algorithms") {
        await tabs.getByRole("button", { name: "Theory" }).click();
        await expect(page).toHaveURL("/library?tab=theory");
      }
      await tabs.getByRole("button", { name: title, exact: true }).click();
      await expect(page).toHaveURL(tabUrl);
      await expect(search).toHaveValue("unmatched saved filter");
      await search.clear();
      await expect(page.locator('.topic[aria-expanded="false"]')).toHaveCount(1);
      await expect(row).toBeHidden();
    }
  });
}
