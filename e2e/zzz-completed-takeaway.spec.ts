import { expect, test } from "@playwright/test";

for (const drill of [true, false]) {
  const cardId = drill ? "pycourse.02_lists_slicing" : "algo.two_sum";
  test(cardId + " keeps a completed debrief draft across Examiner visits", async ({ page }) => {
    if (drill) await page.setViewportSize({ width: 1024, height: 768 });
    const csrf = await page.request.get("/api/csrf");
    const created = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId, mode: "practice" },
    });
    expect(created.status()).toBe(201);
    const sessionId: string = (await created.json()).session.id;
    await page.goto((drill ? "/drills/" : "/coding/") + sessionId);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("Give Up / Reveal Solution").click();
    await button("Give Up & Reveal").click();
    // Give the completion card a real Enter target so a hidden shortcut would launch it.
    const key = "bagu.daily_plan.active_queue.v2";
    await page.evaluate(({ key, sessionId, cardId, drill }) => {
      localStorage.setItem(key, JSON.stringify({
        day: new Date().toDateString(), activeStepId: "current", activeSessionId: sessionId,
        steps: [
          { id: "current", cardId, cardType: drill ? "syntax_drill" : "leetcode", cardTitle: "Current", estimatedMinutes: 10 },
          { id: "next", cardId: "softmax.stable", cardType: "ai_coding", cardTitle: "Next", estimatedMinutes: 15 },
        ],
      }));
    }, { key, sessionId, cardId, drill });
    await button("Complete without rating").click();
    await expect(page.getByText(/Saved final rating: SKIPPED/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Next in Daily Plan/ })).toBeVisible();
    if (!drill) await page.locator(".locale-button").click();
    const queue = () => page.evaluate(key => localStorage.getItem(key), key);
    const completed = await queue();
    const url = page.url();
    const writes: { path: string; body: unknown }[] = [];
    page.on("request", request => {
      if (request.method() === "POST") writes.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() });
    });
    const draft = page.getByRole("textbox", { name: drill ? "Personal takeaway" : "个人笔记" });
    const skill = page.getByRole("combobox", { name: drill ? "Associate takeaway with skill" : "关联技能" });
    const text = drill ? "Check the slice boundaries" : "先查找，再插入";
    await draft.fill(text);
    const oldSkill = await skill.inputValue();
    const skillId = drill ? "" : (oldSkill === "algo.hash" ? "python.dicts_lookup" : "algo.hash");
    expect(skillId).not.toBe(oldSkill);
    await skill.selectOption(skillId);
    const examiner = button(drill ? "Examiner" : "考官");
    const debrief = button(drill ? "Debrief" : "复盘");
    await examiner.hover();
    await examiner.click();
    await expect(draft).toBeHidden();
    await examiner.blur();
    await page.keyboard.press("Enter");
    await debrief.press("Enter");
    await expect(debrief).toBeFocused();
    await expect(page.getByRole("button", { name: drill ? /Next in Daily Plan/ : /计划下一题/ })).toBeVisible();
    await expect(draft).toHaveValue(text);
    await expect(skill).toHaveValue(skillId);
    await expect(page).toHaveURL(url);
    expect(writes).toEqual([]);
    if (drill) await button("Save").click();
    else await draft.press("Enter");
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect(draft).toHaveValue("");
    expect(writes).toEqual([{ path: "/api/takeaways", body: { cardId, sessionId, skillId: skillId || null, note: text } }]);
    expect(await queue()).toBe(completed);
    const detail = await page.request.get("/api/sessions/" + sessionId);
    expect((await detail.json()).session).toMatchObject({ stage: "COMPLETED", userFinalRating: null });
  });
}
