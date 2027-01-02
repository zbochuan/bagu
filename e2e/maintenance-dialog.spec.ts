import { expect, test } from "@playwright/test";

test("Settings requires explicit confirmation to clear all evidence and keeps FSRS history", async ({ page }) => {
  const writes: unknown[] = [];
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  await page.route("**/api/evidence/delete", async route => {
    const request = route.request();
    writes.push({ method: request.method(), body: request.postDataJSON() });
    await gate;
    await route.fulfill({ json: { fsrsHistoryPreserved: true } });
  });

  await page.goto("/settings");
  const trigger = page.getByRole("button", { name: "Delete All Raw Evidence" });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Delete all raw evidence?" });
  await expect(dialog).toHaveAccessibleDescription(/code and answer drafts.*FSRS review history/);
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Delete Evidence (Keep FSRS)" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("nav :focus, .preferences :focus:not(dialog *)")).toHaveCount(0);
  await cancel.focus();
  await page.keyboard.press("g");
  await page.keyboard.press("t");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/\/settings$/);

  await page.setViewportSize({ width: 1024, height: 720 });
  await page.locator(".locale-button").click();
  const triggerZh = page.getByRole("button", { name: "清空全部原始证据" });
  await triggerZh.click();
  const dialogZh = page.getByRole("dialog", { name: "确认清空全部原始证据？" });
  await expect(dialogZh).toHaveAccessibleDescription(/代码与回答草稿.*FSRS 复习历史/);
  const cancelZh = dialogZh.getByRole("button", { name: "取消" });
  await expect(cancelZh).toBeFocused();
  await cancelZh.click();
  await expect(triggerZh).toBeFocused();
  expect(writes).toEqual([]);

  await triggerZh.click();
  await dialogZh.getByRole("button", { name: "清空证据（保留 FSRS）" }).press("Enter");
  await expect(dialogZh).toBeHidden();
  await expect(triggerZh).toBeDisabled();
  await page.keyboard.press("Enter");
  finish();
  await expect(page.getByText("已清空全部原始记录，FSRS 复习历史已保留。")).toBeVisible();
  await expect(triggerZh).toBeEnabled();
  expect(writes).toEqual([{ method: "POST", body: { olderThanDays: 0, deleteFsrsHistory: false } }]);
});
