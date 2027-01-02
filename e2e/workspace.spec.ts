import { expect, test } from "@playwright/test";

test("desktop navigation, plan controls and grouped question lists", async ({ page }) => {
  // practice.spec.ts rates attention.self Again. Its one-minute review can become due
  // between Swap and reload. Preserve the real plan request and its other exclusions.
  await page.route("**/api/command-center?*", route => {
    const url = new URL(route.request().url());
    const exclude = url.searchParams.get("exclude");
    url.searchParams.set("exclude", [exclude, "attention.self"].filter(Boolean).join(","));
    return route.continue({ url: url.href });
  });
  await page.goto("/");
  await expect(page.locator(".plan-row").first()).toBeVisible();
  for (const width of [1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("navigation").getByRole("link")).toHaveCount(4);
    await expect(page.locator(".desk .primary")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: test.info().outputPath("today-" + width + ".png") });
  }
  const rows = page.locator(".plan li");
  const first = rows.first();
  const title = await first.locator("strong").innerText();
  await expect(page.locator(".feature h2")).toHaveText(title);
  await first.locator("summary").click();
  await first.getByText("Swap", { exact: true }).click();
  await expect(first.locator("strong")).not.toHaveText(title);
  await expect(page.locator(".feature h2")).toHaveText(await first.locator("strong").innerText());
  expect(await page.evaluate(() => localStorage.getItem("bagu.daily_plan.active_queue.v2"))).toBeNull();
  await page.reload();
  await expect(first.locator("strong")).toHaveText(title);
  await first.locator("summary").click();
  await first.getByText("Defer for today").click();
  await expect(rows.locator("strong").filter({ hasText: title })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/Undo deferrals/)).toBeVisible();
  await expect(first.locator("strong")).not.toHaveText(title);
  await page.getByText(/Undo deferrals/).click();
  await expect(first.locator("strong")).toHaveText(title);
  await page.keyboard.press("g");
  await page.keyboard.press("l");
  await expect(page.locator(".question")).toHaveCount(6);
  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: test.info().outputPath("library-" + width + ".png") });
  }
  const topic = page.locator(".topic").first();
  await topic.click();
  await expect(page.locator(".question")).toHaveCount(1);
  await topic.click();
  await page.getByRole("button", { name: /Algorithms/ }).click();
  await expect(page.locator(".question")).toHaveCount(100);
  await page.screenshot({ path: test.info().outputPath("hot100.png") });
});

test("plan launch reuses the same draft and discard requires confirmation", async ({ page }) => {
  await page.goto("/");
  const first = page.locator(".plan li").first();
  const title = await first.locator("strong").innerText();
  await first.locator("button").first().click();
  await expect(page).toHaveURL(/\/coding\//);
  const url = page.url();
  await page.goto("/");
  await expect(first.getByText("Draft", { exact: true })).toBeVisible();
  await expect(first.getByRole("button", { name: /Resume separately/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("return.png") });
  await page.getByRole("button", { name: "Continue plan" }).click();
  await expect(page).toHaveURL(url);
  await page.goto("/library");
  const row = page.locator(".question").filter({ hasText: title }).first();
  await row.locator("summary").click();
  await row.getByText("Discard draft…").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(row.getByRole("link", { name: "Continue Practice draft · " + title })).toBeVisible();
  await row.locator("summary").click();
  await row.getByText("Discard draft…").click();
  await dialog.getByRole("button", { name: "Discard draft" }).click();
  await expect(row.getByRole("button", { name: "Start", exact: true })).toBeVisible();
});

test("finished plan stays complete until another plan is requested", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "bagu.daily_plan.active_queue.v2",
      JSON.stringify({
        steps: [],
        lastConsumedSessionId: "completed",
        completedDay: new Date().toDateString(),
      }),
    ),
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Daily plan complete" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("complete.png") });
  await page.getByRole("button", { name: "Build another plan" }).click();
  await expect(page.locator(".plan li").first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("bagu.daily_plan.active_queue.v2"))).toBeNull();
});

test("returning to Today preserves a launched swap and keeps separate attempts out of the plan", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Time budget").selectOption("60");
  await expect(page.getByText(/\/ 60 min/)).toBeVisible();
  const plan = page.locator(".feature button");
  await plan.click();
  await expect(page).toHaveURL(/\/(coding|bagu|drills)\//);
  const boundUrl = page.url();
  await page.goto("/");
  const rows = page.locator(".plan li");
  await rows.first().locator("button").first().click();
  await expect(page).toHaveURL(/\/(coding|bagu|drills)\//);
  expect(page.url()).not.toBe(boundUrl);
  await page.goto("/");
  await expect(plan).toHaveAccessibleName("Continue plan");
  await plan.click();
  await expect(page).toHaveURL(boundUrl);
  await page.goto("/");
  const second = rows.nth(1);
  const title = await second.locator("strong").innerText();
  await second.locator("summary").click();
  await second.getByText("Swap", { exact: true }).click();
  await expect(second.locator("strong")).not.toHaveText(title);
  const swapped = await second.locator("strong").innerText();
  await page.reload();
  await expect(second.locator("strong")).toHaveText(swapped);
  await rows.first().locator("summary").click();
  await rows.first().getByText("Defer for today").click();
  await expect(page.locator(".feature h2")).toHaveText(swapped);
  await page.reload();
  await expect(page.locator(".feature h2")).toHaveText(swapped);
  await page.getByLabel("Time budget").selectOption("15");
  await expect(page.getByText(/\/ 15 min/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("bagu.daily_plan.active_queue.v2"))).toBeNull();
});

test("separate practice resumes saved code after reload while Continue plan keeps the bound draft", async ({ page }) => {
  await page.goto("/");
  const plan = page.locator(".feature button");
  const row = page.locator(".plan li").first();
  const single = row.locator("button").first();
  const editor = page.locator(".cm-content");
  const back = page.getByRole("link", { name: "Back to Today" });
  await plan.click();
  await expect(editor).toBeVisible();
  const boundUrl = page.url();
  await back.click();

  await expect(single).toHaveAccessibleName(/(Practice|Resume) separately/);
  await expect(page.getByText(/Changing the budget rebuilds/)).toBeVisible();
  await single.click();
  await expect(editor).toBeVisible();
  const singleUrl = page.url();
  expect(singleUrl).not.toBe(boundUrl);
  await editor.focus();
  await page.keyboard.insertText("# saved single attempt");
  await back.click();
  await expect(single).toBeVisible();
  await page.reload();
  await expect(single).toHaveAccessibleName(/Resume separately/);
  await expect(single.getByText("Draft", { exact: true })).toBeVisible();
  await page.getByLabel("Time budget").focus();
  await page.keyboard.press("Tab");
  await expect(single).toBeFocused();
  await expect(single.getByText("Resume separately")).toBeVisible();
  await single.press("Enter");
  await expect(page).toHaveURL(singleUrl);
  await expect(editor).toContainText("saved single attempt");
  await back.click();

  await row.locator("summary").click();
  await row.getByText("Start fresh, keep draft").click();
  await expect(editor).toBeVisible();
  expect([boundUrl, singleUrl]).not.toContain(page.url());
  await expect(editor).not.toContainText("saved single attempt");
  await back.click();
  await expect(plan).toHaveAccessibleName("Continue plan");
  await plan.click();
  await expect(page).toHaveURL(boundUrl);
});

test("no replacement retains the original row and deferrals survive budget changes", async ({ page }) => {
  await page.goto("/");
  const row = page.locator(".plan li").first();
  const title = await row.locator("strong").innerText();
  await page.route("**/api/command-center?*", route => route.fulfill({json:{dailyPlan:{tasks:[]}}}), {times:1});
  await row.locator("summary").click();
  await row.getByText("Swap", {exact:true}).click();
  await expect(page.getByRole("status")).toContainText("No other exercise");
  await expect(row.locator("strong")).toHaveText(title);
  await row.locator("summary").click();
  await row.getByText("Defer for today").click();
  await expect(page.getByText(/Undo deferrals/)).toBeVisible();
  await page.getByLabel("Time budget").selectOption("60");
  await expect(page.getByText(/\/ 60 min/)).toBeVisible();
  await expect(page.locator(".plan strong").filter({hasText:title})).toHaveCount(0);
});
