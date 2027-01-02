import { expect, test } from "@playwright/test";

const unavailable = { status: 503, json: { error: "Request interrupted" } };
const date = "2026-12-01T12:00:00.000Z";

function dueItem(id: string) {
  return {
    card: { id, title: "Review " + id, type: "leetcode" },
    reviewItem: { id: "due-" + id, targetType: "skill_task", cardId: id, prompt: "Check edge cases" },
    fsrsState: { due: date },
  };
}

for (const action of ["Confirm & practice", "Confirm & queue"]) {
  test(action + " refreshes both lists after a partial failure without repeating writes", async ({ page }) => {
    const launch = action === "Confirm & practice";
    const existing = launch ? [] : Array.from({ length: 5 }, (_, i) => dueItem(String(i)));
    const added = dueItem("two-sum");
    let enrolled = false;
    let historyReads = 0;
    let queueReads = 0;
    const writes: string[] = [];
    await page.route("**/api/command-center", route => {
      queueReads++;
      if (!launch && queueReads === 2) return route.fulfill(unavailable);
      return route.fulfill({ json: { dueQueue: enrolled ? [...existing, added] : existing } });
    });
    await page.route("**/api/history", route => {
      historyReads++;
      if (!launch && historyReads === 1) return route.fulfill(unavailable);
      return route.fulfill({ json: {
        sessions: [],
        transferMetric: { assessedCount: 0, confirmedCount: 0 },
        weaknesses: [{
          id: "gap", title: "Check edge cases", skillId: "arrays",
          lastSeenAt: date, evidenceCount: 1, distinctAttemptCount: 1,
          status: enrolled ? "confirmed" : "proposed",
          proposedReviewItemId: enrolled ? added.reviewItem.id : null,
        }],
      } });
    });
    await page.route("**/api/weaknesses/gap", route => {
      writes.push(route.request().postDataJSON().action);
      // The write may have committed even when its response never reaches the browser.
      enrolled = true;
      if (!launch) return route.fulfill(unavailable);
      return route.fulfill({ json: { createdReviewItem: added.reviewItem } });
    });
    await page.route("**/api/sessions", route => {
      writes.push(route.request().postDataJSON().reviewItemId);
      return route.fulfill(unavailable);
    });
    await page.goto("/review");
    const due = page.locator("#due");
    if (launch) {
      await expect(due.locator(".empty-reviews")).toBeVisible();
    } else {
      await due.getByRole("button", { name: "Show all reviews" }).click();
      await page.getByRole("button", { name: "Retry" }).click();
      await expect(page.locator("#weaknesses")).toBeVisible();
      await expect(due.locator(".plan-row")).toHaveCount(5);
    }
    await page.getByRole("button", { name: action }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Request interrupted" })).toBeVisible();
    expect(queueReads).toBe(1);
    await page.getByRole("button", { name: "Refresh history" }).press("Enter");
    await expect(page.locator("#weaknesses").getByText("Queued", { exact: true })).toBeVisible();
    if (!launch) {
      await expect(due.getByRole("alert")).toContainText("Could not load reviews");
      await expect(due.locator(".plan-row")).toHaveCount(5);
      await due.getByRole("button", { name: "Retry" }).click();
    }
    await expect(due.getByText("Review two-sum")).toBeVisible();
    await expect(due.locator(".plan-row")).toHaveCount(existing.length + 1);
    expect(historyReads).toBe(launch ? 2 : 3);
    expect(queueReads).toBe(launch ? 2 : 3);
    expect(writes).toEqual(launch ? ["create_review_item", "due-two-sum"] : ["create_review_item"]);
  });
}
