import { expect, test, type Page, type Route } from "@playwright/test";

const provider = {
  providerId: "demo", displayName: "Example model", kind: "openai_compatible",
  baseUrl: "https://example.invalid/v1", model: "Old model", tokenBudget: 6000,
};
const previous = {
  defaultMode: "practice", defaultAssistLevel: "L2", defaultStrictness: "standard",
  retentionDays: 180, vimEnabled: false, activeProviderId: provider.providerId,
  privacyPolicy: "cloud_full",
  providers: [{ ...provider, optedIn: true, optedInAt: "2026-10-11T10:00:00.000Z" }],
  providerAuth: { demo: { hasApiKey: true, source: "stored" } },
  assistantStatus: { mode: "online", model: provider.model, privacyPolicy: "cloud_full" },
};
const restored = {
  ...previous, activeProviderId: null, defaultAssistLevel: "L1", retentionDays: 30,
  privacyPolicy: "local_only", providerAuth: {},
  providers: [{ ...provider, optedIn: false, optedInAt: null, model: "Restored model" }],
  assistantStatus: { mode: "offline", privacyPolicy: "local_only" },
};
const backup = {
  format: "bagu-workspace", version: 1, checksum: "mock", exportedAt: "2026-12-01T00:00:00Z",
  sessions: [{}], messages: [], cards: [], fsrsReviewLogs: [], takeaways: [],
};

async function mockWorkspace(page: Page, summary = { sessions: 1, reviews: 0, takeaways: 0 }) {
  const counts = { exports: 0, imports: 0, readsAfterImport: 0 };
  const writes: unknown[] = [];
  const requests: Route[] = [];
  let replaced = false;
  await page.route("**/api/export", route => {
    counts.exports++;
    return route.fulfill({ json: backup });
  });
  await page.route("**/api/import", route => {
    counts.imports++;
    requests.push(route);
  });
  await page.route("**/api/settings", route => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      writes.push(body);
      return route.fulfill({ json: { ...restored, ...body } });
    }
    if (!replaced) return route.fulfill({ json: previous });
    counts.readsAfterImport++;
    requests.push(route);
  });
  async function next() {
    await expect.poll(() => requests.length).toBe(1);
    return requests.shift()!;
  }
  async function completeImport(ok = true) {
    const route = await next();
    expect(route.request().url()).toMatch(/\/api\/import$/);
    replaced = ok;
    await route.fulfill(ok
      ? { json: summary }
      : { status: 400, json: { error: "Invalid backup" } });
  }
  return { counts, writes, next, completeImport };
}

const planKeys = {
  queue: "bagu.daily_plan.active_queue.v2",
  deferred: "bagu.daily_plan.deferred.v1",
  budget: "bagu.daily_plan.budget_minutes.v1",
};

function planState(page: Page) {
  return page.evaluate(keys => ({
    queue: localStorage.getItem(keys.queue), deferred: localStorage.getItem(keys.deferred),
    budget: localStorage.getItem(keys.budget), locale: localStorage.getItem("bagu.locale"),
  }), planKeys);
}

async function seedPlan(page: Page, finished = false) {
  await page.evaluate(({ keys, finished }) => {
    const day = new Date().toDateString();
    const step = { id: "algo.two_sum", cardId: "algo.two_sum", cardType: "leetcode",
      cardTitle: "Two Sum", draftId: "old-draft", estimatedMinutes: 12 };
    localStorage.setItem(keys.budget, "45");
    localStorage.setItem(keys.deferred, JSON.stringify({ day, ids: ["softmax.stable"] }));
    localStorage.setItem(keys.queue, JSON.stringify({
      day, budgetMinutes: 45, completed: [{ id: "old-step", estimatedMinutes: 10 }],
      ...(finished ? { steps: [], completedDay: day, lastConsumedSessionId: "old-session" }
        : { steps: [step], activeStepId: step.id, activeSessionId: step.draftId }),
    }));
  }, { keys: planKeys, finished });
  return planState(page);
}

async function previewBackup(page: Page) {
  await page.locator('input[type="file"]').setInputFiles({
    name: "fixture.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)),
  });
}

test.describe("blocked downloads", () => {
  test.use({ acceptDownloads: false });

  test("a blocked safety copy never requests workspace replacement", async ({ page }) => {
    let imports = 0;
    await page.route("**/api/export", route => route.fulfill({ json: backup }));
    await page.route("**/api/import", route => {
      imports++;
      return route.fulfill({ status: 400, json: { error: "Unexpected replacement" } });
    });
    await page.goto("/settings");
    const before = await seedPlan(page);
    await previewBackup(page);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /back ?up/i }).click();
    expect(await (await download).failure()).toBeTruthy();
    const replace = page.getByRole("button", { name: "Replace workspace", exact: true });
    await expect(replace.or(page.getByText("Unexpected replacement"))).toBeVisible();
    expect(imports).toBe(0);
    await expect(replace).toBeDisabled();
    await page.getByRole("button", { name: "Cancel", exact: true }).press("Enter");
    await expect(page.getByRole("button", { name: "Download current backup" })).toHaveCount(0);
    expect(await planState(page)).toEqual(before);
    expect(imports).toBe(0);
  });
});

test("a failed download keeps edits and a new copy or preview clears confirmation", async ({ page }) => {
  const { counts, writes, completeImport } = await mockWorkspace(page);
  let pending!: Route;
  await page.route("**/api/export", route => { pending = route; }, { times: 1 });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/settings");
  await page.locator("#defaultMode").selectOption("learning");
  const save = page.getByRole("button", { name: "Save Settings" });
  const download = page.getByRole("button", { name: "Download current backup" });
  const confirm = page.getByRole("checkbox", { name: /I verified/ });
  const replace = page.getByRole("button", { name: "Replace workspace" });
  const alert = page.getByRole("main").getByRole("alert");
  await previewBackup(page);
  await expect(confirm).toBeDisabled();
  await download.click();
  await expect.poll(() => !!pending).toBe(true);
  await expect(save).toBeDisabled();
  await expect(page.getByRole("button", { name: "Import JSON" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Sync Content" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Delete All Raw Evidence" })).toBeDisabled();
  await expect(replace).toBeDisabled();
  await pending.fulfill({ status: 503, json: { error: "Unavailable" } });
  await expect(alert).toContainText("Could not download");
  await expect(page.locator("#defaultMode")).toHaveValue("learning");
  await expect(save).toBeEnabled();
  await expect(confirm).toBeDisabled();

  async function downloadAndVerify() {
    const file = page.waitForEvent("download");
    await download.click();
    expect(await (await file).failure()).toBeNull();
    await expect(confirm).toBeEnabled();
    await expect(confirm).not.toBeChecked();
    await expect(replace).toBeDisabled();
    await confirm.press("Space");
    await expect(replace).toBeEnabled();
    await expect(save).toBeDisabled();
    expect(counts.imports).toBe(0);
  }
  await downloadAndVerify();
  await downloadAndVerify(); // Requesting another copy requires fresh verification.
  await previewBackup(page);
  await expect(confirm).toBeDisabled();
  await expect(replace).toBeDisabled();
  await downloadAndVerify();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(replace).toHaveCount(0);
  await expect(save).toBeEnabled();
  await previewBackup(page);
  await expect(confirm).toBeDisabled();
  await downloadAndVerify();
  await replace.dblclick();
  await completeImport(false);
  await expect(alert).toHaveText("Invalid backup");
  await expect(confirm).not.toBeChecked();
  await expect(replace).toBeDisabled();
  await expect(save).toBeEnabled();
  expect(counts).toEqual({ exports: 4, imports: 1, readsAfterImport: 0 });
  expect(writes).toEqual([]);
});

async function beginRestore(page: Page) {
  await page.locator("#defaultMode").selectOption("learning");
  await page.getByLabel(/^API Key/).fill("test-only-draft");
  await previewBackup(page);
  await page.getByRole("button", { name: /Download current backup|下载当前工作区备份/ }).click();
  await page.getByRole("checkbox", { name: /I verified|我已确认/ }).check();
  await page.getByRole("button", { name: /Replace workspace|替换工作区/ }).click();
}

test("successful restore invalidates old settings and retries only the failed read", async ({ page }) => {
  const { counts, writes, next, completeImport } = await mockWorkspace(page);
  await page.goto("/settings");
  const before = await seedPlan(page);
  const save = page.getByRole("button", { name: "Save Settings" });
  await beginRestore(page);
  expect(await planState(page)).toEqual(before);
  await completeImport();
  const read = await next();
  expect(await planState(page)).toEqual({ ...before, queue: null, deferred: null });
  await expect(page.locator("#defaultMode")).toHaveCount(0);
  await expect(page.getByText("Restored 1 session, 0 reviews, and 0 takeaways.", { exact: false })).toBeVisible();
  await read.fulfill({ status: 503, json: { error: "Read unavailable" } });
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toBeVisible();
  expect(await planState(page)).toEqual({ ...before, queue: null, deferred: null });
  await expect(save).toHaveCount(0);
  await expect(page.locator("#defaultMode")).toHaveCount(0);
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByText(/Restored 1 session, 0 reviews, and 0 takeaways/)).toBeVisible();
  await expect(alert).toContainText(/could not load.*settings/i);
  await page.getByLabel("Workspace status and shortcuts").click();
  await expect(page.getByText("Offline · Manual")).toBeVisible();
  await expect(page.getByTitle("On this device")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.locator(".locale-button").click();
  await expect(page.getByRole("status")).toContainText(/已恢复/);
  await expect(alert).toContainText(/设置/);
  const retry = page.getByRole("button", { name: /重试/ });
  await expect(retry).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1024);
  await retry.press("Enter");
  const retryRead = await next();
  await expect(page.locator("#defaultMode")).toHaveCount(0);
  await retryRead.fulfill({ json: restored });
  await expect(page.locator("#defaultMode")).toHaveValue("practice");
  await expect(page.locator("#defaultAssistLevel")).toHaveValue("L1");
  await expect(page.locator("#retentionDays")).toHaveValue("30");
  await expect(page.getByText(/已恢复/)).toBeVisible();
  await page.getByText("Advanced · Ollama and custom providers").click();
  await expect(page.getByLabel(/^API Key/)).toHaveValue("");
  await expect(page.getByLabel(/I consent/)).not.toBeChecked();
  await expect(page.getByText("Saved (local key)")).toHaveCount(0);
  expect(writes).toEqual([]);
  await page.locator("#defaultMode").selectOption("learning");
  await page.getByRole("button", { name: "保存设置" }).click();
  await expect(page.getByText("设置已保存。")).toBeVisible();
  expect(writes).toMatchObject([{
    defaultMode: "learning", defaultAssistLevel: "L1", privacyPolicy: "local_only", activeProviderId: null,
    providers: [{ optedIn: false, model: "Restored model" }],
  }]);
  expect(writes[0]).not.toHaveProperty("providerApiKeys");
  expect(counts).toEqual({ exports: 1, imports: 1, readsAfterImport: 2 });
});

test("restore and save cannot overlap, and a rejected import leaves the original edits usable", async ({ page }) => {
  const { counts, writes, completeImport } = await mockWorkspace(page);
  await page.goto("/settings");
  const before = await seedPlan(page);
  await previewBackup(page);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(await planState(page)).toEqual(before);
  await beginRestore(page);
  const save = page.getByRole("button", { name: "Save Settings" });
  await expect(save).toBeDisabled();
  await completeImport(false);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Invalid backup");
  expect(await planState(page)).toEqual(before);
  await expect(save).toBeEnabled();
  await expect(page.locator("#defaultMode")).toHaveValue("learning");
  await expect(page.getByLabel(/^API Key/)).toHaveValue("test-only-draft");
  await expect(page.getByLabel(/I consent/)).toBeChecked();
  expect(writes).toEqual([]);
  expect(counts).toEqual({ exports: 1, imports: 1, readsAfterImport: 0 });
});

test("Today waits for a pending import and rebuilds the finished plan with the same budget", async ({ page }) => {
  const { completeImport, counts } = await mockWorkspace(page);
  const queries: URLSearchParams[] = [];
  await page.route("**/api/command-center?*", route => {
    queries.push(new URL(route.request().url()).searchParams);
    const card = { id: "softmax.stable", title: "Stable Softmax", type: "ai_coding" };
    const task = { id: card.id, card, estimatedMinutes: 10, reason: "new" };
    return route.fulfill({ json: {
      dailyPlan: { budgetMinutes: 45, totalEstimatedMinutes: 10, tasks: [task] },
      stats: { totalCards: 1, dueCount: 0, activeWeaknesses: 0 },
      activity: [], tracks: [], dueQueue: [], recentSessions: [], weaknesses: [], privacyPolicy: "local_only",
    } });
  });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/settings");
  await page.locator(".locale-button").click();
  const before = await seedPlan(page, true);
  const nav = page.getByRole("navigation");
  const today = nav.getByRole("link", { name: "今日" });
  await today.click();
  await expect(page.getByRole("heading", { name: "今日计划已完成" })).toBeVisible();
  expect(queries.at(-1)?.get("exclude")).toBe("softmax.stable");
  queries.length = 0;
  await nav.getByRole("link", { name: "设置" }).click();
  await beginRestore(page);
  await today.click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("正在恢复…");
  expect(await planState(page)).toEqual(before);
  expect(queries).toHaveLength(0);
  await completeImport();
  await expect(page.getByRole("button", { name: "开始计划" })).toBeEnabled();
  await expect(page.getByLabel("计划时长")).toHaveValue("45");
  await expect(page.locator(".feature")).toContainText("Stable Softmax");
  await expect(page.getByText(/今日计划已完成|撤销暂缓/)).toHaveCount(0);
  expect(await planState(page)).toEqual({ queue: null, deferred: null, budget: "45", locale: "zh" });
  expect(queries).toHaveLength(1);
  expect(Object.fromEntries(queries[0]!)).toEqual({ budgetMinutes: "45", exclude: "" });
  expect(counts.imports).toBe(1);
});

test("a late workspace status response cannot reconnect the old model after restore", async ({ page }) => {
  const { next, completeImport } = await mockWorkspace(page, { sessions: 0, reviews: 1, takeaways: 1 });
  let shell!: Route;
  await page.route("**/api/settings", route => { shell = route; }, { times: 1 });
  await page.goto("/review");
  await expect.poll(() => !!shell).toBe(true);
  await page.getByRole("navigation").getByRole("link", { name: /Settings/ }).click();
  await beginRestore(page);
  await completeImport();
  await (await next()).fulfill({ json: restored });
  await expect(page.locator("#retentionDays")).toHaveValue("30");
  await shell.fulfill({ json: previous });
  await page.getByLabel("Workspace status and shortcuts").click();
  await expect(page.getByText("Offline · Manual")).toBeVisible();
  await expect(page.getByTitle("On this device")).toBeVisible();
  await expect(page.getByText(/Restored 0 sessions, 1 review, and 1 takeaway/)).toBeVisible();
});

async function returnToSettings(page: Page) {
  await page.keyboard.press("g");
  await page.keyboard.press("l");
  await expect(page).toHaveURL("/library");
  await expect(page.locator(".question").first()).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("s");
  await expect(page).toHaveURL("/settings");
  await expect(page.locator(".preferences")).toBeVisible();
}

test("returning during restore waits for the import, then reads the new settings once", async ({ page }) => {
  const { counts, writes, next, completeImport } = await mockWorkspace(page);
  await page.goto("/settings");
  await beginRestore(page);
  await returnToSettings(page);
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Restoring…");
  await expect(page.locator("#retentionDays")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save Settings" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Import JSON" })).toHaveCount(0);
  await completeImport();
  const read = await next();
  await expect(page.getByText(/Restored 1 session/)).toBeVisible();
  await expect(page.locator("#retentionDays")).toHaveCount(0);
  await page.getByLabel("Workspace status and shortcuts").click();
  await expect(page.getByText("Offline · Manual")).toBeVisible();
  await page.keyboard.press("Escape");
  await read.fulfill({ json: restored });
  await expect(page.locator("#retentionDays")).toHaveValue("30");
  await expect(page.getByRole("button", { name: "Save Settings" })).toBeEnabled();
  expect(writes).toEqual([]);
  expect(counts).toEqual({ exports: 1, imports: 1, readsAfterImport: 1 });
  // The completed operation must not be replayed on an ordinary later visit.
  await page.route("**/api/settings", route => route.fulfill({ json: restored }));
  await returnToSettings(page);
  await expect(page.locator("#retentionDays")).toHaveValue("30");
  await expect(page.getByText(/Restored 1 session/)).toHaveCount(0);
});

test("a rejected import after navigating back unlocks the unchanged workspace", async ({ page }) => {
  const { counts, writes, completeImport } = await mockWorkspace(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/settings");
  await page.locator(".locale-button").click();
  await beginRestore(page);
  await returnToSettings(page);
  await expect(page.getByRole("main").getByRole("status")).toHaveText("正在恢复…");
  await completeImport(false);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Invalid backup");
  await expect(page.locator("#retentionDays")).toHaveValue("180");
  await expect(page.getByRole("button", { name: "保存设置" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Import JSON" })).toBeEnabled();
  expect(writes).toEqual([]);
  expect(counts).toEqual({ exports: 1, imports: 1, readsAfterImport: 0 });
});

test("repeated navigation during import leaves just one settings read and a read-only retry", async ({ page }) => {
  const { counts, writes, next, completeImport } = await mockWorkspace(page);
  await page.goto("/settings");
  await beginRestore(page);
  await returnToSettings(page);
  await returnToSettings(page);
  await completeImport();
  await (await next()).fulfill({ status: 503, json: { error: "Read unavailable" } });
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Retry without importing again");
  await expect(page.locator("#retentionDays")).toHaveCount(0);
  await page.getByRole("button", { name: "Retry" }).press("Enter");
  await (await next()).fulfill({ json: restored });
  await expect(page.locator("#retentionDays")).toHaveValue("30");
  expect(writes).toEqual([]);
  expect(counts).toEqual({ exports: 1, imports: 1, readsAfterImport: 2 });
});
