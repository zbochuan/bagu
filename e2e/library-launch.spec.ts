import { expect, test, type Page, type Route } from "@playwright/test";

const sessions = "**/api/sessions";
const source = "/library?tab=ai-coding";

async function openPicker(page: Page) {
  // Keep Start available even if another test left a draft for the same card.
  await page.route("**/api/cards?type=ai_coding", async route => {
    const cards = await (await route.fetch()).json();
    await route.fulfill({ json: { ...cards, activeDraftsByCardId: {} } });
  }, { times: 1 });
  await page.goto(source);
  return page.locator('[id="question-softmax.stable"] .launch');
}

for (const success of [true, false]) {
  test(`leaving the Library category ignores a late launch ${success ? "success" : "failure"}`, async ({ page }) => {
    const launches: Route[] = [];
    await page.route(sessions, route => { launches.push(route); });
    if (!success) await page.setViewportSize({ width: 1024, height: 768 });
    const start = await openPicker(page);
    if (success) await start.click();
    else {
      await page.locator(".locale-button").click();
      await expect(start).toHaveText("开始");
      await start.press("Enter");
    }
    await expect.poll(() => launches.length).toBe(1);
    expect(launches[0]!.request().postDataJSON().cardId).toBe("softmax.stable");

    await page.getByRole("button", { name: success ? "Theory" : /Algorithms/ }).click();
    const target = success ? "/library?tab=theory" : "/library?tab=algorithms";
    await expect(page).toHaveURL(target);
    const current = success ? page.locator('[id="question-bagu.transformer_kv_cache"] .launch')
      : page.locator(".question .launch").nth(60);
    await current.focus();
    await expect(current).toBeInViewport();
    const y = await page.evaluate(() => window.scrollY);
    if (!success) expect(y).toBeGreaterThan(500);
    await page.evaluate(() => {
      sessionStorage.setItem("bagu.origin.v1.late", "/review");
      sessionStorage.setItem("bagu.library.v1.ai-coding.focus", "previous-card");
    });

    const finished = page.waitForEvent("requestfinished", req => req === launches[0]!.request());
    await launches[0]!.fulfill(success
      ? { status: 201, json: { session: { id: "late" } } }
      : { status: 503, json: { error: "Late launch failed" } });
    await finished;
    await page.evaluate(() => new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await page.evaluate(() => ({
      origin: sessionStorage.getItem("bagu.origin.v1.late"),
      focus: sessionStorage.getItem("bagu.library.v1.ai-coding.focus"),
      scroll: window.scrollY,
    }))).toEqual({ origin: "/review", focus: "previous-card", scroll: y });
    await expect(page).toHaveURL(target);
    await expect(current).toBeFocused();
    await expect(page.getByText("Late launch failed")).toBeHidden();
    expect(launches).toHaveLength(1);
  });
}

test("a failed launch in the current category can retry and return to its draft", async ({ page }) => {
  await page.route(sessions, route => route.fulfill({ status: 503, json: { error: "Try again" } }), { times: 1 });
  const start = await openPicker(page);
  await start.press("Enter");
  await expect(page.locator(".library").getByRole("alert")).toHaveText("Try again");
  await expect(start).toBeEnabled();
  const response = page.waitForResponse(sessions);
  await start.click();
  const { session } = await (await response).json();
  try {
    await expect(page).toHaveURL("/coding/" + session.id);
    const back = page.getByRole("link", { name: "Back to Library" });
    await expect(back).toHaveAttribute("href", source);
    await back.click();
    await expect(page).toHaveURL(source);
    await expect(start).toBeFocused();
    await expect(start).toHaveAttribute("href", "/coding/" + session.id);
  } finally {
    const csrf = await page.request.get("/api/csrf");
    const discarded = await page.request.post("/api/sessions/" + session.id + "/discard", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: {},
    });
    expect(discarded.ok()).toBeTruthy();
  }
});
