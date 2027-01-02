import { expect, test, type Page } from "@playwright/test";
import type { CommandCenterData } from "../src/components/lib/ui-types";

async function desktop(page: Page, name: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: test.info().outputPath(name + "-" + width + ".jpg"), quality: 80 });
  }
}

test("category history, keyboard launch and draft return to the same question", async ({ page }) => {
  await page.goto("/library?tab=ai-coding");
  const search = page.getByRole("searchbox");
  await search.fill("nothing matches this");
  await expect(page.getByText("No cards match these filters.")).toBeVisible();
  await page.getByRole("button", { name: /Algorithms/ }).click();
  const questions = page.locator(".question");
  await expect(questions).toHaveCount(100);
  await page.locator(".topic").first().click();
  await page.goBack();
  await expect(search).toHaveValue("nothing matches this");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(questions).toHaveCount(6);
  await page.goForward();
  await expect(page.locator(".topic").first()).toHaveAttribute("aria-expanded", "false");
  const row = questions.nth(45);
  await row.scrollIntoViewIfNeeded();
  const id = await row.getAttribute("id");
  const y = await page.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(500);
  await row.locator(".launch").press("Enter");
  const editor = page.locator(".cm-content");
  await expect(editor).toBeVisible();
  await page.getByRole("button", { name: "Dismiss editor setup banner" }).click();
  await desktop(page, "editor");
  await page.getByRole("button", { name: "Focus editor" }).click();
  await expect(page.getByRole("button", { name: "Run Code" })).toBeInViewport();
  await editor.focus();
  await page.keyboard.insertText("# preserved-on-return");
  const back = page.getByRole("link", { name: "Back to Library" });
  await page.route("**/api/sessions/*/checkpoint", (r) => r.fulfill({ status: 503, json: {} }));
  await back.click();
  await expect(page.getByText(/Draft not saved/)).toBeVisible();
  await expect(editor).toContainText("preserved-on-return");
  await page.unroute("**/api/sessions/*/checkpoint");
  await back.click();
  const resume = page.locator('[id="' + id + '"] .launch');
  await expect(resume).toBeFocused();
  await expect(resume).toBeInViewport();
  await resume.press("Enter");
  await expect(editor).toContainText("preserved-on-return");
});

async function updateDefaults(page: Page, data: { defaultMode: string; defaultAssistLevel: string }) {
  const csrf = await page.request.get("/api/csrf");
  const result = await page.request.post("/api/settings", {
    headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
    data,
  });
  expect(result.ok()).toBeTruthy();
}

// The Playwright server shares one SQLite database across browser contexts.
const settingsTest = test.extend({
  page: async ({ page }, use) => {
    const { defaultMode, defaultAssistLevel } = await (await page.request.get("/api/settings")).json();
    try {
      await use(page);
    } finally {
      await updateDefaults(page, { defaultMode, defaultAssistLevel });
    }
  },
});

settingsTest("failed loads and saves keep search and settings through retry", async ({ page }) => {
  await page.route("**/api/cards?type=ai_coding", (r) => r.fulfill({ status: 503, json: {} }), { times: 1 });
  await page.goto("/library");
  const search = page.getByRole("searchbox");
  await search.fill("Softmax");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator(".question")).toHaveCount(1);
  await expect(search).toHaveValue("Softmax");
  await page.goto("/settings");
  const mode = page.locator("#defaultMode");
  await mode.selectOption("learning");
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await desktop(page, "settings");
  await page.route("**/api/settings", (r) => r.fulfill({ status: 503, json: { error: "Save failed" } }), {
    times: 1,
  });
  const save = page.locator("button.action.primary");
  await save.click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(mode).toHaveValue("learning");
  await save.click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await page.locator(".locale-button").click();
  await expect(page.getByText("设置已保存。")).toBeVisible();
  await desktop(page, "settings-zh");
});

test("empty Review offers both paths and a due item launches a targeted review", async ({ page }) => {
  await page.route("**/api/command-center", (r) => r.fulfill({ json: { dueQueue: [] } }), { times: 1 });
  await page.goto("/review");
  await expect(page.locator(".empty-reviews a")).toHaveCount(2);
  await desktop(page, "review");
  await page.getByRole("button", { name: "Switch to Chinese" }).click();
  await expect(page.getByText("目前没有到期的复习。")).toBeVisible();
  await desktop(page, "review-zh");
  await page.locator(".locale-button").click();
  await page.route("**/api/command-center", (r) =>
    r.fulfill({
      json: {
        dueQueue: [
          {
            card: { title: "Practice attention", id: "attention.self", type: "ai_coding" },
            reviewItem: { id: "due-item", targetType: "card" },
            fsrsState: { due: new Date().toISOString() },
          },
        ],
      },
    }),
  );
  await page.reload();
  await page.route("**/api/sessions", (r) => r.fulfill({ status: 409, json: {} }));
  const launch = page.waitForRequest("**/api/sessions");
  await page.locator(".due-reviews button").click();
  expect((await launch).postDataJSON()).toMatchObject({
    reviewItemId: "due-item",
    mode: "practice",
    reuseDraft: true,
  });
  await expect(page.locator(".due-reviews [role=alert]")).toBeVisible();
});

test("single exercise preserves queue, only the active plan advances once through reload and finish", async ({
  page,
}) => {
  const key = "bagu.daily_plan.active_queue.v2";
  const secondTitle = page.locator(".plan li strong").nth(1);
  let firstPreviewSecondTitle: string | undefined;
  const freshPreview = (url: URL) => url.pathname === "/api/command-center" &&
    !url.searchParams.has("resume") && !url.searchParams.has("resumeSession");
  await page.route(freshPreview, async (r) => {
    const response = await r.fetch();
    const data: CommandCenterData = await response.json();
    const plan = data.dailyPlan;
    const tasks = plan.tasks.slice(0, 2);
    // If the scheduler hasn't changed the second suggestion, simulate a new order.
    if (firstPreviewSecondTitle && tasks[1]?.card.title === firstPreviewSecondTitle) tasks.reverse();
    plan.remainingCandidatesCount += plan.tasks.length - tasks.length;
    plan.tasks = tasks;
    plan.totalEstimatedMinutes = tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0);
    await r.fulfill({ response, json: data });
  }, { times: 2 });
  await page.goto("/");
  await expect(page.locator(".plan li")).toHaveCount(2);
  firstPreviewSecondTitle = await secondTitle.innerText();
  await page.evaluate(
    (k) => localStorage.setItem(k, JSON.stringify({ steps: [], lastConsumedSessionId: "old" })),
    key,
  );
  await page.locator(".plan li button").first().click();
  await expect(page.locator(".cm-content")).toBeVisible();
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).lastConsumedSessionId, key)).toBe(
    "old",
  );
  await page.goto("/");
  await expect(page.locator(".plan li")).toHaveCount(2);
  const nextTitle = await secondTitle.innerText();
  expect(nextTitle).not.toBe(firstPreviewSecondTitle);
  await page.getByRole("button", { name: /^(Start|Continue) plan$/ }).click();
  await expect(page.locator(".cm-content")).toBeVisible();
  // Simulate a graded snapshot. Both launches and all queue transitions use real state.
  await page.route("**/api/sessions/*", async (r) => {
    const response = await r.fetch();
    const data = await response.json();
    await r.fulfill({
      response,
      json: { ...data, session: { ...data.session, stage: "COMPLETED", userFinalRating: "good" } },
    });
  });
  await page.reload();
  await expect(page.getByText("1 left in your plan")).toBeVisible();
  await page.reload();
  await expect(page.getByText("1 left in your plan")).toBeVisible();
  await expect(page.getByText("1/2 done", { exact: true })).toBeVisible();
  const firstCompleted = page.url();
  await page.getByRole("link", { name: "Back to Today" }).last().click();
  await expect(page.locator(".plan li")).toHaveCount(1);
  await expect(page.locator(".feature h2")).toHaveText(nextTitle);
  await expect(page.locator(".feature button")).toHaveAccessibleName("Continue plan");
  await page.reload();
  await expect(page.locator(".plan li strong")).toHaveText(nextTitle);
  await page.goto(firstCompleted);
  await expect(page.getByText("1 left in your plan")).toBeVisible();
  let launches = 0;
  page.on("request", (req) => {
    if (req.url().endsWith("/api/sessions")) launches++;
  });
  await page.getByRole("button", { name: "Cheatsheet", exact: true }).click();
  await expect(page.getByText("1 left in your plan")).toBeHidden();
  // With no focused controls, a hidden completion card must leave Enter untouched.
  expect(await page.evaluate(() => document.body.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
  ))).toBe(true);
  expect(launches).toBe(0);
  await page.getByRole("button", { name: "Close cheatsheet drawer" }).click();
  await expect(page.getByText("1 left in your plan")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  const finish = page.getByRole("link", { name: /Daily Plan Complete/ });
  await expect(finish).toBeVisible();
  await desktop(page, "finish");
  expect(launches).toBe(1);
  await finish.click();
  await expect(page.getByRole("heading", { name: "Daily plan complete" })).toBeVisible();
});

test("a delayed history response still scrolls to the requested section", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 520 });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/history", async route => { await gate; await route.continue(); });
  await page.goto("/review#sessions");
  await expect(page.getByText("Loading history...")).toBeVisible();
  release();
  await expect(page.locator("#sessions h2")).toBeInViewport();
});

async function startNewSession(page: Page) {
  const started = page.waitForResponse(r => r.url().endsWith("/api/sessions") && r.status() === 201);
  await page.getByRole("button", { name: "Start", exact: true }).first().press("Enter");
  const response = await started;
  const { session } = await response.json();
  await expect(page).toHaveURL(new RegExp("/" + session.id + "$"));
  return { session, request: response.request().postDataJSON() };
}

settingsTest("Library opens fresh sessions in the saved mode, including Theory", async ({ page }) => {
  await page.goto("/settings");
  await page.locator("#defaultMode").selectOption("learning");
  await page.locator("#defaultAssistLevel").selectOption("L3");
  await page.locator("button.action.primary").click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 800 });
  for (const tab of ["ai-coding", "algorithms", "drills", "theory"]) {
    await page.goto("/library?tab=" + tab);
    await expect(page.getByRole("button", { name: /^learning$/i })).toHaveAttribute("aria-pressed", "true");
    const { session } = await startNewSession(page);
    expect(session).toMatchObject({ mode: "learning", assistLevel: tab === "theory" ? "L2" : "L3" });
  }
});

settingsTest("an explicit mode survives late settings without blocking saved assistance", async ({ page }) => {
  await updateDefaults(page, { defaultMode: "learning", defaultAssistLevel: "L3" });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/settings", async route => { await gate; await route.continue(); });
  await page.goto("/library?tab=algorithms");
  const practice = page.getByRole("button", { name: /^practice$/i });
  await practice.click();
  release();
  await expect(page.getByRole("button", { name: /^L3/ })).toHaveAttribute("aria-pressed", "true");
  await expect(practice).toHaveAttribute("aria-pressed", "true");
  expect((await startNewSession(page)).session).toMatchObject({ mode: "practice", assistLevel: "L3" });
});

settingsTest("a failed settings read leaves unspecified choices to the server", async ({ page }) => {
  await updateDefaults(page, { defaultMode: "learning", defaultAssistLevel: "L3" });
  await page.route("**/api/settings", route => route.fulfill({ status: 503, json: {} }));
  await page.goto("/library?tab=algorithms");
  const { session, request } = await startNewSession(page);
  expect(request).not.toHaveProperty("mode");
  expect(request).not.toHaveProperty("assistLevel");
  expect(session).toMatchObject({ mode: "learning", assistLevel: "L3" });
});
