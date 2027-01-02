import { expect, test, type Page, type Route } from "@playwright/test";

const queueKey = "bagu.daily_plan.active_queue.v2";
const card = { id: "algo.two_sum", type: "leetcode", title: "Two Sum" };
const task = { id: "new:" + card.id, card, reason: "new", estimatedMinutes: 15 };

async function mockToday(page: Page) {
  await page.route("**/api/command-center?*", route => route.fulfill({ json: {
    dailyPlan: { budgetMinutes: 30, totalEstimatedMinutes: 15, tasks: [task] },
    stats: { totalCards: 1, dueCount: 0, activeWeaknesses: 0 },
    activity: [], tracks: [], dueQueue: [], recentSessions: [], weaknesses: [],
    privacyPolicy: "local_only",
  } }));
}

test("plan row actions appear on hover and keyboard focus without moving the exercise", async ({ page }) => {
  await mockToday(page);
  await page.goto("/");
  const row = page.locator(".plan li > button");
  for (const zh of [false, true]) {
    await page.setViewportSize({ width: zh ? 1024 : 1440, height: 768 });
    if (zh) await page.getByRole("button", { name: "Switch to Chinese" }).click();
    const action = row.getByText(zh ? "单独练习" : "Practice separately", { exact: true });
    await expect(row).toHaveAccessibleName(zh ? /单独练习/ : /Practice separately/);
    await expect(row).toContainText(zh ? "15 分钟" : "15 min");
    await expect(row.getByText("Two Sum")).toBeVisible();
    await expect(row.locator("svg")).toBeVisible();
    await expect(page.getByText(/Choose a row to practice|点题目可单独练习/)).toHaveCount(0);
    await expect(action).toBeHidden();
    const bounds = await row.boundingBox();
    await row.hover();
    await expect(action).toBeVisible();
    expect(await row.boundingBox()).toEqual(bounds);
    expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.mouse.move(0, 0);
    await expect(action).toBeHidden();
    await page.locator(".plan select").focus();
    await page.keyboard.press("Tab");
    await expect(row).toBeFocused();
    await expect(action).toBeVisible();
    expect(await row.boundingBox()).toEqual(bounds);
    await page.keyboard.press("Tab");
    await expect(page.locator(".plan summary")).toBeFocused();
    await expect(action).toBeHidden();
  }
});

async function openToday(page: Page, single: boolean) {
  if (single) await page.setViewportSize({ width: 1024, height: 850 });
  const launches: Route[] = [];
  await mockToday(page);
  await page.route("**/api/sessions", route => { launches.push(route); });
  await page.goto("/");
  if (single) await page.getByRole("button", { name: "Switch to Chinese" }).click();
  const plan = page.getByRole("button", { name: single ? "开始计划" : "Start plan" });
  const row = page.getByRole("button", { name: single ? /单独练习/ : /Practice separately/ });
  const start = single ? row : plan;
  await expect(start).toBeEnabled();
  await start.hover();
  if (single) await start.press("Enter");
  else await start.click();
  await expect.poll(() => launches.length).toBe(1);
  await expect(plan).toBeDisabled();
  await expect(row).toBeDisabled();
  await page.keyboard.press("Enter");
  expect(launches[0]!.request().postDataJSON()).toEqual({
    cardId: card.id, mode: "practice", reuseDraft: true,
  });
  return { start, launches };
}

function storedLaunch(page: Page, id: string) {
  return page.evaluate(({ key, id }) => ({
    queue: JSON.parse(localStorage.getItem(key) ?? "null"),
    origin: sessionStorage.getItem("bagu.origin.v1." + id),
  }), { key: queueKey, id });
}

for (const single of [false, true]) {
  const action = single ? "Separate practice" : "Start plan";
  test(action + " cannot take over Library when its response arrives after navigation", async ({ page }) => {
    const { launches } = await openToday(page, single);
    if (single) {
      await page.getByRole("navigation").getByRole("link", { name: "题库" }).click();
    } else {
      await page.keyboard.press("g");
      await page.keyboard.press("l");
    }
    const question = page.locator(".question").first();
    await expect(question).toBeVisible();
    const finished = page.waitForEvent("requestfinished", request => request === launches[0]!.request());
    await launches[0]!.fulfill({ status: 201, json: { session: { id: "late" } } });
    await finished;
    // Wait for a paint after the browser has consumed the delayed response.
    await page.getByRole("navigation").hover();
    expect(await storedLaunch(page, "late")).toEqual({ queue: null, origin: null });
    await expect(page).toHaveURL(/\/library$/);
    expect(launches).toHaveLength(1);
  });

  test(action + " retries once and binds only the requested plan session", async ({ page }) => {
    const { start, launches } = await openToday(page, single);
    await launches[0]!.fulfill({ status: 503, json: { error: "Unavailable" } });
    await expect(page.getByRole("status")).toHaveText(single
      ? "无法打开练习，请重试。" : "Could not open this exercise. Please retry.");
    expect(await storedLaunch(page, "retry")).toEqual({ queue: null, origin: null });
    if (single) await start.click();
    else await start.press("Enter");
    await expect.poll(() => launches.length).toBe(2);
    expect(launches[1]!.request().postDataJSON()).toEqual(launches[0]!.request().postDataJSON());
    await launches[1]!.fulfill({ status: 201, json: { session: { id: "retry" } } });
    await expect(page).toHaveURL(/\/coding\/retry$/);
    expect(await storedLaunch(page, "retry")).toEqual({
      queue: single ? null : expect.objectContaining({ activeSessionId: "retry", activeStepId: task.id }),
      origin: "/",
    });
    expect(launches).toHaveLength(2);
  });
}
