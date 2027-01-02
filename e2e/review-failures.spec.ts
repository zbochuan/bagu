import { expect, test, type Page } from "@playwright/test";

const unavailable = { status: 503, json: { error: "Storage unavailable" } };
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const alert = (page: Page) => page.getByRole("alert").filter({ hasText: "Storage unavailable" });

async function history(page: Page) {
  const state = { reads: 0, discarded: false, version: 5, deleted: false };
  await page.route("**/api/command-center", route => route.fulfill({ json: { dueQueue: [] } }));
  await page.route("**/api/history", route => {
    state.reads++;
    return route.fulfill({ json: {
      sessions: state.discarded ? [] : [{
        session: { id: "draft", stage: "CODING", mode: "practice", startedAt: "2026-12-28", version: state.version },
        card: { type: "leetcode", title: "Two Sum" }, assessments: [], reviewLog: null,
      }],
      weaknesses: [{
        id: "gap", title: "Check edge cases", status: "proposed", skillId: "arrays",
        lastSeenAt: "2026-12-28", evidenceCount: 1, distinctAttemptCount: 1,
      }],
      transferMetric: { assessedCount: 0, confirmedCount: 0 },
      cram: {
        generatedAt: "2026-12-28", weakCriteria: [], hardCards: [], syntaxLookups: [],
        takeaways: state.deleted ? [] : [{
          id: "note", cardType: "leetcode", cardTitle: "Two Sum", note: "Check repeated keys.",
        }],
      },
    } });
  });
  return state;
}

test("refresh after a failed discard is read-only and another confirmation uses the latest version", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  const state = await history(page);
  const versions: number[] = [];
  await page.route("**/api/sessions/draft/discard", route => {
    versions.push(route.request().postDataJSON().expectedVersion);
    if (versions.length === 1) return route.fulfill(unavailable);
    state.discarded = true;
    return route.fulfill({ json: {} });
  });
  await page.goto("/review");
  const discard = page.locator("#sessions").getByRole("button", { name: "Discard Draft" });
  const confirm = button(page, "Discard Draft").last();
  await discard.click();
  await confirm.click();
  await expect(alert(page)).toContainText(/Discard Draft.*confirm again/);
  await expect(alert(page)).toBeInViewport();
  await expect(button(page, "Retry")).toHaveCount(0);
  state.version = 6;
  await button(page, "Refresh history").press("Enter");
  await expect.poll(() => state.reads).toBe(2);
  await expect(discard).toBeEnabled();
  await discard.click();
  await button(page, "Cancel").click();
  expect(versions).toEqual([5]);
  await discard.click();
  await confirm.click();
  await expect(discard).toHaveCount(0);
  expect(versions).toEqual([5, 6]);
});

test("failed evidence deletion needs a new confirmation and failed history reload retries only the read", async ({ page }) => {
  const state = await history(page);
  let writes = 0;
  await page.route("**/api/evidence/delete", route => {
    expect(route.request().postDataJSON()).toEqual({ sessionId: "draft", deleteFsrsHistory: false });
    return ++writes === 1 ? route.fulfill(unavailable) : route.fulfill({ json: {} });
  });
  await page.goto("/review");
  const evidence = button(page, "Evidence");
  const confirm = button(page, "Delete Evidence (Keep FSRS)");
  await evidence.click();
  await confirm.click();
  await expect(alert(page)).toContainText(/Evidence.*confirm again/);
  await page.reload();
  await evidence.click();
  await button(page, "Cancel").click();
  expect(writes).toBe(1);
  await page.route("**/api/history", route => route.fulfill(unavailable), { times: 1 });
  await evidence.click();
  await confirm.click();
  await expect(page.getByText(/Raw evidence deleted for session/)).toBeVisible();
  await button(page, "Retry").click();
  await expect.poll(() => state.reads).toBe(3);
  expect(writes).toBe(2);
});

test("weakness errors identify the action and refreshing never repeats it", async ({ page }) => {
  const state = await history(page);
  const actions: string[] = [];
  await page.route("**/api/weaknesses/gap", route => {
    actions.push(route.request().postDataJSON().action);
    return route.fulfill(unavailable);
  });
  await page.goto("/review");
  await button(page, "Confirm").click();
  await expect(alert(page)).toContainText(/weakness/i);
  await button(page, "Refresh history").click();
  await expect.poll(() => state.reads).toBe(2);
  await page.getByRole("button", { name: /Confirm & practice/ }).click();
  await expect(alert(page)).toContainText(/targeted check/i);
  await page.locator(".locale-button").click();
  await button(page, "刷新历史记录").click();
  await expect.poll(() => state.reads).toBe(3);
  expect(actions).toEqual(["confirm", "create_review_item"]);
});

test("refreshing a failed takeaway removal leaves the note intact", async ({ page }) => {
  const state = await history(page);
  let writes = 0;
  await page.route("**/api/takeaways?id=note", route => {
    if (++writes === 1) return route.fulfill(unavailable);
    state.deleted = true;
    return route.fulfill({ json: {} });
  });
  await page.goto("/review");
  await button(page, "Cram Mode").click();
  const remove = button(page, "Delete takeaway");
  const confirm = page.getByRole("dialog", { name: "Delete this takeaway?" })
    .getByRole("button", { name: "Delete takeaway" });
  await remove.click();
  await confirm.click();
  await expect(alert(page)).toContainText(/takeaway/i);
  await button(page, "Refresh history").click();
  await expect(alert(page)).toHaveCount(0);
  await expect(page.getByText("Check repeated keys.")).toBeVisible();
  expect(writes).toBe(1);
  await remove.click();
  await confirm.click();
  await expect(remove).toHaveCount(0);
  expect(writes).toBe(2);
});
