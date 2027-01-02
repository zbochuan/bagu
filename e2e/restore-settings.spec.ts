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
  await page.route("**/api/import", route => { requests.push(route); });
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
    counts.imports++;
    replaced = ok;
    await route.fulfill(ok
      ? { json: summary }
      : { status: 400, json: { error: "Invalid backup" } });
  }
  return { counts, writes, next, completeImport };
}

async function beginRestore(page: Page) {
  await page.locator("#defaultMode").selectOption("learning");
  await page.getByLabel(/^API Key/).fill("test-only-draft");
  await page.locator('input[type="file"]').setInputFiles({
    name: "fixture.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole("button", { name: "Back up & replace workspace" }).click();
}

test("successful restore invalidates old settings and retries only the failed read", async ({ page }) => {
  const { counts, writes, next, completeImport } = await mockWorkspace(page);
  await page.goto("/settings");
  const save = page.getByRole("button", { name: "Save Settings" });
  await beginRestore(page);
  await completeImport();
  const read = await next();
  await expect(page.locator("#defaultMode")).toHaveCount(0);
  await expect(page.getByText("Restored 1 session, 0 reviews, and 0 takeaways.", { exact: false })).toBeVisible();
  await read.fulfill({ status: 503, json: { error: "Read unavailable" } });
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toBeVisible();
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
  await beginRestore(page);
  const save = page.getByRole("button", { name: "Save Settings" });
  await expect(save).toBeDisabled();
  await completeImport(false);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Invalid backup");
  await expect(save).toBeEnabled();
  await expect(page.locator("#defaultMode")).toHaveValue("learning");
  await expect(page.getByLabel(/^API Key/)).toHaveValue("test-only-draft");
  await expect(page.getByLabel(/I consent/)).toBeChecked();
  expect(writes).toEqual([]);
  expect(counts).toEqual({ exports: 1, imports: 1, readsAfterImport: 0 });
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
