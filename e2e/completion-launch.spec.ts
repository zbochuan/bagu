import { expect, test, type Page, type Route } from "@playwright/test";

const queueKey = "bagu.daily_plan.active_queue.v2";
const next = { id: "algo.two_sum", title: "Two Sum", type: "leetcode" };
const started = { status: 201, json: { session: { id: "reused" }, card: next } };
const enrolled = { json: { createdReviewItem: { id: "targeted", cardId: next.id } } };
type Action = "plan" | "due" | "secondary" | "drill";

function storage(page: Page) {
  return page.evaluate(key => ({
    origin: sessionStorage.getItem("bagu.origin.v1.reused"),
    queue: JSON.parse(localStorage.getItem(key) ?? "null"),
  }), queueKey);
}

async function openCompletion(page: Page, action: Action, zh = false) {
  const card = { id: "bagu.flash_attention", title: "Attention", type: "bagu", skillIds: ["attention"] };
  const writes: Route[] = [];
  await page.route("**/api/sessions/finished", route => route.fulfill({ json: {
    card, messages: [], assessments: [], cheatsheets: [], debrief: null,
    snapshot: { payload: { ...card, difficulty: "easy", prompt_markdown: "Explain attention.", cheatsheet_refs: [], rubric: [] } },
    session: {
      id: "finished", cardId: card.id, stage: "COMPLETED", strictness: "standard", mode: "practice",
      draftAnswer: "", draftCode: "", assistLevel: "L2", elapsedSeconds: 90, version: 2,
    },
    completionSummary: {
      nextScheduledDays: null,
      nextDue: { cardId: next.id, cardType: next.type, cardTitle: next.title, targetType: "card", reviewItemId: "due" },
    },
    weaknesses: action === "drill" ? [{
      id: "gap", title: "Memory use", skillId: "attention", status: "proposed", evidenceCount: 1,
    }] : [],
  } }));
  await page.route("**/api/weaknesses/gap", route => { writes.push(route); });
  await page.route("**/api/sessions", route => { writes.push(route); });
  await page.addInitScript(({ key, action, next }) => {
    sessionStorage.setItem("bagu.origin.v1.reused", "/library?tab=algorithms");
    sessionStorage.setItem("bagu.origin.v1.finished", action === "due" ? "/review" : "/");
    if (action === "plan") localStorage.setItem(key, JSON.stringify({
      day: new Date().toDateString(), completed: [], activeSessionId: "finished", activeStepId: "first",
      steps: [
        { id: "first", cardId: "bagu.flash_attention", cardTitle: "Attention", cardType: "bagu", estimatedMinutes: 10 },
        { id: "second", cardId: next.id, cardTitle: next.title, cardType: next.type, estimatedMinutes: 15 },
      ],
    }));
  }, { key: queueKey, action, next });
  if (zh) await page.setViewportSize({ width: 1024, height: 850 });
  await page.goto("/bagu/finished");
  if (zh) await page.locator(".locale-button").click();
  const name = {
    plan: zh ? /计划下一题/ : /Next in Daily Plan/,
    due: /Next Due Card ↵/,
    secondary: /^复习下一题$/,
    drill: zh ? /^确认并练习$/ : /^Confirm & practice$/,
  }[action];
  const button = page.getByRole("button", { name });
  await button.hover();
  await expect(button).toBeInViewport();
  if (action === "due") await page.keyboard.press("Enter");
  else await button.click();
  await expect.poll(() => writes.length).toBe(1);
  await expect(button).toBeDisabled();
  await page.keyboard.press("Enter");
  expect(writes[0]!.request().postDataJSON()).toEqual(action === "drill" ? { action: "create_review_item" } : {
    cardId: next.id, mode: "practice", reuseDraft: true, ...(action === "plan" ? {} : { reviewItemId: "due" }),
  });
  async function enroll() {
    await writes[0]!.fulfill(enrolled);
    await expect.poll(() => writes.length).toBe(2);
    expect(writes[1]!.request().postDataJSON()).toMatchObject({ reviewItemId: "targeted", cardId: next.id });
  }
  return { writes, button, enroll };
}

for (const action of ["plan", "due", "secondary", "drill", "enrollment"] as const) {
  test("leaving completion ignores a late " + action + " response", async ({ page }) => {
    const { writes, enroll } = await openCompletion(page, action === "enrollment" ? "drill" : action,
      action === "secondary" || action === "enrollment");
    if (action === "drill") await enroll();
    const delayed = writes.at(-1)!;
    if (action === "secondary") {
      await page.getByRole("link", { name: "返回今日" }).last().click();
      await expect(page.locator(".feature")).toBeVisible();
    } else {
      await page.keyboard.press("g");
      await page.keyboard.press("l");
      await expect(page.locator(".question").first()).toBeVisible();
    }
    const before = await storage(page);
    if (action === "plan") expect(before.queue).toMatchObject({ lastConsumedSessionId: "finished", activeSessionId: null });
    const finished = page.waitForEvent("requestfinished", request => request === delayed.request());
    await delayed.fulfill(action === "enrollment" ? enrolled : started);
    await finished;
    await page.getByRole("navigation").hover();
    expect(await storage(page)).toEqual(before);
    expect(writes).toHaveLength(action === "drill" ? 2 : 1);
    await expect(page).toHaveURL(action === "secondary" ? "/" : "/library");
  });
}

for (const action of ["due", "secondary", "drill"] as const) {
  test("staying on completion starts one " + action + " session with its return link", async ({ page }) => {
    const { writes, enroll } = await openCompletion(page, action, action === "secondary");
    if (action === "drill") await enroll();
    await writes.at(-1)!.fulfill(started);
    await expect(page).toHaveURL("/coding/reused");
    expect(await storage(page)).toEqual({ origin: action === "drill" ? "/" : "/review", queue: null });
    expect(writes).toHaveLength(action === "drill" ? 2 : 1);
  });
}

test("a failed next step allows a single retry and binds the plan on success", async ({ page }) => {
  const { button, writes } = await openCompletion(page, "plan", true);
  await writes[0]!.fulfill({ status: 503, json: { error: "Temporarily unavailable" } });
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Temporarily unavailable");
  expect((await storage(page)).queue.activeSessionId).toBeNull();
  await button.press("Enter");
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1]!.request().postDataJSON()).toEqual(writes[0]!.request().postDataJSON());
  await writes[1]!.fulfill(started);
  await expect(page).toHaveURL("/coding/reused");
  expect(await storage(page)).toEqual({
    origin: "/", queue: expect.objectContaining({ activeSessionId: "reused", activeStepId: "second" }),
  });
  expect(writes).toHaveLength(2);
});
