import { expect, test } from "@playwright/test";

test("Add question keeps keyboard focus and navigation inside the dialog until Escape", async ({ page }) => {
  await page.goto("/library?tab=theory");
  const trigger = page.getByRole("button", { name: "Add question" });
  await expect(trigger).toBeEnabled();
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: /Quick Intake/ });
  const close = dialog.getByRole("button", { name: "Close" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Create & Sync Card" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("g");
  await page.keyboard.press("t");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/\/library\?tab=theory$/);
  await page.keyboard.press("g");
  await page.keyboard.press("t");
  await expect(page).toHaveURL("/");
});

test("mouse entry restores focus and Tab skips a disabled final action on a narrow desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/library");
  await page.locator(".locale-button").click();
  const trigger = page.getByRole("button", { name: "Add question" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: /Quick Intake/ });
  const close = dialog.getByRole("button", { name: "Close" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await expect(close).toBeFocused();
  await dialog.getByRole("button", { name: /Paste Notes/ }).click();
  await expect(dialog.getByRole("button", { name: "Save Selected Cards" })).toBeDisabled();
  await cancel.focus();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(close).toBeFocused();
  await close.click();
  await expect(trigger).toBeFocused();
});

for (const action of ["save", "extract"]) {
  test(`Escape waits for a pending ${action} and closes after failure without losing input`, async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const requests: string[] = [];
    await page.route("**/api/cards/intake", async route => {
      if (route.request().method() === "GET") {
        return route.fulfill({ json: { aiAvailable: true, providerName: "Mock" } });
      }
      requests.push(route.request().postDataJSON().action);
      await gate;
      return route.fulfill({ status: 503, json: { error: "Test request failed" } });
    });
    await page.goto("/library");
    const trigger = page.getByRole("button", { name: "Add question" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: /Quick Intake/ });
    if (action === "extract") await dialog.getByRole("button", { name: /Paste Notes/ }).click();
    const entry = dialog.getByRole("textbox").first();
    await entry.fill("How does the cache work?");
    if (action === "save") await dialog.getByRole("textbox").nth(1).fill("Explain the lookup.");
    const submit = action === "save" ? "Create & Sync Card" : "Extract Candidate Cards";
    await dialog.getByRole("button", { name: submit }).click();
    try {
      await expect.poll(() => requests).toEqual([action]);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeVisible();
    } finally {
      release();
    }
    await expect(dialog.getByText("Test request failed")).toBeVisible();
    await entry.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(entry).toHaveValue("How does the cache work?");
    expect(requests).toEqual([action]);
  });
}
