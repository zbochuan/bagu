import { expect, test } from "@playwright/test";

const queueKey = "bagu.daily_plan.active_queue.v2";
const first = { id: "softmax.stable", cardId: "softmax.stable", cardTitle: "Stable Softmax", cardType: "ai_coding", estimatedMinutes: 10 };
const last = { id: "drill.numpy_gather_scatter", cardId: "drill.numpy_gather_scatter", cardTitle: "Row Gather", cardType: "syntax_drill", estimatedMinutes: 3 };

for (const started of [false, true]) {
  test("deferring the final " + (started ? "started" : "unstarted") + " step preserves today's progress", async ({ page }) => {
    const zh = started;
    if (zh) await page.setViewportSize({ width: 1024, height: 768 });
    const csrf = await page.request.get("/api/csrf");
    const created = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId: first.id, mode: "practice" },
    });
    expect(created.status()).toBe(201);
    const id: string = (await created.json()).session.id;
    await page.goto("/coding/" + id);
    await page.evaluate(({ id, first, last, queueKey }) => {
      localStorage.setItem("bagu.daily_plan.budget_minutes.v1", "15");
      localStorage.setItem(queueKey, JSON.stringify({
        day: new Date().toDateString(), budgetMinutes: 15, completed: [],
        activeSessionId: id, activeStepId: first.id, steps: [first, last],
      }));
    }, { id, first, last, queueKey });
    const queue = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? "null"), queueKey);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("Give Up / Reveal Solution").click();
    await button("Give Up & Reveal").click();
    await button("Complete without rating").click();
    await expect(page.getByText(/1 left in your plan/)).toBeVisible();
    if (started) {
      await page.getByRole("button", { name: /Next in Daily Plan/ }).click();
      await expect(page).toHaveURL(/\/drills\//);
      await expect(page.locator(".cm-content")).toBeVisible();
    }
    const draft = (await queue()).activeSessionId;
    await page.getByRole("link", { name: "Back to Today" }).last().click();
    const row = page.locator(".plan li");
    await expect(row).toHaveCount(1);
    const title = await row.locator("strong").innerText();
    if (zh) await page.locator(".locale-button").click();
    const defer = async () => {
      await row.locator("summary").click();
      await button(zh ? "今天暂缓" : "Defer for today").click();
    };
    const undo = page.getByRole("button", { name: zh ? /撤销暂缓/ : /Undo deferrals/ });
    const budget = page.getByLabel(zh ? "计划时长" : "Time budget");
    const plan = page.locator(".plan");
    await defer();
    for (const refresh of [false, true]) {
      if (refresh) await page.reload();
      await expect(undo).toBeEnabled();
      await expect(plan).toContainText(zh ? "已完成 1 题" : "1 done");
      await expect(plan).toContainText(zh ? "10 / 15 分钟" : "10 / 15 min");
      await expect(budget).toHaveValue("15");
      await expect(row).toHaveCount(0);
      await expect(page.locator(".feature")).toHaveCount(0);
      await expect(page.getByText(/Daily plan complete|今日计划已完成/)).toHaveCount(0);
      expect(await queue()).toMatchObject({
        completed: [{ id: first.id, estimatedMinutes: 10 }], steps: [], activeSessionId: null, activeStepId: null,
      });
    }
    await page.goto("/coding/" + id);
    await expect(page.getByText(zh ? "练习已保存" : "Session saved")).toBeVisible();
    await expect(page.getByRole("link", { name: /Daily Plan Complete|计划完成/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Next in Daily Plan|计划下一题/ })).toHaveCount(0);
    await page.goto("/");
    await undo.press("Enter");
    await expect(row.locator("strong")).toHaveText(title);
    await expect(plan).toContainText(zh ? "13 / 15 分钟" : "13 / 15 min");
    await expect(row.locator(".ordinal")).toHaveText("2");
    if (started) {
      await button("继续计划").click();
      await expect(page).toHaveURL("/drills/" + draft);
      await page.getByRole("link", { name: "返回今日" }).click();
    }
    await defer();
    await expect(plan).toContainText(zh ? "10 / 15 分钟" : "10 / 15 min");
    if (zh) await budget.selectOption("30");
    else await button("Build another plan").click();
    await expect(row.first()).toBeVisible();
    await expect(plan).toContainText(zh ? "/ 30 分钟" : "/ 15 min");
    expect(await queue()).toBeNull();
    await expect(undo).toBeEnabled();
  });
}

test("undo keeps a swapped exercise and skips deferred work that no longer fits", async ({ page }) => {
  const current = { ...first, id: "cross_entropy.stable", cardId: "cross_entropy.stable", estimatedMinutes: 12 };
  const other = { ...last, id: "drill.numpy_einsum", cardId: "drill.numpy_einsum" };
  await page.goto("/library");
  await page.evaluate(({ first, current, last, other, queueKey }) => {
    localStorage.setItem(queueKey, JSON.stringify({
      day: new Date().toDateString(), budgetMinutes: 30, completed: [{ id: first.id, estimatedMinutes: 10 }],
      steps: [current, last, other], lastConsumedSessionId: "one",
    }));
  }, { first, current, last, other, queueKey });
  await page.goto("/");
  const rows = page.locator(".plan li");
  await expect(rows).toHaveCount(3);
  for (const count of [2, 1]) {
    await rows.last().locator("summary").click();
    await rows.last().getByText("Defer for today").click();
    await expect(rows).toHaveCount(count);
  }
  // The 18-minute replacement fits while both 3-minute drills are deferred.
  await page.route("**/api/command-center?*", route => route.fulfill({ json: { dailyPlan: { tasks: [{
    id: "rope.embeddings", estimatedMinutes: 18, reason: "new",
    card: { id: "rope.embeddings", title: "RoPE", type: "ai_coding" },
  }] } } }), { times: 1 });
  await rows.locator("summary").click();
  await rows.getByText("Swap", { exact: true }).click();
  await expect(rows.locator("strong")).toHaveText("RoPE");
  await page.reload();
  await page.getByRole("button", { name: /Undo deferrals/ }).click();
  await expect(page.getByRole("status")).toContainText("no longer fit");
  await expect(rows).toHaveCount(1);
  await expect(page.locator(".plan")).toContainText("28 / 30 min");
  await expect(rows.locator(".ordinal")).toHaveText("2");
});
