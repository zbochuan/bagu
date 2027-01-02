import { expect, test } from "@playwright/test";

const startedAt = "2026-12-01T12:00:00.000Z";
const emptyHistory = {
  sessions: [], weaknesses: [], takeaways: [], fsrsLogs: [],
  transferMetric: { assessedCount: 0, passRate: null, checkedCount: 0, confirmedCount: 0, passedCount: 0 },
  cram: { generatedAt: startedAt, takeaways: [], weakCriteria: [], hardCards: [], syntaxLookups: [] },
};
const withDraft = {
  ...emptyHistory,
  sessions: [{
    session: { id: "draft-id", cardId: "attention.self", mode: "practice", stage: "CODING", version: 1, startedAt },
    card: { title: "Recovered draft", type: "ai_coding" },
    assessments: [], reviewLog: null,
  }],
};

test("failed history keeps due reviews available and retries without showing empty history", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await page.route("**/api/command-center", route => route.fulfill({ json: { dueQueue: [{
    card: { title: "Due question", id: "algo.two_sum", type: "leetcode" },
    reviewItem: { id: "due-id", targetType: "card" },
    fsrsState: { due: startedAt },
  }] } }));
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let requests = 0;
  await page.route("**/api/history", async route => {
    if (++requests === 1) return route.fulfill({ status: 503, json: { error: "History unavailable" } });
    await gate;
    return route.fulfill({ json: {
      ...withDraft,
      weaknesses: [{
        id: "gap", proposedReviewItemId: "due-id", skillId: "array", status: "confirmed",
        title: "List lookup", lastSeenAt: startedAt, evidenceCount: 1, distinctAttemptCount: 1,
      }],
    } });
  });
  await page.goto("/review#sessions");
  await expect(page.getByText(/History unavailable/)).toBeVisible();
  const due = page.locator("#due button");
  await expect(due).toBeEnabled();
  await expect(page.locator("#sessions, #weaknesses")).toHaveCount(0);
  await expect(page.getByText(/No sessions yet|No weakness items|Jump to history/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cram Mode" })).toBeHidden();
  await page.getByRole("button", { name: /Retry/ }).press("Enter");
  await expect(page.getByText("Loading history...")).toBeVisible();
  await expect(due).toBeEnabled();
  const originalDue = await due.elementHandle();
  release();
  await expect(page.getByRole("link", { name: "Recovered draft" })).toHaveAttribute("href", "/coding/draft-id");
  await expect(page.locator("#sessions h2")).toHaveText("Past Sessions (1)");
  await expect(page.locator("#weaknesses h2")).toHaveText("Weakness Profile (1)");
  expect(await originalDue!.evaluate(element => element.isConnected)).toBe(true);
  await expect(page.getByText(/History unavailable/)).toBeHidden();
  await expect(page.getByRole("button", { name: "Cram Mode" })).toBeEnabled();
});

test("successful empty history still shows counts, guidance and Cram Mode", async ({ page }) => {
  await page.route("**/api/history", route => route.fulfill({ json: emptyHistory }));
  await page.goto("/review");
  await expect(page.locator("#sessions h2")).toHaveText("Past Sessions (0)");
  await expect(page.locator("#weaknesses h2")).toHaveText("Weakness Profile (0)");
  await expect(page.getByText(/No sessions yet/)).toBeVisible();
  await page.locator(".locale-button").click();
  await expect(page.getByText(/暂无练习记录/)).toBeVisible();
  await page.getByRole("button", { name: "考前冲刺" }).click();
  await expect(page.getByText(/No personal takeaways/)).toBeVisible();
});

test("a failed refresh preserves the last successful history", async ({ page }) => {
  await page.route("**/api/history", route => route.fulfill({ json: withDraft }));
  await page.goto("/review");
  const draft = page.getByRole("link", { name: "Recovered draft" });
  await expect(draft).toBeVisible();
  await page.route("**/api/evidence/delete", route => route.fulfill({ json: {} }));
  await page.route("**/api/history", route => route.fulfill({ status: 503, json: { error: "Refresh failed" } }));
  await page.getByRole("button", { name: "Evidence", exact: true }).click();
  await page.getByRole("button", { name: "Delete Evidence (Keep FSRS)" }).click();
  await expect(page.getByText(/Refresh failed/)).toBeVisible();
  await expect(draft).toBeVisible();
  await expect(page.locator("#sessions h2")).toHaveText("Past Sessions (1)");
});
