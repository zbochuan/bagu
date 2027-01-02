import { expect, test, type Page, type Route } from "@playwright/test";

const card = { id: "bagu.flash_attention", title: "Attention cost", type: "bagu", skillIds: ["attention"] };
const item = { id: "targeted", cardId: card.id, targetType: "skill_task", prompt: "Explain memory use." };
const gap = {
  id: "gap", title: "Review memory use", skillId: "attention", status: "proposed",
  lastSeenAt: "2026-12-01T12:00:00Z", evidenceCount: 1, distinctAttemptCount: 1,
};
const session = {
  id: "weakness-check", cardId: card.id, stage: "PROMPT", strictness: "standard", mode: "practice",
  draftAnswer: "", draftCode: "", assistLevel: "L2", elapsedSeconds: 0, version: 1,
};
const enrollment = { createdReviewItem: item };
const origin = (page: Page) => page.evaluate(() => sessionStorage.getItem("bagu.origin.v1.weakness-check"));

async function beginCheck(page: Page, today: boolean) {
  const writes: Route[] = [];
  await page.route("**/api/command-center*", route => route.fulfill({ json: {
    dailyPlan: { budgetMinutes: 30, totalEstimatedMinutes: 0, tasks: [] },
    stats: { totalCards: 1, dueCount: 0, activeWeaknesses: 1 },
    activity: [], tracks: [], dueQueue: [], recentSessions: [], weaknesses: [gap], privacyPolicy: "local_only",
  } }));
  await page.route("**/api/history", route => route.fulfill({ json: {
    sessions: [], weaknesses: [gap], transferMetric: { assessedCount: 0, confirmedCount: 0 },
    cram: { generatedAt: gap.lastSeenAt, takeaways: [], weakCriteria: [], hardCards: [], syntaxLookups: [] },
  } }));
  await page.route("**/api/weaknesses/gap", route => { writes.push(route); });
  await page.route("**/api/sessions", route => { writes.push(route); });
  await page.route("**/api/sessions/weakness-check", route => route.fulfill({ json: {
    card, session, messages: [], assessments: [], cheatsheets: [],
    snapshot: { payload: { ...card, difficulty: "easy", prompt_markdown: item.prompt, cheatsheet_refs: [] } },
  } }));
  await page.route("**/api/sessions/weakness-check/checkpoint", route => route.fulfill({ json: { session } }));
  if (today) await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto(today ? "/" : "/review");
  if (today) {
    await page.locator(".locale-button").click();
    await page.getByText("薄弱项与练习记录").click();
  }
  const launch = page.getByRole("button", { name: today ? "确认并练习" : /Confirm & practice/ });
  await launch.hover();
  if (today) await launch.press("Enter");
  else await launch.click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]!.request().postDataJSON()).toEqual({ action: "create_review_item" });
  await expect(launch).toBeDisabled();
  const enroll = async () => {
    await writes[0]!.fulfill({ json: enrollment });
    await expect.poll(() => writes.length).toBe(2);
    expect(writes[1]!.request().postDataJSON()).toMatchObject({
      cardId: card.id, reviewItemId: item.id, mode: "practice",
    });
  };
  return { writes, enroll };
}

for (const stage of ["enrollment", "session"]) {
  test("Cram Mode retires the pending " + stage + " and Overview allows a fresh launch", async ({ page }) => {
    const { writes, enroll } = await beginCheck(page, false);
    if (stage === "session") await enroll();
    const delayed = writes.at(-1)!;
    const cram = page.getByRole("button", { name: "Cram Mode" });
    await cram.click();
    const finished = page.waitForEvent("requestfinished", request => request === delayed.request());
    await delayed.fulfill({ json: stage === "enrollment" ? enrollment : { session, card } });
    await finished;
    await page.getByPlaceholder("Filter cards, skills, notes...").hover();
    expect(writes).toHaveLength(stage === "enrollment" ? 1 : 2);
    expect(await origin(page)).toBeNull();
    await expect(cram).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Overview" }).click();
    const previous = writes.length;
    await page.getByRole("button", { name: /Confirm & practice/ }).click();
    await expect.poll(() => writes.length).toBe(previous + 1);
    await writes[previous]!.fulfill({ json: enrollment });
    await expect.poll(() => writes.length).toBe(previous + 2);
    await writes[previous + 1]!.fulfill({ status: 201, json: { session, card } });
    await expect(page).toHaveURL(/\/bagu\/weakness-check$/);
    expect(await origin(page)).toBe("/review");
  });
}

for (const today of [false, true]) {
  const source = today ? "Today" : "Review";
  for (const stage of ["enrollment", "session"]) {
    test(source + " stops a targeted launch after leaving during " + stage, async ({ page }) => {
      const { writes, enroll } = await beginCheck(page, today);
      if (stage === "session") await enroll();
      const delayed = writes.at(-1)!;
      await page.keyboard.press("g");
      await page.keyboard.press("l");
      await expect(page.locator(".question").first()).toBeVisible();
      const finished = page.waitForEvent("requestfinished", request => request === delayed.request());
      await delayed.fulfill({ json: stage === "enrollment" ? enrollment : { session, card } });
      await finished;
      await page.getByRole("navigation").hover();
      expect(writes).toHaveLength(stage === "enrollment" ? 1 : 2);
      expect(await origin(page)).toBeNull();
      await expect(page).toHaveURL(/\/library$/);
    });
  }

  test(source + " launches the chosen review once and returns to its source", async ({ page }) => {
    const { writes, enroll } = await beginCheck(page, today);
    await enroll();
    await writes[1]!.fulfill({ status: 201, json: { session, card } });
    await expect(page).toHaveURL(/\/bagu\/weakness-check$/);
    expect(await origin(page)).toBe(today ? "/" : "/review");
    await page.getByRole("link", { name: today ? "返回今日" : "Back to Review" }).click();
    await expect(page).toHaveURL(today ? "/" : "/review");
    expect(writes).toHaveLength(2);
  });
}
