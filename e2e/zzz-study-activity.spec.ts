import { expect, test, type Locator, type Page } from "@playwright/test";

const lesson = {
  cardId: "pycourse.03_loops_enumerate", cardTitle: "03 · Loops, range, enumerate & zip",
  cardType: "syntax_drill", mode: "learning", independentPass: false, solutionExposed: false,
};
// Both sides of midnight in Los Angeles fall on the same UTC date.
const recent = [
  { ...lesson, sessionId: "before", endedAt: "2026-11-04T07:59:00Z", elapsedSeconds: 32 },
  { ...lesson, sessionId: "after", endedAt: "2026-11-04T08:01:00Z", elapsedSeconds: 90 },
  { ...lesson, sessionId: "again", endedAt: "2026-11-04T18:30:00Z", elapsedSeconds: 240,
    mode: "practice", independentPass: true },
];
const earlier = { ...lesson, sessionId: "older", endedAt: "2026-03-03T19:00:00Z", elapsedSeconds: 60 };

async function openToday(page: Page, activity = recent) {
  await page.clock.setFixedTime(new Date("2026-11-05T20:00:00Z"));
  await page.route("**/api/command-center?*", async route => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: {
      ...data, activity,
      firstActivityAt: activity.length ? earlier.endedAt : null, lastActivityAt: activity.at(-1)?.endedAt ?? null,
      tracks: data.tracks.map((track: { tab: string }) => {
        const count = activity.length && track.tab === "python-course" ? 1 : 0;
        return { ...track, studied: count, passed: count };
      }),
    } });
  });
  await page.goto("/");
  return page.locator(".progress-panel");
}

function day(scope: Locator, date: string) {
  return scope.locator(`.activity-map button[data-date="${date}"]`);
}

test.describe("Today study activity", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  for (const selected of [false, true]) {
    test(`the open log follows Sunday rollover with ${selected ? "the oldest day selected" : "all days visible"}`, async ({ page }) => {
      // The week starting May 10 moves from the current calendar into the previous period.
      const old = { ...earlier, endedAt: "2026-05-10T19:00:00Z" };
      const sat = { ...earlier, sessionId: "sat", endedAt: "2026-11-08T07:57:00Z" };
      const sun = { ...earlier, sessionId: "sun", endedAt: "2026-11-08T08:01:00Z" };
      let activity = [sat, old];
      await page.clock.setFixedTime(new Date("2026-11-08T07:58:00Z"));
      await page.route("**/api/command-center?*", async route => {
        const response = await route.fetch();
        await route.fulfill({ response, json: {
          ...await response.json(), activity, firstActivityAt: old.endedAt, lastActivityAt: activity[0]!.endedAt,
        } });
      });
      await page.route("**/api/history/activity?*", route => route.fulfill({ json: { activity: [old] } }));
      await page.goto("/");
      await page.getByRole("button", { name: "View activity log" }).click();
      const dialog = page.getByRole("dialog");
      const records = dialog.locator("a[data-session-id]");
      await expect(records).toHaveCount(2);
      if (selected) await day(dialog, "2026-05-10").click();
      activity = [sun, sat, old];
      await page.clock.setFixedTime(new Date("2026-11-08T08:02:00Z"));
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(day(page.locator(".progress-panel"), "2026-11-08")).toHaveCount(1);
      if (selected) {
        await expect(day(dialog, "2026-05-10")).toHaveAttribute("aria-pressed", "true");
        await expect(records).toHaveAttribute("href", "/drills/older");
        await dialog.getByRole("button", { name: "Next 26 weeks" }).click();
      }
      await expect(day(dialog, "2026-11-08")).toHaveAttribute("aria-current", "date");
      await expect(records).toHaveCount(2);
      await expect(dialog.locator('[data-session-id="sun"]')).toBeVisible();
      await expect(dialog.locator('[data-session-id="sat"]')).toBeVisible();
      await expect(dialog.locator('[data-session-id="older"]')).toHaveCount(0);
    });
  }

  test("the calendar follows local days and keeps separate attempts on a lesson", async ({ page }) => {
    const panel = await openToday(page);
    await expect(panel).toContainText("Study activity");
    const first = day(panel, "2026-11-03");
    await first.press("Home");
    await expect(day(panel, "2026-08-09")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowLeft");
    await expect(day(panel, "2026-08-10")).toBeFocused();
    await page.keyboard.press("End");
    await expect(day(panel, "2026-11-05")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await expect(day(panel, "2026-10-30")).toBeFocused();
    await first.hover();
    await first.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(day(panel, "2026-10-27")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(first).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(day(panel, "2026-11-04")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(first).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    const records = dialog.locator("a[data-session-id]");
    await expect(records).toHaveCount(1);
    await expect(records).toHaveAttribute("href", "/drills/before");
    await day(dialog, "2026-11-04").click();
    await expect(records).toHaveCount(2);
    for (const id of ["after", "again"]) {
      await expect(dialog.locator(`[data-session-id="${id}"]`)).toHaveAttribute("href", "/drills/" + id);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(first).toBeFocused();
    await day(panel, "2026-11-04").click();
    await expect(records).toHaveCount(2);
  });

  test("the full log retries the same previous period and returns to this period", async ({ page }) => {
    const ranges: string[][] = [];
    await page.route("**/api/history/activity?*", route => {
      const params = new URL(route.request().url()).searchParams;
      const from = params.get("from") ?? "";
      const to = params.get("to") ?? "";
      ranges.push([from, to]);
      if (ranges.length === 1) return route.fulfill({ status: 503, json: { error: "Unavailable" } });
      const activity = Date.parse(to) < Date.parse(recent[0]!.endedAt) ? [earlier] : recent;
      return route.fulfill({ json: { activity } });
    });
    const panel = await openToday(page);
    const opener = panel.getByRole("button", { name: "View activity log" });
    await opener.press("Enter");
    const dialog = page.getByRole("dialog");
    const records = dialog.locator("a[data-session-id]");
    const previous = dialog.getByRole("button", { name: "Previous 26 weeks" });
    const next = dialog.getByRole("button", { name: "Next 26 weeks" });
    await expect(records).toHaveCount(3);
    await previous.press("Enter");
    await expect(previous).toBeDisabled();
    await expect(next).toBeFocused();
    await dialog.getByRole("button", { name: "Retry" }).press("Enter");
    await expect(records).toHaveCount(1);
    await expect(next).toBeFocused();
    await expect(records).toHaveAttribute("href", "/drills/older");
    expect(ranges).toHaveLength(2);
    expect(ranges[1]).toEqual(ranges[0]);
    expect(Date.parse(ranges[0]![0]!)).toBeLessThan(Date.parse(earlier.endedAt));
    expect(Date.parse(ranges[0]![1]!)).toBeGreaterThan(Date.parse(earlier.endedAt));
    await page.keyboard.press("Enter");
    await expect(records).toHaveCount(3);
    await expect(next).toBeDisabled();
    await expect(previous).toBeFocused();
    await expect(dialog.locator('[data-session-id="older"]')).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(records).toHaveCount(1);
    await dialog.getByRole("button", { name: "Latest 26 weeks" }).press("Enter");
    await expect(previous).toBeFocused();
    const selected = day(dialog, "2026-11-04");
    await selected.press("Enter");
    await expect(records).toHaveCount(2);
    await dialog.getByRole("button", { name: "Show all days" }).press("Enter");
    await expect(records).toHaveCount(3);
    await expect(selected).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
  });

  for (const zh of [false, true]) {
    test(`Latest 26 weeks restores an August pass from the archive (${zh ? "zh" : "en"})`, async ({ page }) => {
      await page.setViewportSize(zh ? { width: 1024, height: 768 } : { width: 1440, height: 900 });
      const august = { ...recent[2]!, sessionId: "august", endedAt: "2026-08-03T19:00:00Z" };
      await page.route("**/api/history/activity?*", route => route.fulfill({ json: { activity: [earlier] } }));
      const panel = await openToday(page, [august]);
      if (zh) await page.getByRole("button", { name: "Switch to Chinese" }).click();
      await expect(panel.locator(".study-week")).toContainText(zh ? "0 次" : "0 sessions");
      await panel.getByRole("button", { name: zh ? "查看学习记录" : "View activity log" }).press("Enter");
      const dialog = page.getByRole("dialog");
      const previous = dialog.getByRole("button", { name: zh ? "往前 26 周" : "Previous 26 weeks" });
      const records = dialog.locator("a[data-session-id]");
      const counts = dialog.locator(".sl-stats b");
      await previous.press("Enter");
      await expect(records).toHaveAttribute("href", "/drills/older");
      await expect(counts).toHaveText(["1", "1", "0"]);
      await day(dialog, "2026-03-03").press("Enter");
      const showAll = dialog.getByRole("button", { name: zh ? "显示全部日期" : "Show all days" });
      await expect(showAll).toBeVisible();

      const label = zh ? "最近 26 周" : "Latest 26 weeks";
      const latest = dialog.getByRole("button", { name: label, exact: true });
      await expect(latest).toHaveText(label);
      await expect(latest).toBeInViewport({ ratio: 1 });
      await latest.press("Enter");
      await expect(previous).toBeFocused();
      await expect(latest).toHaveCount(0);
      await expect(showAll).toHaveCount(0);
      await expect(day(dialog, "2026-05-10")).toBeVisible();
      await expect(day(dialog, "2026-11-05")).toHaveAttribute("aria-current", "date");
      await expect(records).toHaveAttribute("href", "/drills/august");
      await expect(counts).toHaveText(["1", "1", "1"]);
    });
  }

  test("the activity button's visible label matches its accessible name in both languages", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const panel = await openToday(page);
    for (const label of ["View activity log", "查看学习记录"]) {
      if (label === "查看学习记录") await page.getByRole("button", { name: "Switch to Chinese" }).click();
      const heading = panel.locator(".study-heading");
      const opener = heading.getByRole("button");
      await expect(opener).toHaveText(label);
      await expect(opener).toHaveAccessibleName(label);
      await opener.hover();
      await page.evaluate(() => document.fonts.ready);
      expect(await heading.evaluate(row => {
        const fits = Array.from(row.children).every(item => {
          const style = getComputedStyle(item);
          const height = item.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
          return height <= Math.ceil(parseFloat(style.lineHeight));
        });
        return fits && row.scrollWidth <= row.clientWidth;
      })).toBe(true);
    }
  });

  test("an empty activity log remains accessible in Chinese at 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const panel = await openToday(page, []);
    await page.getByRole("button", { name: "Switch to Chinese" }).click();
    await expect(panel).toContainText("学习足迹");
    const log = panel.getByRole("button", { name: "查看学习记录" });
    await log.hover();
    await log.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("这段时间没有学习记录。");
    await expect(dialog.locator("[data-session-id]")).toHaveCount(0);
    await expect(day(dialog, "2026-11-05")).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(log).toBeFocused();
  });
});

test("a finished Python Learning lesson opens from Today as the same saved session", async ({ page }) => {
  await page.goto("/library?tab=python-course&card=" + lesson.cardId);
  const row = page.locator(`[id="question-${lesson.cardId}"]`);
  await row.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/drills\/[^/]+$/);
  const sessionPath = new URL(page.url()).pathname;
  const id = sessionPath.split("/").at(-1)!;
  await page.getByRole("button", { name: "Debrief", exact: true }).click();
  const done = page.waitForResponse(r => r.url().endsWith("/" + id + "/complete"));
  await page.getByRole("button", { name: "Finish Session" }).click();
  expect((await (await done).json()).session).toMatchObject({
    id, mode: "learning", stage: "COMPLETED", userFinalRating: null,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "View activity log" }).click();
  const link = page.getByRole("dialog").locator(`a[data-session-id="${id}"]`);
  await expect(link).toHaveAttribute("href", sessionPath);
  await expect(link).toContainText(lesson.cardTitle);
  await link.click();
  await expect(page).toHaveURL(sessionPath);
  await expect(page.getByText("Session saved", { exact: true })).toBeVisible();
});
