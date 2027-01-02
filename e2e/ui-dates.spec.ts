import { expect, test, type Locator, type Page } from "@playwright/test";

test.use({ locale: "zh-TW", timezoneId: "Asia/Taipei" });

const instant = "2026-12-01T00:00:00Z";
const enShort = "Dec 1, 08:00 AM";
const zhShort = "12月1日 08:00";

async function checkSwitch(page: Page, target: Locator, en: string, zh: string) {
  await expect(target).toContainText(en);
  await page.locator(".locale-button").click();
  await expect(target).toContainText(zh);
  await page.locator(".locale-button").click();
  await expect(target).toContainText(en);
}

test("Review uses the selected language for session starts and weakness updates", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.route("**/api/history", route => route.fulfill({ json: {
    sessions: [{
      session: { id: "draft", cardId: "algo.two_sum", mode: "practice", stage: "CODING", startedAt: instant },
      card: { title: "Two Sum", type: "leetcode" }, assessments: [], reviewLog: null,
    }],
    weaknesses: [{
      id: "gap", skillId: "array", title: "List lookup", status: "confirmed",
      lastSeenAt: instant, evidenceCount: 1, distinctAttemptCount: 1,
    }],
    takeaways: [], fsrsLogs: [],
    transferMetric: { assessedCount: 0, passRate: null, checkedCount: 0, confirmedCount: 0, passedCount: 0 },
    cram: { generatedAt: instant, takeaways: [], weakCriteria: [], hardCards: [], syntaxLookups: [] },
  } }));
  await page.goto("/review#sessions");
  await checkSwitch(page, page.locator("#sessions"), enShort, zhShort);
  await checkSwitch(page, page.locator("#weaknesses"), enShort, zhShort);
});

test("Library draft details and discard confirmation show the same local instant", async ({ page }) => {
  await page.route("**/api/cards?type=leetcode", async route => {
    const data = await (await route.fetch()).json();
    await route.fulfill({ json: { ...data, activeDraftsByCardId: {
      "algo.two_sum": { sessionId: "draft", mode: "practice", stage: "CODING", count: 1, updatedAt: instant },
    } } });
  });
  await page.goto("/library?tab=algorithms&card=algo.two_sum");
  const row = page.locator('[id="question-algo.two_sum"]');
  for (const expected of [enShort, zhShort]) {
    await row.locator("summary").click();
    await expect(row.locator(".option-sheet")).toContainText(expected);
    await row.getByRole("button", { name: /Discard draft|丢弃草稿/ }).click();
    await expect(page.getByRole("dialog")).toContainText(expected);
    await page.keyboard.press("Escape");
    await page.locator(".locale-button").click();
  }
  await expect(row.locator(".launch")).toHaveAttribute("href", "/coding/draft");
});

test("a saved draft keeps its original local time when the UI language changes", async ({ page }) => {
  const csrf = await page.request.get("/api/csrf");
  const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
  const created = await page.request.post("/api/sessions", {
    headers, data: { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" },
  });
  expect(created.status()).toBe(201);
  const { session } = await created.json();
  try {
    await page.clock.setFixedTime(new Date(instant));
    await page.goto("/coding/" + session.id);
    const editor = page.locator(".cm-content").first();
    await editor.focus();
    await page.keyboard.insertText("# keep this edit");
    const status = page.locator(".coding-tools");
    await expect(status).toContainText("Saved 8:00:00 AM");
    await page.clock.setFixedTime(new Date("2026-12-01T00:05:00Z"));
    await checkSwitch(page, status, "Saved 8:00:00 AM", "已保存 08:00:00");
    await expect(editor).toContainText("# keep this edit");
  } finally {
    const discarded = await page.request.post("/api/sessions/" + session.id + "/discard", { headers, data: {} });
    expect(discarded.ok()).toBeTruthy();
  }
});

test("a backup preview changes language in place without restoring", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/settings");
  await page.locator('input[type="file"]').setInputFiles({
    name: "preview.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      format: "bagu-workspace", version: 1, checksum: "preview", exportedAt: instant,
      cards: [], sessions: [], messages: [], fsrsReviewLogs: [],
    })),
  });
  const preview = page.locator('section:has(input[type="file"]) p').filter({ hasText: "2026" });
  await checkSwitch(page, preview, "12/1/2026, 8:00:00 AM", "2026/12/1 08:00:00");
});
