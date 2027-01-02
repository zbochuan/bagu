import { expect, test as base, type Locator } from "@playwright/test";

const test = base.extend<{ run: Locator }>({
  run: async ({ page }, use) => {
    const csrf = await page.request.get("/api/csrf");
    const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
    const created = await page.request.post("/api/sessions", {
      headers, data: { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" },
    });
    expect(created.status()).toBe(201);
    const { session } = await created.json();
    try {
      await page.goto("/coding/" + session.id);
      await page.getByRole("button", { name: "Tests", exact: true }).click();
      await page.getByRole("button", { name: /Custom Scratchpad/ }).click();
      await use(page.getByRole("button", { name: "Run Scratchpad" }));
    } finally {
      const discard = await page.request.post("/api/sessions/" + session.id + "/discard", {
        headers, data: { expectedVersion: session.version },
      });
      expect(discard.ok()).toBeTruthy();
    }
  },
});

const endpoint = "**/api/sessions/*/scratchpad";
function success(stdout: string) {
  return { json: {
    verdict: "AC", phase: "execution", execution_ms: 8, stdout, stderr: "",
    stdout_truncated: false, stderr_truncated: false, error: null,
  } };
}

test("starting another scratchpad run clears stale output through failure and retry", async ({ page, run }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  await page.route(endpoint, async route => {
    if (++calls === 1) return route.fulfill(success("OLD"));
    if (calls === 2) {
      await gate;
      return route.fulfill({ status: 503, json: { error: "Scratchpad unavailable" } });
    }
    return route.fulfill(success("NEW"));
  });
  const verdict = page.getByText("OK", { exact: true });
  const old = page.getByText("OLD", { exact: true });
  const failure = page.getByText("Scratchpad unavailable");
  await run.click();
  await expect(verdict).toBeVisible();
  await expect(old).toBeVisible();
  await run.press("Enter");
  try {
    await expect(run).toBeDisabled();
    await expect(old).toBeHidden();
    await expect(verdict).toBeHidden();
  } finally {
    release();
  }
  await expect(failure).toBeVisible();
  await expect(verdict).toBeHidden();
  await expect(old).toBeHidden();
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.locator(".locale-button").click();
  await run.click();
  await expect(page.getByText("NEW", { exact: true })).toBeVisible();
  await expect(verdict).toBeVisible();
  await expect(failure).toBeHidden();
  await expect(old).toBeHidden();
  expect(calls).toBe(3);
});

for (const change of ["reset", "edit"]) {
  test(`${change} ignores a late scratchpad response and allows another run`, async ({ page, run }) => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const snippets: string[] = [];
    await page.route(endpoint, async route => {
      snippets.push(route.request().postDataJSON().snippet);
      if (snippets.length === 1) {
        await gate;
        return change === "reset"
          ? route.fulfill(success("STALE"))
          : route.fulfill({ status: 503, json: { error: "Stale request failed" } });
      }
      return route.fulfill(success("CURRENT"));
    });

    const snippet = page.getByRole("textbox", { name: "Custom scratchpad Python snippet" });
    const sample = await snippet.inputValue();
    const next = change === "reset" ? sample : "# edited during a run";
    const current = page.getByText("CURRENT", { exact: true });
    await run.click();
    try {
      await expect.poll(() => snippets).toEqual([sample]);
      if (change === "reset") {
        // Reset must invalidate a request even when the default sample was already in the editor.
        await page.getByRole("button", { name: "Reset sample" }).click();
      } else {
        await snippet.fill(next);
      }
      await expect(snippet).toHaveValue(next);
      await expect(run).toBeEnabled();
      await run.press("Enter");
      await expect(current).toBeVisible();
    } finally {
      const late = page.waitForResponse(endpoint);
      release();
      await (await late).finished();
    }
    await page.getByRole("button", { name: "Problem", exact: true }).click();
    await page.getByRole("button", { name: "Tests", exact: true }).click();
    await expect(current).toBeVisible();
    await expect(page.getByText("STALE", { exact: true })).toBeHidden();
    await expect(page.getByText("Stale request failed")).toBeHidden();
    await expect(snippet).toHaveValue(next);
    expect(snippets).toEqual([sample, next]);
    await snippet.fill("# prepare the next run");
    await expect(current).toBeHidden();
  });
}

test("a run stays pending across tabs and cannot restore output after resetting a custom snippet", async ({ page, run }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(endpoint, async route => {
    await gate;
    return route.fulfill(success("OBSOLETE"));
  });
  const snippet = page.getByRole("textbox", { name: "Custom scratchpad Python snippet" });
  const sample = await snippet.inputValue();
  await snippet.fill("# custom sample");
  const started = page.waitForRequest(endpoint);
  await run.click();
  await started;
  const response = page.waitForResponse(endpoint);
  try {
    await page.getByRole("button", { name: "Problem", exact: true }).click();
    await page.getByRole("button", { name: "Tests", exact: true }).click();
    await expect(run).toBeDisabled();
    await page.getByRole("button", { name: "Reset sample" }).press("Enter");
    await expect(snippet).toHaveValue(sample);
    await expect(run).toBeEnabled();
  } finally {
    release();
  }
  await (await response).finished();
  const toggle = page.getByRole("button", { name: /Custom Scratchpad/ });
  await toggle.click();
  await toggle.click();
  await expect(snippet).toHaveValue(sample);
  await expect(page.getByText("OBSOLETE", { exact: true })).toBeHidden();
  await expect(page.getByText("OK", { exact: true })).toBeHidden();
});
