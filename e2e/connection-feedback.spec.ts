import { expect, test, type Page, type Route } from "@playwright/test";

const endpoint = "**/api/settings/test";

function connected(route: Route, message: string) {
  return route.fulfill({ json: {
    ok: true, reachable: true, authStatus: "ok", latencyMs: 5, message,
  } });
}

async function advanced(page: Page) {
  await page.goto("/settings");
  await page.getByText(/Advanced · Ollama/).click();
  return page.getByRole("button", { name: "Test Connection" });
}

test("model, endpoint, credentials and sharing edits invalidate connection feedback", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.route(endpoint, route => connected(route, "Verified settings"));
  const check = await advanced(page);
  await page.getByRole("button", { name: "Cloud Endpoint" }).click();
  const consent = page.getByRole("checkbox", { name: /I consent/ });
  const feedback = page.getByText("Verified settings");
  for (const edit of [
    () => page.locator('details input[type="text"]').nth(1).fill("replacement-model"),
    () => page.locator('details input[type="text"]').first().fill("https://example.invalid/v1"),
    () => page.locator('details input[type="password"]').fill("mock-value"),
    () => page.getByRole("radio", { name: /Also include conversation/ }).check(),
    () => consent.uncheck(),
  ]) {
    await consent.check();
    await check.click();
    await expect(feedback).toBeVisible();
    await edit();
    await expect(feedback).toBeHidden();
  }
});

test("editing during a test allows a retry and drops the older response", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  await page.route(endpoint, async route => {
    if (++calls === 1) {
      await gate;
      return connected(route, "Previous test");
    }
    return route.fulfill({ status: 503, json: { error: "Latest test failed" } });
  });
  const check = await advanced(page);
  await page.getByRole("button", { name: "Local Ollama" }).click();
  const pending = page.waitForRequest(endpoint);
  await check.click();
  await pending;
  await page.locator('details input[type="text"]').nth(1).fill("new-model");
  await expect(check).toBeEnabled();
  await check.press("Enter");
  await expect(page.getByText("Latest test failed")).toBeVisible();
  const older = page.waitForResponse(endpoint);
  release();
  await (await older).finished();
  await expect(page.getByText("Previous test")).toBeHidden();
  await expect(page.getByText("Latest test failed")).toBeVisible();
});

test("concurrent connection checks keep each provider busy until its own response", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(endpoint, async route => {
    const { model } = route.request().postDataJSON().provider;
    if (model === "first") await gate;
    return connected(route, "Connected " + model);
  });
  const checks = await advanced(page);
  const add = page.getByRole("button", { name: "Local Ollama" });
  await add.click();
  await add.click();
  const inputs = page.locator('details input[type="text"]');
  await inputs.nth(1).fill("first");
  await inputs.nth(3).fill("second");
  await checks.first().click();
  await checks.last().click();
  await expect(page.getByText("Connected second")).toBeVisible();
  await expect(checks.first()).toBeDisabled();
  await expect(page.locator("button.action.primary")).toBeDisabled();
  release();
  await expect(page.getByText("Connected first")).toBeVisible();
  await expect(page.locator("button.action.primary")).toBeEnabled();
  await inputs.nth(1).fill("changed");
  await expect(page.getByText("Connected first")).toBeHidden();
  await expect(page.getByText("Connected second")).toBeVisible();
});

test("a pending key removal cannot silently test with the old stored key", async ({ page }) => {
  await page.route("**/api/settings", async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: {
      ...await response.json(),
      activeProviderId: "local",
      providers: [{
        providerId: "local", displayName: "Mock local", kind: "local_ollama",
        model: "test", baseUrl: "http://127.0.0.1:11434/v1", optedIn: true,
      }],
      providerAuth: { local: { hasApiKey: true, source: "stored" } },
    } });
  });
  await page.route(endpoint, route => connected(route, "Connection tested"));
  await page.goto("/settings");
  const check = page.getByRole("button", { name: "Test Connection" });
  await check.click();
  await expect(page.getByText("Connection tested")).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByText("Connection tested")).toBeHidden();
  await expect(check).toBeDisabled();
  await page.locator('details input[type="password"]').fill("replacement-value");
  await check.click();
  await expect(page.getByText("Connection tested")).toBeVisible();
});

test("subscription sign-in checks invalidate the previous connection result", async ({ page }) => {
  await page.route("**/api/chatgpt", route => route.fulfill({ json: { status: "connected" } }));
  await page.route(endpoint, route => connected(route, "Subscription tested"));
  await page.goto("/settings");
  await page.getByRole("button", { name: /ChatGPT subscription/ }).click();
  await expect(page.getByText(/Signed in with ChatGPT/)).toBeVisible();
  await page.getByRole("button", { name: "Test Connection" }).click();
  await expect(page.getByText(/Subscription tested/)).toBeVisible();
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByText(/Subscription tested/)).toBeHidden();
});
