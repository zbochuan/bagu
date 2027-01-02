import { expect, test } from "@playwright/test";

const cases = [
  { cardId: "pycourse.02_lists_slicing", cardType: "syntax_drill", mode: "practice", zh: false, text: "Check the slice boundaries" },
  { cardId: "algo.two_sum", cardType: "leetcode", mode: "practice", zh: true, text: "先查找，再插入" },
  { cardId: "bagu.flash_attention", cardType: "bagu", mode: "practice", zh: false, text: "Distinguish bandwidth from FLOPs" },
  { cardId: "bagu.flash_attention", cardType: "bagu", mode: "learning", zh: true, text: "解释分块后如何更新行最大值" },
];

for (const { cardId, cardType, mode, zh, text } of cases) {
  const theory = cardType === "bagu";
  const route = theory ? "/bagu/" : cardType === "syntax_drill" ? "/drills/" : "/coding/";
  const action = theory ? "Checklist Diff toggles" : "Examiner visits";
  test(`${cardId} ${mode} keeps a completed debrief draft across ${action}`, async ({ page }) => {
    if (!zh) await page.setViewportSize({ width: 1024, height: 768 });
    const csrf = await page.request.get("/api/csrf");
    const created = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId, mode },
    });
    expect(created.status()).toBe(201);
    const sessionId: string = (await created.json()).session.id;
    await page.goto(route + sessionId);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    if (theory) {
      await button(mode === "learning" ? "Checklist Diff" : "End & Reveal Checklist").click();
    } else {
      await button("Give Up / Reveal Solution").click();
      await button("Give Up & Reveal").click();
    }
    // Give the completion card a real Enter target so a hidden shortcut would launch it.
    const key = "bagu.daily_plan.active_queue.v2";
    await page.evaluate(({ key, sessionId, cardId, cardType }) => {
      localStorage.setItem(key, JSON.stringify({
        day: new Date().toDateString(), activeStepId: "current", activeSessionId: sessionId,
        steps: [
          { id: "current", cardId, cardType, cardTitle: "Current", estimatedMinutes: 10 },
          { id: "next", cardId: "softmax.stable", cardType: "ai_coding", cardTitle: "Next", estimatedMinutes: 15 },
        ],
      }));
    }, { key, sessionId, cardId, cardType });
    await button(mode === "learning" ? "Finish Session" : "Complete without rating").click();
    if (mode === "practice") await expect(page.getByText(/Saved final rating: SKIPPED/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Next in Daily Plan/ })).toBeVisible();
    if (zh) await page.locator(".locale-button").click();
    const queue = () => page.evaluate(key => localStorage.getItem(key), key);
    const completed = await queue();
    const url = page.url();
    const writes: { path: string; body: unknown }[] = [];
    page.on("request", request => {
      if (request.method() === "POST") writes.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() });
    });
    const draft = page.getByRole("textbox", { name: zh ? "个人笔记" : "Personal takeaway" });
    const skill = page.getByRole("combobox", { name: zh ? "关联技能" : "Associate takeaway with skill" });
    await draft.fill(text);
    const oldSkill = await skill.inputValue();
    const otherSkill = skill.locator('option:not(:checked):not([value=""])').first();
    const skillId = zh ? await otherSkill.evaluate((option: HTMLOptionElement) => option.value) : "";
    expect(skillId).not.toBe(oldSkill);
    await skill.selectOption(skillId);
    const checklist = button(zh ? "清单核对" : "Checklist Diff");
    const hide = theory ? checklist : button(zh ? "考官" : "Examiner");
    const show = theory ? checklist : button(zh ? "复盘" : "Debrief");
    await hide.hover();
    await hide.click();
    await expect(draft).toBeHidden();
    await expect(page.getByRole("button", { name: zh ? /计划下一题/ : /Next in Daily Plan/ })).toBeHidden();
    await hide.blur();
    await page.keyboard.press("Enter");
    await show.press("Enter");
    await expect(show).toBeFocused();
    await expect(page.getByRole("button", { name: zh ? /计划下一题/ : /Next in Daily Plan/ })).toBeVisible();
    await expect(draft).toHaveValue(text);
    await expect(skill).toHaveValue(skillId);
    await expect(page).toHaveURL(url);
    expect(writes).toEqual([]);
    if (!zh) await button("Save").click();
    else await draft.press("Enter");
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect(draft).toHaveValue("");
    expect(writes).toEqual([{ path: "/api/takeaways", body: { cardId, sessionId, skillId: skillId || null, note: text } }]);
    expect(await queue()).toBe(completed);
    const detail = await page.request.get("/api/sessions/" + sessionId);
    expect((await detail.json()).session).toMatchObject({ stage: "COMPLETED", userFinalRating: null });
  });
}
