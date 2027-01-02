import { expect, test } from "@playwright/test";

const actions = [
  {
    trigger: "Discard Draft",
    triggerZh: "丢弃草稿",
    title: "Discard unfinished draft?",
    confirm: "Discard Draft",
    path: "/api/sessions/sample/discard",
    body: { expectedVersion: 7 },
  },
  {
    trigger: "Evidence",
    triggerZh: "清理记录",
    title: "Delete raw evidence for this session?",
    confirm: "Delete Evidence (Keep FSRS)",
    path: "/api/evidence/delete",
    body: { sessionId: "sample", deleteFsrsHistory: false },
  },
];

for (const action of actions) {
  test(`Review protects keyboard focus and requires confirmation for ${action.trigger}`, async ({ page }) => {
    const writes: unknown[] = [];
    await page.route("**/api/history", route => route.fulfill({ json: {
      sessions: [{
        session: {
          id: "sample", version: 7, stage: "CODING", mode: "practice",
          startedAt: "2026-12-31T11:00:00Z", cardId: "softmax.stable",
        },
        card: { type: "ai_coding", title: "Stable softmax" },
        assessments: [], reviewLog: null,
      }],
      weaknesses: [], transferMetric: { assessedCount: 0, confirmedCount: 0 },
    } }));
    await page.route(/\/api\/(?:sessions\/[^/]+\/discard|evidence\/delete)$/, route => {
      const req = route.request();
      writes.push({ path: new URL(req.url()).pathname, body: req.postDataJSON() });
      return route.fulfill({ json: {} });
    });

    await page.goto("/review#sessions");
    const trigger = page.locator("#sessions").getByRole("button", { name: action.trigger, exact: true });
    const dialog = page.getByRole("dialog", { name: action.title });
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    const confirm = dialog.getByRole("button", { name: action.confirm });
    await trigger.press("Enter");
    await expect(dialog).toHaveAccessibleDescription(/FSRS review history/);
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("nav :focus, #sessions :focus")).toHaveCount(0);
    await cancel.focus();
    await page.keyboard.press("g");
    await page.keyboard.press("t");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(/\/review#sessions$/);

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.locator(".locale-button").click();
    const triggerZh = page.locator("#sessions").getByRole("button", { name: action.triggerZh });
    await triggerZh.click();
    const dialogZh = page.getByRole("dialog", { name: /草稿|原始证据/ });
    await expect(dialogZh).toHaveAccessibleDescription(/FSRS 复习历史/);
    const cancelZh = dialogZh.getByRole("button", { name: "取消" });
    await expect(cancelZh).toBeFocused();
    await cancelZh.click();
    await expect(triggerZh).toBeFocused();
    expect(writes).toEqual([]);

    await page.locator(".locale-button").click();
    await trigger.click();
    await confirm.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/FSRS (review )?history preserved/)).toBeVisible();
    expect(writes).toEqual([{ path: action.path, body: action.body }]);
  });
}
