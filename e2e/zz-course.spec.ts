import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { parse } from "yaml";
import type { SessionDetailData } from "../src/components/lib/ui-types";

function card(file: string) {
  return parse(readFileSync("content/" + file + ".md", "utf8").split("---")[1]!);
}

async function post(page: Page, path: string, data: object) {
  const csrf = await (await page.request.get("/api/csrf")).json();
  const response = await page.request.post("/api/sessions" + path, {
    headers: { "x-bagu-csrf": csrf.csrfToken, origin: new URL(page.url()).origin },
    data,
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

async function launch(page: Page, button: Locator, keyboard = false): Promise<SessionDetailData> {
  const started = page.waitForResponse(r => r.url().endsWith("/api/sessions") && r.status() === 201);
  if (keyboard) await button.press("Enter");
  else await button.click();
  const result = await (await started).json();
  await expect(page).toHaveURL(new RegExp("/" + result.session.id + "$"));
  return result;
}

// Complete through the same APIs as the editor. Keep the assertions here focused
// on which session and materials the learner actually sees after each handoff.
async function complete(page: Page, id: string, file: string) {
  const source = card(file);
  const action = (name: string, data: object) => post(page, "/" + id + "/" + name, data);
  const run = await action("run", { code: source.solution_code });
  expect(run.runnerResult.verdict).toBe("AC");
  if (run.session.stage === "FOLLOW_UP") {
    const detail = await (await page.request.get("/api/sessions/" + id)).json();
    expect(detail.snapshot.payload.rubric).toEqual([]);
    await action("answer", {
      answer: "Look up only earlier positions. Each new position needs one expected constant-time lookup.",
      skipRemainingProbes: true,
    });
  }
  const grade = await action("evaluate", {
    preferManual: true,
    manualAssessments: source.rubric.map(({ id }: { id: string }) => ({ criterionId: id, verdict: "pass" })),
  });
  const done = await action("complete", { expectedSessionVersion: grade.session.version, rating: null });
  expect(done.session.stage).toBe("COMPLETED");
  await page.reload();
}

test("lesson 04 → existing Two Sum practice draft → runnable three-minute variation", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/library?tab=python-course");
  const draft = await post(page, "", { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" });
  await post(page, "/" + draft.session.id + "/checkpoint", {
    expectedVersion: draft.session.version,
    draftCode: "# keep my work\ndef two_sum(nums, target):\n    pass",
  });
  // A more recent revealed draft must never replace an independent attempt.
  const revealed = await post(page, "", { cardId: "algo.two_sum", mode: "practice" });
  await post(page, "/" + revealed.session.id + "/give-up", { expectedVersion: revealed.session.version });
  // The most recent clean draft already belongs to Today. The handoff should
  // keep it bound and reuse the older independent work instead.
  const bound = await post(page, "", { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" });
  const queueKey = "bagu.daily_plan.active_queue.v2";
  await page.evaluate(({ key, id }) => {
    localStorage.setItem(key, JSON.stringify({
      day: new Date().toDateString(), completed: [],
      activeSessionId: id, activeStepId: "algo.two_sum", lastConsumedSessionId: null,
      steps: [{ id: "algo.two_sum", cardId: "algo.two_sum", cardType: "leetcode",
        cardTitle: "Two Sum", estimatedMinutes: 12 }],
    }));
  }, { key: queueKey, id: bound.session.id });

  const row = page.locator('[id="question-pycourse.04_dicts_lookup"]');
  const lesson = await launch(page, row.getByRole("button", { name: "Start", exact: true }));
  expect(lesson.session).toMatchObject({ mode: "learning", assistLevel: "L1" });
  await expect(page.getByText("Walk through a pair", { exact: true })).toBeVisible();
  await complete(page, lesson.session.id, "syntax-drills/pycourse-04-dicts-lookup");

  const next = page.getByRole("button", { name: /Try Two Sum independently/ });
  await expect(next).toHaveCount(1);
  await page.route("**/api/sessions", route => route.fulfill({
    status: 503,
    json: { error: "Try opening the next exercise again." },
  }), { times: 1 });
  await next.click();
  await expect(page.getByText("Try opening the next exercise again.")).toBeVisible();
  const practice = await launch(page, next, true);
  expect(practice.session).toMatchObject({ id: draft.session.id, mode: "practice", assistLevel: "L2" });
  expect(practice.snapshot.payload.rubric).toEqual([]);
  await expect(page.locator(".cm-content").first()).toContainText("keep my work");
  await page.getByRole("button", { name: "Rubric", exact: true }).click();
  await expect(page.getByText(/Detailed criteria appear in the debrief/)).toBeVisible();
  await complete(page, practice.session.id, "leetcode/two-sum");
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).activeSessionId, queueKey))
    .toBe(bound.session.id);

  const variation = await launch(page, page.getByRole("button", { name: /Try a variation · Count pairs/ }));
  expect(variation.session).toMatchObject({ cardId: "drill.python_count_pairs", mode: "practice", assistLevel: "L2" });
  await expect(page).toHaveURL(/\/drills\//);
  await expect(page.getByTitle("Drill countdown")).toContainText(/03:00|02:5\d/);
  await expect(page.getByText("Count Pairs With a Target Sum", { exact: true }).first()).toBeVisible();
  await complete(page, variation.session.id, "syntax-drills/python-count-pairs");
  await expect(page.getByText("Track the number of matching positions", { exact: true }).first()).toBeVisible();
});

test("Python Practice keeps the task and example across reload, deferring worked steps", async ({ page }) => {
  await page.goto("/library?tab=python-course");
  await page.getByRole("button", { name: /^practice$/i }).click();
  const row = page.locator('[id="question-pycourse.11_heapq_bisect"]');
  const practice = await launch(page, row.getByRole("button", { name: "Start", exact: true }));
  expect(practice.session).toMatchObject({ mode: "practice", assistLevel: "L2" });
  expect(practice.session.draftCode).not.toMatch(/bisect|heapq/);
  expect(practice.snapshot.payload.rubric).toEqual([]);
  await page.reload();
  await expect(page.locator(".problem-pane")).toContainText("Example");
  await expect(page.locator(".problem-pane")).not.toContainText("Syntax Quick Reference");
  await expect(page.locator(".problem-pane")).not.toContainText("bisect_left");
});

test("viewing a worked solution in Learning records exposure without ending coding", async ({ page }) => {
  await page.goto("/library");
  const { session } = await post(page, "", { cardId: "algo.two_sum", mode: "learning" });
  await page.goto("/coding/" + session.id);
  const editor = page.locator(".cm-content").first();
  await editor.focus();
  await page.keyboard.insertText("# independent notes");
  await page.getByRole("button", { name: "Solution", exact: true }).click();
  await expect(page.getByText(/Reference Solution/)).toBeVisible();
  await page.getByRole("button", { name: "Problem", exact: true }).click();
  await page.getByRole("button", { name: "Solution", exact: true }).click();
  const detail = await (await page.request.get("/api/sessions/" + session.id)).json() as SessionDetailData;
  expect(detail.session).toMatchObject({ stage: "CODING", solutionExposed: true, endReason: null });
  expect(detail.session.draftCode).toContain("# independent notes");
  expect(detail.observations.filter(o => o.eventType === "solution_reveal")).toHaveLength(1);
});

test("Learning's Reveal Solution waits for a successful draft save and keeps coding open", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/library");
  const { session } = await post(page, "", { cardId: "algo.two_sum", mode: "learning" });
  const detail = async (): Promise<SessionDetailData> =>
    (await page.request.get("/api/sessions/" + session.id)).json();
  await page.goto("/coding/" + session.id);
  const editor = page.locator(".cm-content").first();
  const reveal = page.getByRole("button", { name: "Reveal Solution", exact: true });
  const reference = page.getByText("Reference Solution (revealed)", { exact: true });
  let saveBlocked = true;
  await page.route("**/checkpoint", route => saveBlocked
    ? route.fulfill({ status: 503, json: { error: "Checkpoint unavailable" } })
    : route.continue());
  await editor.focus();
  await page.keyboard.insertText("# unfinished approach");
  await reveal.click();
  await expect(page.getByText(/Checkpoint unavailable/)).toBeVisible();
  await expect(page.locator(".problem-pane")).not.toContainText("Reference Solution");
  await expect(editor).toContainText("# unfinished approach");
  expect((await detail()).session).toMatchObject({ stage: "CODING", solutionExposed: false, endReason: null });

  saveBlocked = false;
  await reveal.press("Enter");
  await expect(reference).toBeVisible();
  const saved = await detail();
  expect(saved.session).toMatchObject({ stage: "CODING", solutionExposed: true, endReason: null });
  expect(saved.session.draftCode).toContain("# unfinished approach");
  expect(saved.messages).toEqual([]);
  await page.reload();
  await expect(editor).toContainText("# unfinished approach");
  await page.getByRole("button", { name: "Solution", exact: true }).click();
  await expect(reference).toBeVisible();
  expect((await detail()).observations.filter(o => o.eventType === "solution_reveal")).toHaveLength(1);
});

test("Learning's Reveal Solution preserves an accepted run and unfinished follow-up", async ({ page }) => {
  await page.goto("/library");
  const { session } = await post(page, "", { cardId: "algo.two_sum", mode: "learning" });
  const run = await post(page, "/" + session.id + "/run", { code: card("leetcode/two-sum").solution_code });
  expect(run.session).toMatchObject({ stage: "FOLLOW_UP", endReason: "ac" });
  await page.evaluate(() => localStorage.setItem("bagu.locale", "zh"));
  await page.goto("/coding/" + session.id);
  await page.getByPlaceholder(/Answer follow-up/).fill("I would store the previous indices.");
  await page.getByRole("button", { name: "查看参考解", exact: true }).click();
  await expect(page.getByText(/Reference Solution/)).toBeVisible();
  const detail = await (await page.request.get("/api/sessions/" + session.id)).json() as SessionDetailData;
  expect(detail.session).toMatchObject({
    stage: "FOLLOW_UP", endReason: "ac", solutionExposed: true, draftAnswer: "I would store the previous indices.",
  });
  expect(detail.observations.filter(o => o.eventType === "solution_reveal")).toHaveLength(1);
});

test("Learning keeps real test and follow-up feedback without prompting for missing grades", async ({ page }) => {
  await page.goto("/library");
  const { session } = await post(page, "", { cardId: "algo.two_sum", mode: "learning", assistLevel: "L2" });
  const run = await post(page, "/" + session.id + "/run", { code: card("leetcode/two-sum").solution_code });
  expect(run.session).toMatchObject({ stage: "FOLLOW_UP", endReason: "ac" });
  await page.goto("/coding/" + session.id);
  await page.getByPlaceholder(/Answer follow-up/).fill("I would store previous indices for a single linear pass.");
  const pane = page.locator(".examiner-pane");
  await pane.getByRole("button", { name: "Debrief", exact: true }).click();
  await expect(pane).not.toContainText("Enter to finish");
  await pane.getByRole("button", { name: "Finish Session", exact: true }).click();
  await expect(pane.getByText("Session saved", { exact: true })).toBeVisible();
  await page.reload();
  const detail: SessionDetailData = await (await page.request.get("/api/sessions/" + session.id)).json();
  expect(detail.assessments).toContainEqual(expect.objectContaining({ criterionId: "correctness", verdict: "pass" }));
  expect(detail.assessments).toContainEqual(expect.objectContaining({ criterionId: "reasoning", verdict: "unassessed" }));
  await expect(pane).toContainText("Latest runner verdict: AC.");
  await expect(pane).toContainText("Structure check (1 turn)");
  await expect(pane).not.toContainText(/Pending manual verification|unassessed|before completing/i);
});

test("Practice's Reveal Solution opens guided review only after confirmation", async ({ page }) => {
  await page.goto("/library");
  const { session } = await post(page, "", { cardId: "algo.two_sum", mode: "practice" });
  const detail = async (): Promise<SessionDetailData> =>
    (await page.request.get("/api/sessions/" + session.id)).json();
  await page.goto("/coding/" + session.id);
  await page.getByRole("button", { name: "Give Up / Reveal Solution" }).click();
  const dialog = page.getByRole("dialog", { name: "Reveal reference solution?" });
  await expect(dialog).toBeVisible();
  expect((await detail()).session).toMatchObject({ stage: "CODING", solutionExposed: false, endReason: null });
  await dialog.getByRole("button", { name: "Give Up & Reveal" }).click();
  await expect(page.getByText(/Reference Solution \(revealed\)/)).toBeVisible();
  expect((await detail()).session).toMatchObject({
    stage: "GUIDED_REVIEW", solutionExposed: true, endReason: "gave_up",
  });
});

test("Study activity keeps the lesson 04 handoff through Two Sum and its variation", async ({ page }) => {
  await page.goto("/library?tab=python-course");
  const { session: lesson } = await post(page, "", {
    cardId: "pycourse.04_dicts_lookup", mode: "learning", assistLevel: "L1",
  });
  await post(page, "/" + lesson.id + "/complete", { expectedSessionVersion: lesson.version, rating: null });
  await page.goto("/");
  const latest = page.getByRole("link", { name: /Last session/ });
  await expect(latest).toHaveAttribute("href", "/drills/" + lesson.id);
  await latest.press("Enter");
  const back = page.locator(".coding-bar").getByRole("link", { name: "Back to Today" });
  await expect(back).toHaveAttribute("href", "/");
  const next = page.getByRole("button", { name: /Try Two Sum independently/ });
  await expect(next).toHaveCount(1);

  const { session: bound } = await post(page, "", { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" });
  const queueKey = "bagu.daily_plan.active_queue.v2";
  await page.evaluate(({ key, id }) => {
    localStorage.setItem(key, JSON.stringify({
      day: new Date().toDateString(), completed: [], activeSessionId: id, activeStepId: "algo.two_sum",
      steps: [{ id: "algo.two_sum", cardId: "algo.two_sum", cardType: "leetcode",
        cardTitle: "Two Sum", estimatedMinutes: 12 }],
    }));
  }, { key: queueKey, id: bound.id });
  const practice = await launch(page, next, true);
  expect(practice.session).toMatchObject({ cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" });
  expect(practice.session.id).not.toBe(bound.id);
  await expect(back).toHaveAttribute("href", "/");
  await complete(page, practice.session.id, "leetcode/two-sum");
  const variation = page.getByRole("button", { name: /Try a variation · Count pairs/ });
  await expect(variation).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).activeSessionId, queueKey)).toBe(bound.id);

  await back.click();
  await expect(page).toHaveURL("/");
  await page.getByRole("button", { name: "View activity log" }).click();
  await page.getByRole("dialog").locator(`[data-session-id="${practice.session.id}"]`).click();
  await expect(page).toHaveURL("/coding/" + practice.session.id);
  await expect(back).toHaveAttribute("href", "/");
  await expect(variation).toHaveCount(1);
  const drill = await launch(page, variation);
  expect(drill.session).toMatchObject({ cardId: "drill.python_count_pairs", mode: "practice", assistLevel: "L2" });
  await back.click();
  await expect(page).toHaveURL("/");
});

test("reopening a completed plan exercise keeps the plan's next step ahead of course practice", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/library");
  const { session } = await post(page, "", { cardId: "algo.two_sum", mode: "practice" });
  const revealed = await post(page, "/" + session.id + "/give-up", { expectedVersion: session.version });
  await post(page, "/" + session.id + "/complete", { expectedSessionVersion: revealed.session.version, rating: null });
  await page.goto("/");
  const latest = page.getByRole("link", { name: /Last session/ });
  await expect(latest).toHaveAttribute("href", "/coding/" + session.id);
  await page.evaluate(id => {
    localStorage.setItem("bagu.daily_plan.active_queue.v2", JSON.stringify({
      day: new Date().toDateString(), completed: [{ id: "algo.two_sum", estimatedMinutes: 12 }],
      lastConsumedSessionId: id, steps: [{ id: "softmax.stable", cardId: "softmax.stable",
        cardTitle: "Stable Softmax", cardType: "ai_coding", estimatedMinutes: 10 }],
    }));
  }, session.id);
  await latest.click();
  await expect(page.getByRole("button", { name: /Next in Daily Plan/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Try a variation · Count pairs/ })).toHaveCount(0);
});

for (const width of [1024, 1440]) {
  test(`Recent History keeps the saved lesson and Two Sum next actions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1024 ? 768 : 900 });
    await page.goto("/library");
    const { session: lesson } = await post(page, "", {
      cardId: "pycourse.04_dicts_lookup", mode: "learning", assistLevel: "L1",
    });
    await post(page, "/" + lesson.id + "/complete", { expectedSessionVersion: lesson.version, rating: null });
    const twoSum = { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" };
    const { session: independent } = await post(page, "", twoSum);
    const { session: bound } = await post(page, "", twoSum);
    const queueKey = "bagu.daily_plan.active_queue.v2";
    await page.evaluate(({ key, id }) => {
      localStorage.setItem(key, JSON.stringify({
        day: new Date().toDateString(), completed: [], activeSessionId: id, activeStepId: "algo.two_sum",
        steps: [{ id: "algo.two_sum", cardId: "algo.two_sum", cardType: "leetcode",
          cardTitle: "Two Sum", estimatedMinutes: 12 }],
      }));
    }, { key: queueKey, id: bound.id });
    const queue = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), queueKey);
    const keyboard = width === 1024;
    const activate = (item: Locator) => keyboard ? item.press("Enter") : item.click();
    const back = page.locator(".coding-bar").getByRole("link", { name: /Back to Today|返回今日/ });
    const writes: string[] = [];
    page.on("request", request => {
      if (request.method() === "POST" && request.url().includes("/api/sessions")) writes.push(request.url());
    });
    async function reopen(path: string) {
      await page.goto("/");
      const section = page.locator("details").filter({ hasText: "Recent History" });
      await activate(section.locator("summary"));
      const before = await queue();
      expect(before.activeSessionId).toBe(bound.id);
      const writeCount = writes.length;
      await activate(section.locator(`a[href="${path}"]`));
      await expect(page).toHaveURL(path);
      await expect(back).toHaveAttribute("href", "/");
      expect(await queue()).toEqual(before);
      expect(writes).toHaveLength(writeCount);
    }

    await reopen("/coding/" + independent.id);
    expect(await page.evaluate(id => sessionStorage.getItem("bagu.origin.v1." + id), independent.id)).toBe("/");

    const next = page.getByRole("button", { name: /Try Two Sum independently/ });
    await page.goto("/review");
    await activate(page.locator(`a[href="/drills/${lesson.id}"]`));
    await expect(page.locator(".coding-bar").getByRole("link", { name: "Back to Review" })).toHaveAttribute("href", "/review");
    await expect(next).toHaveCount(0);

    await reopen("/drills/" + lesson.id);
    await expect(next).toHaveCount(1);
    const practice = await launch(page, next, keyboard);
    expect(practice.session.id).toBe(independent.id);
    const revealed = await post(page, "/" + independent.id + "/give-up", { expectedVersion: practice.session.version });
    await post(page, "/" + independent.id + "/complete", { expectedSessionVersion: revealed.session.version, rating: null });

    await reopen("/coding/" + independent.id);
    await expect(page.getByRole("button", { name: /Try a variation · Count pairs/ })).toHaveCount(1);
    await page.locator(".locale-button").click();
    const drill = await launch(page, page.getByRole("button", { name: /换题练习 · 统计配对数/ }), keyboard);
    expect(drill.session).toMatchObject({ cardId: "drill.python_count_pairs", mode: "practice", assistLevel: "L2" });
    expect((await queue()).activeSessionId).toBe(bound.id);
    await activate(back);
    await expect(page).toHaveURL("/");
  });
}
