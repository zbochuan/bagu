import { expect, test } from "@playwright/test";

for (const completed of [false, true]) {
  test(`a ${completed ? "completed" : "paused"} scratchpad keeps the snippet and output read-only`, async ({ page }) => {
    if (!completed) await page.setViewportSize({ width: 1024, height: 768 });
    const csrf = await page.request.get("/api/csrf");
    const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
    const created = await page.request.post("/api/sessions", {
      headers, data: { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" },
    });
    expect(created.status()).toBe(201);
    const { session } = await created.json();
    const runs: string[] = [];
    await page.route("**/api/sessions/*/scratchpad", route => {
      runs.push(route.request().postDataJSON().snippet);
      return route.fulfill({ json: {
        verdict: "AC", phase: "execution", execution_ms: 5, stdout: "saved output", stderr: "",
        stdout_truncated: false, stderr_truncated: false, error: null,
      } });
    });
    await page.goto("/coding/" + session.id);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("Tests").click();
    const toggle = page.getByRole("button", { name: /Custom Scratchpad/ });
    await toggle.click();
    const snippet = page.getByRole("textbox", { name: "Custom scratchpad Python snippet" });
    const sample = await snippet.inputValue();
    const custom = "print('saved output')";
    const output = page.getByText("saved output", { exact: true });
    const run = button("Run Scratchpad");
    const reset = button("Reset sample");
    await snippet.fill(custom);
    await run.click();
    await expect(output).toBeVisible();
    if (completed) {
      await button("Problem").click();
      await button("Give Up / Reveal Solution").click();
      await button("Give Up & Reveal").click();
      await button("Complete without rating").click();
      await expect(page.getByText(/Saved final rating: SKIPPED/)).toBeVisible();
      await button("Tests").click();
    } else {
      await page.locator(".locale-button").click();
      await button("暂停").click();
      await expect(button("继续")).toBeVisible();
    }

    await toggle.press("Enter");
    await expect(snippet).toBeHidden();
    await toggle.click();
    await expect(snippet).toBeDisabled();
    await expect(run).toBeDisabled();
    await reset.hover();
    // Attempt the real pointer action even when Playwright sees a disabled button.
    await reset.click({ force: true });
    await expect(snippet).toHaveValue(custom);
    await expect(output).toBeVisible();
    await expect(reset).toBeDisabled();
    expect(runs).toEqual([custom]);

    if (!completed) {
      await button("继续").click();
      await expect(snippet).toBeEditable();
      await expect(run).toBeEnabled();
      await expect(reset).toBeEnabled();
      await expect(snippet).toHaveValue(custom);
      await expect(output).toBeVisible();
      await reset.press("Enter");
      await expect(snippet).toHaveValue(sample);
      await expect(output).toBeHidden();
      const discarded = await page.request.post("/api/sessions/" + session.id + "/discard", { headers, data: {} });
      expect(discarded.ok()).toBeTruthy();
    }
  });
}
