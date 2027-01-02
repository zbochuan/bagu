import { expect, test, type Locator } from "@playwright/test";

for (const keyboard of [true, false]) {
  test("undoing a later deferral keeps plan and separate drafts distinct by " + (keyboard ? "keyboard" : "pointer"), async ({ page }) => {
    await page.setViewportSize(keyboard ? { width: 1024, height: 768 } : { width: 1440, height: 900 });
    const activate = (control: Locator) => keyboard ? control.press("Enter") : control.click();
    // Keep fresh plans deterministic regardless of previous tests' review history.
    const first = keyboard ? "pycourse.05_sets_membership" : "pycourse.07_comprehensions";
    await page.route("**/api/command-center?*", route => {
      const url = new URL(route.request().url());
      if (!url.searchParams.has("resume")) {
        url.searchParams.append("resume", first);
        url.searchParams.append("resume", "pycourse.06_tuples_unpacking");
        if (!keyboard) url.searchParams.append("resume", "pycourse.08_sorting_lambda");
      }
      return route.continue({ url: url.href });
    });
    await page.goto("/library");
    await page.evaluate(() => localStorage.setItem("bagu.daily_plan.budget_minutes.v1", "60"));
    await page.goto("/");
    const rows = page.locator(".plan li");
    const plan = page.locator(".feature button");
    const single = rows.first().locator("button").first();
    const editor = page.locator(".cm-content");
    const back = page.getByRole("link", { name: "Back to Today" }).last();
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const saveMarker = async (control: Locator, marker: string) => {
      await activate(control);
      await editor.focus();
      const url = page.url();
      await page.keyboard.insertText("# " + marker);
      await back.click();
      await expect(rows).toHaveCount(2);
      return url;
    };
    await expect(rows).toHaveCount(keyboard ? 2 : 3);
    const titles = await rows.locator("strong").allTextContents();
    if (!keyboard) {
      // This earlier deferral isn't part of the queue saved when Start plan is clicked.
      await rows.last().locator("summary").click();
      await button("Defer for today").click();
      await expect(rows).toHaveCount(2);
    }
    const planned = await saveMarker(plan, "plan only");
    const separate = await saveMarker(single, "separate only");
    expect(separate).not.toBe(planned);

    if (!keyboard) await page.locator(".locale-button").click();
    await activate(rows.last().locator("summary"));
    await activate(button(keyboard ? "Defer for today" : "今天暂缓"));
    await expect(rows).toHaveCount(1);
    await activate(page.getByRole("button", { name: keyboard ? /Undo deferrals/ : /撤销暂缓/ }));
    await expect(rows.locator("strong")).toHaveText(titles);
    await page.reload();
    await expect(plan).toHaveAccessibleName(keyboard ? "Continue plan" : "继续计划");
    await expect(single).toHaveAccessibleName(keyboard ? /Resume separately/ : /继续单独练习/);
    if (!keyboard) await page.locator(".locale-button").click();
    await activate(plan);
    await expect(page).toHaveURL(planned);
    await expect(editor).toContainText("plan only");
    await back.click();
    await activate(single);
    await expect(page).toHaveURL(separate);
    await expect(editor).toContainText("separate only");
    await button("Give Up / Reveal Solution").click();
    await button("Give Up & Reveal").click();
    await button("Complete without rating").click();
    await expect(page.getByText("Session saved")).toBeVisible();
    await expect(page.getByRole("button", { name: /Next in Daily Plan/ })).toHaveCount(0);
    await back.click();
    await expect(rows.locator("strong")).toHaveText(titles);
    await activate(plan);
    await expect(page).toHaveURL(planned);
    await expect(editor).toContainText("plan only");
  });
}
