import { expect, test, type Page, type Route } from "@playwright/test";

const gap = { title: "Memory use", skillId: "attention", prompt: "Explain memory use." };
const item = { id: "review-item", cardId: "bagu.flash_attention" };
const enrollment = { createdReviewItem: item };
const target = { id: item.cardId, title: "Memory use", type: "bagu", skillIds: [gap.skillId] };
const started = { session: { id: "follow-up", cardId: item.cardId }, card: target };
const originKey = "bagu.origin.v1.follow-up";
const origin = (page: Page) => page.evaluate(key => sessionStorage.getItem(key), originKey);

async function openDebrief(page: Page, proposal: boolean, theory: boolean) {
  if (proposal) await page.setViewportSize({ width: 1024, height: 768 });
  const card = {
    id: theory ? item.cardId : "algo.two_sum", title: "Practice", type: theory ? "bagu" : "leetcode",
    skillIds: [gap.skillId],
  };
  const session = {
    id: "finished", stage: "COMPLETED", cardId: card.id, mode: "practice", strictness: "standard",
    assistLevel: "L2", draftAnswer: "", draftCode: "", elapsedSeconds: 30, version: 2,
  };
  const detail = {
    card, session, messages: [], assessments: [], observations: [], cheatsheets: [], drillMatches: {},
    snapshot: { payload: { ...card, difficulty: "easy", prompt_markdown: gap.prompt,
      fixtures: [], rubric: [], cheatsheet_refs: [], time_budget_min: 5 } },
    weaknesses: proposal ? [] : [{ ...gap, id: "gap", status: "proposed", evidenceCount: 1 }],
    debrief: { sessionId: session.id, evaluatorType: "static", assessments: [], warnings: [],
      interviewFeedback: {}, proposedWeaknesses: proposal ? [gap] : [] },
  };
  const writes: Route[] = [];
  await page.route("**/api/sessions/finished", route => route.fulfill({ json: detail }));
  await page.route("**/api/weaknesses/*", route => { writes.push(route); });
  await page.route("**/api/sessions", route => { writes.push(route); });
  await page.route("**/api/sessions/follow-up", route => route.fulfill({ json: {
    ...detail, card: target, session: { ...session, ...started.session, stage: "PROMPT" }, debrief: null,
    snapshot: { payload: { ...detail.snapshot.payload, ...target } },
  } }));
  await page.goto((theory ? "/bagu/" : "/coding/") + session.id);
  if (proposal) await page.locator(".locale-button").click();
  await page.evaluate(key => sessionStorage.setItem(key, "/"), originKey);
  const launch = page.getByRole("button", { name: "Confirm & practice →", exact: true });
  const begin = async () => {
    const index = writes.length;
    await launch.hover();
    if (proposal) await launch.press("Enter");
    else await launch.click();
    await expect.poll(() => writes.length).toBe(index + 1);
    const request = writes[index]!.request();
    expect(new URL(request.url()).pathname).toBe("/api/weaknesses/" + (proposal ? "enroll" : "gap"));
    expect(request.postDataJSON()).toMatchObject(proposal
      ? { ...gap, sessionId: session.id } : { action: "create_review_item" });
    await expect(launch).toBeDisabled();
    return writes[index]!;
  };
  const enroll = async (request: Route) => {
    const index = writes.length;
    await request.fulfill({ json: enrollment });
    await expect.poll(() => writes.length).toBe(index + 1);
    expect(writes[index]!.request().postDataJSON()).toMatchObject({
      cardId: item.cardId, reviewItemId: item.id, mode: "practice",
    });
    return writes[index]!;
  };
  const finish = async (request: Route) => {
    await request.fulfill({ status: 201, json: started });
    await expect(page).toHaveURL(/\/bagu\/follow-up$/);
    await expect(page.getByRole("link", { name: proposal ? "返回复盘" : "Back to Review" }))
      .toHaveAttribute("href", "/review");
    expect(await origin(page)).toBe("/review");
  };
  return { launch, writes, begin, enroll, finish };
}

async function releaseLate(page: Page, request: Route, writes: Route[]) {
  const before = writes.length;
  const done = page.waitForEvent("requestfinished", req => req === request.request());
  await request.fulfill({ json: request.request().url().endsWith("/sessions") ? started : enrollment });
  await done;
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(writes).toHaveLength(before);
  expect(await origin(page)).toBe("/");
}

for (const proposal of [false, true]) {
  const kind = proposal ? "new proposal" : "existing weakness";
  for (const stage of ["enrollment", "session"]) {
    test(kind + " cannot interrupt Library after leaving the debrief during " + stage, async ({ page }) => {
      const { begin, enroll, writes } = await openDebrief(page, proposal, true);
      const first = await begin();
      const delayed = stage === "session" ? await enroll(first) : first;
      await page.keyboard.press("g");
      await page.keyboard.press("l");
      await expect(page.locator(".question").first()).toBeVisible();
      await releaseLate(page, delayed, writes);
      await expect(page).toHaveURL(/\/library$/);
    });
  }

  test(kind + " can retry a failed follow-up in the same debrief", async ({ page }) => {
    const { begin, enroll, launch, finish, writes } = await openDebrief(page, proposal, false);
    const first = await begin();
    const failure = proposal ? first : await enroll(first);
    await failure.fulfill({ status: 503, json: { error: "Follow-up temporarily unavailable" } });
    await expect(page.getByText("Follow-up temporarily unavailable")).toBeVisible();
    await expect(launch).toBeEnabled();
    expect(await origin(page)).toBe("/");
    await finish(await enroll(await begin()));
    expect(writes).toHaveLength(proposal ? 3 : 4);
  });
}

for (const panel of ["Examiner", "Checklist Diff"]) {
  test(panel + " retires the old follow-up even after reopening the debrief", async ({ page }) => {
    const proposal = panel === "Examiner";
    const { launch, writes, begin, enroll, finish } = await openDebrief(page, proposal, panel === "Checklist Diff");
    const draft = page.getByRole("textbox", { name: "个人笔记" });
    if (panel === "Examiner") await draft.fill("Keep this reminder");
    const first = await begin();
    const delayed = proposal ? await enroll(first) : first;
    const hide = page.getByRole("button", { name: proposal ? "考官" : panel, exact: true });
    await hide.click();
    await expect(launch).toBeHidden();
    if (panel === "Examiner") await page.getByRole("button", { name: "复盘", exact: true }).click();
    else await hide.click();
    if (panel === "Examiner") await expect(draft).toHaveValue("Keep this reminder");
    await expect(launch).toBeEnabled();
    const retry = await begin();
    await releaseLate(page, delayed, writes);
    await expect(launch).toBeDisabled();
    await finish(await enroll(retry));
  });
}

test("switching panels keeps an explicit queue-only action and does not start practice", async ({ page }) => {
  const { writes, launch } = await openDebrief(page, false, false);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const queue = button("Confirm & queue");
  await queue.click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]!.request().postDataJSON()).toEqual({ action: "create_review_item" });
  await button("Examiner").click();
  await button("Debrief").click();
  await expect(queue).toBeDisabled();
  await expect(launch).toBeDisabled();
  await writes[0]!.fulfill({ json: enrollment });
  await expect(page.getByText("Queued", { exact: true })).toBeVisible();
  await expect(queue).toBeHidden();
  await expect(launch).toBeEnabled();
  expect(writes).toHaveLength(1);
  expect(await origin(page)).toBe("/");
});
