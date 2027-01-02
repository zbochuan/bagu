import { expect, test } from "@playwright/test";

for (const width of [1024, 1440]) {
  test(`Tests starts with public examples before a run and after completion at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    const csrf = await page.request.get("/api/csrf");
    const created = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" },
    });
    expect(created.status()).toBe(201);
    const { session } = await created.json();
    const hidden = width === 1024;
    if (hidden) {
      // Exercise the preview even if a historic snapshot includes the private fields.
      await page.route("**/api/sessions/" + session.id, async route => {
        const response = await route.fetch();
        const data = await response.json();
        const cases = data.snapshot.payload.fixtures;
        cases.unshift({
          ...cases[0], id: "private-case", name: "Private case name", is_hidden: true,
          args: ["Private input"], expected: "Private output", description: "Private description",
        });
        await route.fulfill({ response, json: data });
      });
    }
    const runs: string[] = [];
    page.on("request", request => {
      if (request.url().endsWith("/run")) runs.push(request.url());
    });
    await page.goto("/coding/" + session.id);
    const pane = page.locator(".problem-pane");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    async function checkPreview(readOnly: boolean) {
      for (const zh of [false, true]) {
        if (zh) await page.locator(".locale-button").click();
        const run = button(zh ? "运行代码" : "Run Code");
        if (readOnly) await expect(run).toHaveCount(0);
        else await expect(run).toBeEnabled();
        await expect(pane).not.toContainText(/Run Code|运行代码|⌘|Previewing test cases|首次运行前/);
        const count = pane.getByText(zh ? "3 个公开用例" : "3 public cases", { exact: true });
        await expect(count).toBeInViewport({ ratio: 1 });
        const privateCount = pane.getByText(zh ? "1 个隐藏用例" : "1 hidden case", { exact: true });
        if (hidden) {
          await expect(privateCount).toBeInViewport({ ratio: 1 });
          await expect(privateCount.locator("svg")).toBeVisible();
          expect((await privateCount.boundingBox())!.y).toBeCloseTo((await count.boundingBox())!.y, 0);
        } else await expect(privateCount).toHaveCount(0);
        await expect(pane).not.toContainText(/Private|private-case|Hidden Edge Cases/);
        await expect(pane.getByText("Input [4, 8, 1, 6], 7", { exact: true })).toBeInViewport();
        await expect(pane.getByText(zh ? "输入" : "Inputs", { exact: true })).toHaveCount(3);
        await expect(pane.getByText(zh ? "预期输出" : "Expected", { exact: true })).toHaveCount(3);
        await expect(pane.getByText("[4,8,1,6]", { exact: true })).toBeInViewport();
        await expect(pane.getByText("[2,3]", { exact: true })).toBeInViewport();
        await expect(pane.getByText("unordered_equal", { exact: true })).toHaveCount(3);
        await expect(pane.getByRole("button", { name: /Custom Scratchpad/ })).toHaveCount(1);
      }
      await page.locator(".locale-button").click();
    }

    await button("Tests").hover();
    await button("Tests").press("Enter");
    await checkPreview(false);
    await button("Problem").click();
    await button("Give Up / Reveal Solution").click();
    await button("Give Up & Reveal").click();
    await button("Complete without rating").click();
    await expect(page.getByText(/Saved final rating: SKIPPED/)).toBeVisible();
    await page.reload();
    await button("Tests").click();
    await checkPreview(true);
    expect(runs).toEqual([]);
  });
}
