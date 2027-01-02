import { expect, test, type Route } from "@playwright/test";

const queueKey = "bagu.daily_plan.active_queue.v2";
const next = { id: "second", cardId: "softmax.stable", cardType: "ai_coding", cardTitle: "Softmax", estimatedMinutes: 15 };

for (const drill of [false, true]) {
  const cardId = drill ? "pycourse.02_lists_slicing" : "algo.two_sum";
  test(cardId + " ignores a late plan launch after opening the cheatsheet", async ({ page }) => {
    if (drill) await page.setViewportSize({ width: 1024, height: 768 });
    const csrf = await page.request.get("/api/csrf");
    const created = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId, mode: "practice", assistLevel: "L2" },
    });
    expect(created.status()).toBe(201);
    const id: string = (await created.json()).session.id;
    await page.goto((drill ? "/drills/" : "/coding/") + id);
    const url = page.url();
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.evaluate(({ id, cardId, drill, queueKey, next }) => {
      localStorage.setItem(queueKey, JSON.stringify({
        day: new Date().toDateString(), activeSessionId: id, activeStepId: "first",
        steps: [
          { id: "first", cardId, cardType: drill ? "syntax_drill" : "leetcode", cardTitle: "Current", estimatedMinutes: 10 },
          next,
        ],
      }));
    }, { id, cardId, drill, queueKey, next });
    await button("Give Up / Reveal Solution").click();
    await button("Give Up & Reveal").click();
    await button("Complete without rating").click();
    await expect(page.getByText("1/2 done", { exact: true })).toBeVisible();
    if (drill) await page.locator(".locale-button").click();
    const draft = page.getByRole("textbox", { name: drill ? "个人笔记" : "Personal takeaway" });
    const scope = page.getByRole("combobox", { name: drill ? "关联技能" : "Associate takeaway with skill" });
    const text = drill ? "留意切片边界" : "Handle equal numbers";
    await draft.fill(text);
    await scope.selectOption("");

    const launches: Route[] = [];
    await page.route("**/api/sessions", route => { launches.push(route); });
    const start = page.getByRole("button", { name: drill ? /计划下一题/ : /Next in Daily Plan/ });
    if (drill) await start.press("Enter");
    else await start.click();
    await expect.poll(() => launches.length).toBe(1);
    await expect(start).toBeDisabled();
    const first = launches[0]!;
    const response = await first.fetch();
    expect(response.ok()).toBe(true);
    const nextId: string = (await response.json()).session.id;
    const originKey = "bagu.origin.v1." + nextId;
    await page.evaluate(key => sessionStorage.setItem(key, "/review"), originKey);
    const state = () => page.evaluate(({ queueKey, originKey }) => ({
      origin: sessionStorage.getItem(originKey),
      queue: JSON.parse(localStorage.getItem(queueKey)!),
    }), { queueKey, originKey });
    const before = await state();
    expect(before.queue).toMatchObject({ lastConsumedSessionId: id, activeSessionId: null, steps: [next] });
    const open = button(drill ? "速查表" : "Cheatsheet");
    const close = button("Close cheatsheet drawer");
    await open.hover();
    await open.click();
    await expect(close).toBeVisible();
    await expect(start).toBeHidden();
    await open.blur();
    await page.keyboard.press("Enter");
    // Exercise a response arriving while hidden and another after the same pane reappears.
    if (drill) await close.press("Enter");
    const finished = page.waitForEvent("requestfinished", request => request === first.request());
    await first.fulfill({ response });
    await finished;
    await page.getByRole("navigation").hover();
    expect(await state()).toEqual(before);
    await expect(page).toHaveURL(url);
    if (!drill) await close.click();
    await expect(start).toBeEnabled();
    await expect(draft).toHaveValue(text);
    await expect(scope).toHaveValue("");
    expect(await state()).toEqual(before);
    expect(launches).toHaveLength(1);

    await start.press("Enter");
    await expect.poll(() => launches.length).toBe(2);
    expect(launches[1]!.request().postDataJSON()).toEqual({ cardId: next.cardId, mode: "practice", reuseDraft: true });
    await launches[1]!.continue();
    await expect(page).toHaveURL("/coding/" + nextId);
    await expect(page.locator(".cm-content")).toBeVisible();
    expect(await state()).toEqual({
      origin: "/", queue: { ...before.queue, activeSessionId: nextId, activeStepId: "second", lastConsumedSessionId: null },
    });
  });
}
