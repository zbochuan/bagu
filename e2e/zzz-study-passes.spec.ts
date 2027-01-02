import { expect, test, type Locator, type Page } from "@playwright/test";
import type { StudyEntry } from "../src/core/ports";

function entries(day: string, ...results: ("lesson" | "assisted" | "pass")[]): StudyEntry[] {
  return results.map((result, i) => ({
    sessionId: day + "-" + i,
    cardId: result === "lesson" ? "pycourse.04_dicts_lookup" : "algo.two_sum",
    cardTitle: result === "lesson" ? "Dictionary lookup" : "Two Sum",
    cardType: result === "lesson" ? "syntax_drill" : "leetcode",
    mode: result === "lesson" ? "learning" : "practice",
    independentPass: result === "pass",
    solutionExposed: result === "assisted",
    endedAt: day + "T" + (20 - i) + ":00:00Z",
    elapsedSeconds: 600,
  }));
}

const archive = entries("2026-03-03", "pass");
const recent = [
  ...entries("2026-11-10", "lesson", "assisted", "pass", "pass"),
  ...entries("2026-11-05", "assisted", "pass", "lesson"),
  ...entries("2026-11-04", "lesson", "pass"),
  ...entries("2026-11-03", "pass"),
  ...entries("2026-11-02", "assisted"),
  ...entries("2026-11-01", "lesson"),
];

async function openToday(page: Page, activity: StudyEntry[]) {
  await page.clock.setFixedTime(new Date("2026-11-10T21:00:00Z"));
  await page.route("**/api/command-center?*", async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: {
      ...await response.json(), activity,
      firstActivityAt: archive[0]!.endedAt, lastActivityAt: activity[0]!.endedAt,
    } });
  });
  await page.route("**/api/history/activity?*", route => route.fulfill({ json: { activity: archive } }));
  await page.goto("/");
  const panel = page.locator(".progress-panel");
  await expect(panel.locator(".activity-map")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return panel;
}

const day = (scope: Locator, date: string) => scope.locator(`button[data-date="${date}"]`);

async function checkFit(caption: Locator) {
  expect(await caption.evaluate(el =>
    el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight &&
    el.parentElement!.scrollWidth <= el.parentElement!.clientWidth,
  )).toBe(true);
}

async function checkMarks(scope: Locator, pass: string) {
  await expect(scope.locator(".am-caption")).toContainText(pass);
  await checkFit(scope.locator(".am-caption"));
  await expect(scope.locator(".am-scale [data-level]")).toHaveCount(5);
  for (const date of ["2026-11-01", "2026-11-02", "2026-11-06"]) {
    const cell = day(scope, date);
    await expect(cell.locator("svg")).toHaveCount(0);
    await expect(cell).not.toHaveAccessibleName(new RegExp(pass));
  }
  await expect(day(scope, "2026-11-10")).toHaveAttribute("aria-current", "date");
  for (const [i, date] of ["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-10"].entries()) {
    const cell = day(scope, date);
    await expect(cell).toHaveAttribute("data-level", String(i + 1));
    await expect(cell).toHaveAccessibleName(new RegExp(pass));
    const mark = cell.locator("svg");
    await expect(mark).toBeVisible();
    const contrast = await mark.evaluate(el => {
      const luminance = (color: string) => color.match(/\d+/g)!.slice(0, 3).reduce((sum, value, i) => {
        const c = Number(value) / 255;
        return sum + [0.2126, 0.7152, 0.0722][i]! * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      }, 0);
      const ink = luminance(getComputedStyle(el).stroke);
      const surface = luminance(getComputedStyle(el.parentElement!).backgroundColor);
      return (Math.max(ink, surface) + 0.05) / (Math.min(ink, surface) + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
}

test.use({ timezoneId: "UTC" });

for (const width of [1024, 1440]) {
  for (const zh of [false, true]) {
    test(`independent passes on both calendars at ${width}px in ${zh ? "Chinese" : "English"}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 1024 ? 768 : 900 });
      const panel = await openToday(page, recent);
      if (zh) await page.locator(".locale-button").click();
      const pass = zh ? "独立通过" : "Independent pass";
      await checkMarks(panel, pass);
      const caption = panel.locator(".am-caption");
      const today = day(panel, "2026-11-10");
      // Tabbing into the calendar must replace an earlier pointer preview.
      await panel.getByRole("button", { name: zh ? "查看学习记录" : "View activity log" }).focus();
      await day(panel, "2026-11-02").hover();
      await page.keyboard.press("Tab");
      await expect(today).toBeFocused();
      await expect(caption.locator("svg")).toBeVisible();
      const single = day(panel, "2026-11-03");
      await expect(single).toHaveAccessibleName(zh
        ? /2026年11月3日 · 1 次 · 10 分钟 · 独立通过/
        : /Nov 3, 2026 · 1 session · 10 min · Independent pass/);
      await single.hover();
      await expect(caption.locator("svg")).toBeVisible();
      await expect(caption).toContainText(zh ? "1 次 · 10 分钟" : "1 session · 10 min");
      await checkFit(caption);
      await single.press("ArrowUp");
      await expect(day(panel, "2026-11-02")).toBeFocused();
      await expect(caption.locator("svg")).toHaveCount(0);
      await page.keyboard.press("End");
      await expect(today).toBeFocused();
      await expect(caption.locator("svg")).toBeVisible();
      await expect(caption).toContainText(zh ? "4 次 · 40 分钟" : "4 sessions · 40 min");
      await checkFit(caption);
      await page.keyboard.press("Enter");
      const log = page.getByRole("dialog");
      await log.getByRole("heading", { level: 2 }).hover();
      await checkMarks(log, pass);
      await expect(day(log, "2026-11-10")).toHaveAttribute("aria-pressed", "true");
      await expect(log.locator(".sl-stats b")).toHaveText(["6", "12", "1"]);
      await expect(log.locator("a[data-outcome=pass]")).toHaveCount(2);
      await day(log, "2026-11-04").hover();
      await expect(log.locator(".am-caption")).toContainText(pass);
      await checkFit(log.locator(".am-caption"));
      await log.getByRole("button", { name: zh ? "往前 26 周" : "Previous 26 weeks" }).press("Enter");
      const archived = day(log, "2026-03-03");
      await expect(archived.locator("svg")).toBeVisible();
      await expect(archived).toHaveAccessibleName(new RegExp(pass));
      await log.getByRole("heading", { level: 2 }).hover();
      await archived.focus();
      await expect(log.locator(".am-caption")).toContainText(zh ? "2026年3月3日" : "Mar 3, 2026");
      await expect(log.locator(".am-caption")).toContainText(pass);
      await log.getByRole("button", { name: zh ? "往后 26 周" : "Next 26 weeks" }).press("Enter");
      await expect(log.locator(".sl-stats b")).toHaveText(["6", "12", "1"]);
      await page.keyboard.press("Escape");
      await expect(today).toBeFocused();
    });
  }
}

test("the legend reflects only passes within the visible period", async ({ page }) => {
  const panel = await openToday(page, recent.filter(item => !item.independentPass));
  await expect(panel.locator(".am-caption")).not.toContainText("Independent pass");
  await expect(panel.locator(".am-grid svg")).toHaveCount(0);
  await panel.getByRole("button", { name: "View activity log" }).click();
  const log = page.getByRole("dialog");
  await expect(log.locator(".am-caption")).not.toContainText("Independent pass");
  await log.getByRole("button", { name: "Previous 26 weeks" }).click();
  await expect(log.locator(".am-caption")).toContainText("Independent pass");
});
