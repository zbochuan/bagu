import { expect, test, type Page, type Route } from "@playwright/test";

const queueKey = "bagu.daily_plan.active_queue.v2";

async function sessions(page: Page) {
  const csrf = await page.request.get("/api/csrf");
  const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
  return async (path: string, data: object) => {
    const response = await page.request.post("/api/sessions" + path, { headers, data });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()).session;
  };
}

function state(page: Page, id: string) {
  return page.evaluate(({ id, queueKey }) => ({
    origin: sessionStorage.getItem("bagu.origin.v1." + id),
    queue: localStorage.getItem(queueKey),
  }), { id, queueKey });
}

async function release(page: Page, route: Route, result: Parameters<Route["fulfill"]>[0]) {
  const done = page.waitForEvent("requestfinished", request => request === route.request());
  await route.fulfill(result);
  await done;
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

for (const reopen of [false, true]) {
  test("a late Two Sum launch stays on " + (reopen ? "the reopened lesson" : "Today"), async ({ page }) => {
    await page.setViewportSize(reopen ? { width: 1440, height: 900 } : { width: 1024, height: 768 });
    const post = await sessions(page);
    const lesson = await post("", { cardId: "pycourse.04_dicts_lookup", mode: "learning", assistLevel: "L1" });
    await post("/" + lesson.id + "/complete", { expectedSessionVersion: lesson.version, rating: null });
    const draft = await post("", { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" });
    const draftCode = "# keep my work\ndef two_sum(nums, target):\n    pass";
    try {
      await post("/" + draft.id + "/checkpoint", { expectedVersion: draft.version, draftCode });
      const launches: Route[] = [];
      await page.route("**/api/sessions", route => { launches.push(route); });
      await page.goto("/");
      const latest = page.getByRole("link", { name: /Last session/ });
      await expect(latest).toHaveAttribute("href", "/drills/" + lesson.id);
      await latest.click();
      const next = page.getByRole("button", { name: /Try Two Sum independently/ });
      await next.hover();
      await next.press("Enter");
      await expect(next).toBeDisabled();
      await page.keyboard.press("Enter");
      await expect.poll(() => launches.length).toBe(1);
      const response = await launches[0]!.fetch();
      expect((await response.json()).session).toMatchObject({ id: draft.id, draftCode });
      const back = page.locator(".coding-bar").getByRole("link", { name: "Back to Today" });
      await back.click();
      await expect(latest).toHaveAttribute("href", "/drills/" + lesson.id);
      if (reopen) {
        await latest.press("Enter");
        await expect(next).toBeEnabled();
      }
      const current = reopen ? next : latest;
      await current.focus();
      await page.evaluate(id => sessionStorage.setItem("bagu.origin.v1." + id, "/review"), draft.id);
      const before = await state(page, draft.id);
      await release(page, launches[0]!, { response });
      expect(await state(page, draft.id)).toEqual(before);
      await expect(page).toHaveURL(reopen ? "/drills/" + lesson.id : "/");
      await expect(current).toBeFocused();
      expect(launches).toHaveLength(1);

      if (!reopen) await latest.click();
      await next.click();
      await expect.poll(() => launches.length).toBe(2);
      await launches[1]!.fulfill({ status: 503, json: { error: "Try again" } });
      await expect(page.locator(".problem-pane").getByRole("alert")).toHaveText("Try again");
      await next.press("Enter");
      await expect.poll(() => launches.length).toBe(3);
      expect(launches[2]!.request().postDataJSON()).toEqual(launches[0]!.request().postDataJSON());
      await launches[2]!.continue();
      await expect(page).toHaveURL("/coding/" + draft.id);
      await expect(page.locator(".cm-content").first()).toContainText("keep my work");
      await expect(back).toHaveAttribute("href", "/");
      await back.click();
      await expect(page).toHaveURL("/");
      expect(launches).toHaveLength(3);
      const original = await page.request.get("/api/sessions/" + lesson.id);
      expect((await original.json()).session).toMatchObject({ stage: "COMPLETED", mode: "learning" });
    } finally {
      await post("/" + draft.id + "/discard", {});
    }
  });
}

test("hiding the problem retires the variation launch without touching the plan", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const post = await sessions(page);
  const sum = await post("", { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" });
  const revealed = await post("/" + sum.id + "/give-up", { expectedVersion: sum.version });
  await post("/" + sum.id + "/complete", { expectedSessionVersion: revealed.version, rating: null });
  const cardId = "drill.python_count_pairs";
  const draft = await post("", { cardId, mode: "practice", assistLevel: "L2" });
  const bound = await post("", { cardId, mode: "practice", assistLevel: "L2" });
  const source = "/library?tab=algorithms";
  try {
    await page.goto(source);
    await page.evaluate(({ source, queueKey, cardId, id, boundId }) => {
      sessionStorage.setItem("bagu.origin.v1." + id, source);
      localStorage.setItem(queueKey, JSON.stringify({
        day: new Date().toDateString(), activeSessionId: boundId, activeStepId: cardId,
        steps: [{ id: cardId, cardId, cardTitle: "Count pairs", cardType: "syntax_drill", estimatedMinutes: 3 }],
      }));
    }, { source, queueKey, cardId, id: sum.id, boundId: bound.id });
    await page.goto("/coding/" + sum.id);
    await page.locator(".locale-button").click();
    const next = page.getByRole("button", { name: /换题练习/ });
    const hide = page.getByRole("button", { name: "收起题面" });
    const show = page.getByRole("button", { name: "显示题面" });
    const launches: Route[] = [];
    await page.route("**/api/sessions", route => { launches.push(route); });
    const before = await state(page, draft.id);
    await next.click();
    await expect.poll(() => launches.length).toBe(1);
    expect(launches[0]!.request().postDataJSON()).toMatchObject({
      cardId, mode: "practice", reuseDraft: "independent", excludedDraftId: bound.id,
    });
    const response = await launches[0]!.fetch();
    expect((await response.json()).session.id).toBe(draft.id);
    await hide.click();
    await expect(next).toBeHidden();
    await release(page, launches[0]!, { response });
    expect(await state(page, draft.id)).toEqual(before);
    await expect(page).toHaveURL("/coding/" + sum.id);
    await show.press("Enter");
    await expect(next).toBeEnabled();
    await next.press("Enter");
    await expect.poll(() => launches.length).toBe(2);
    await hide.click();
    await show.click();
    await expect(next).toBeEnabled();
    await next.press("Enter");
    await expect.poll(() => launches.length).toBe(3);
    await release(page, launches[1]!, { status: 503, json: { error: "Late error" } });
    await expect(next).toBeDisabled();
    await expect(page.getByText("Late error")).toHaveCount(0);
    expect(await state(page, draft.id)).toEqual(before);
    await launches[2]!.continue();
    await expect(page).toHaveURL("/drills/" + draft.id);
    expect(await state(page, draft.id)).toEqual({ ...before, origin: source });
    await page.locator(".coding-bar").getByRole("link", { name: "返回题库" }).click();
    await expect(page).toHaveURL(source);
    expect(launches).toHaveLength(3);
  } finally {
    for (const id of [draft.id, bound.id]) await post("/" + id + "/discard", {});
  }
});
