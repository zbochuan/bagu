import { expect, test, type Page, type Route } from "@playwright/test";

const originKey = "bagu.origin.v1.reused";
const due = "2026-12-01T12:00:00.000Z";
const session = { status: 201, json: { session: { id: "reused" } } };
const unavailable = { status: 503, json: { error: "Unavailable" } };

async function startReview(page: Page, zh: boolean) {
  if (zh) await page.setViewportSize({ width: 1024, height: 850 });
  const launches: Route[] = [];
  await page.route("**/api/command-center", route => route.fulfill({ json: { dueQueue: [{
    card: { title: "Two Sum", id: "algo.two_sum", type: "leetcode" },
    reviewItem: { id: "due-item", targetType: "skill_task", prompt: "Check for repeated values" },
    fsrsState: { due },
  }] } }));
  await page.route("**/api/history", route => route.fulfill({ json: {
    sessions: [], weaknesses: [], transferMetric: { assessedCount: 0, confirmedCount: 0 },
    cram: { generatedAt: due, takeaways: [], weakCriteria: [], hardCards: [], syntaxLookups: [] },
  } }));
  await page.route("**/api/sessions", route => { launches.push(route); });
  await page.goto("/review");
  await page.evaluate(key => sessionStorage.setItem(key, "/library?tab=algorithms"), originKey);
  if (zh) await page.getByRole("button", { name: "Switch to Chinese" }).click();
  const button = page.locator("#due .plan-row button");
  await expect(button).toHaveAccessibleName(zh ? "复习" : "Review");
  if (zh) await button.press("Enter");
  else await button.click();
  await expect.poll(() => launches.length).toBe(1);
  await expect(button).toBeDisabled();
  expect(launches[0]!.request().postDataJSON()).toEqual({
    cardId: "algo.two_sum", reviewItemId: "due-item", mode: "practice", reuseDraft: true,
  });
  return { launches, button };
}

async function releaseLate(page: Page, route: Route, result: typeof session | typeof unavailable) {
  const finished = page.waitForEvent("requestfinished", request => request === route.request());
  await route.fulfill(result);
  await finished;
  await page.getByRole("navigation").hover();
  expect(await page.evaluate(key => sessionStorage.getItem(key), originKey)).toBe("/library?tab=algorithms");
}

test("a late due review cannot replace Library or overwrite the existing draft origin", async ({ page }) => {
  const { launches } = await startReview(page, false);
  await page.keyboard.press("g");
  await page.keyboard.press("l");
  await expect(page.locator(".question").first()).toBeVisible();
  await releaseLate(page, launches[0]!, session);
  await expect(page).toHaveURL(/\/library$/);
  expect(launches).toHaveLength(1);
});

test("Cram Mode stays open after the previous due review request succeeds", async ({ page }) => {
  const { launches } = await startReview(page, true);
  await page.getByRole("button", { name: "考前冲刺" }).click();
  await expect(page.locator("#due")).toHaveCount(0);
  await releaseLate(page, launches[0]!, session);
  await expect(page.getByRole("button", { name: "考前冲刺" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\/review$/);
  expect(launches).toHaveLength(1);
});

test("a stale failure leaves the new review pending, which can still fail and retry", async ({ page }) => {
  const { launches, button } = await startReview(page, false);
  await page.getByRole("button", { name: "Cram Mode" }).click();
  await page.getByRole("button", { name: "Overview" }).click();
  await button.press("Enter");
  await expect.poll(() => launches.length).toBe(2);
  await releaseLate(page, launches[0]!, unavailable);
  await expect(button).toBeDisabled();
  const alert = page.locator("#due").getByRole("alert");
  await expect(alert).toHaveCount(0);
  await launches[1]!.fulfill(unavailable);
  await expect(alert).toHaveText("Could not start this review. Try again.");
  await button.click();
  await expect.poll(() => launches.length).toBe(3);
  expect(launches[2]!.request().postDataJSON()).toEqual(launches[0]!.request().postDataJSON());
  await launches[2]!.fulfill(session);
  await expect(page).toHaveURL(/\/coding\/reused$/);
  expect(await page.evaluate(key => sessionStorage.getItem(key), originKey)).toBe("/review");
  expect(launches).toHaveLength(3);
});
