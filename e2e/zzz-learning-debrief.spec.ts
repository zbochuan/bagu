import { expect, test, type Page } from "@playwright/test";
import type { CommandCenterData } from "../src/components/lib/ui-types";

async function reviewSchedule(page: Page) {
  const backup = await page.request.get("/api/export");
  expect(backup.ok()).toBeTruthy();
  const { fsrsStates, fsrsReviewLogs, reviewItems } = await backup.json();
  const { dueQueue }: CommandCenterData = await (await page.request.get("/api/command-center")).json();
  return { fsrsStates, fsrsReviewLogs, reviewItems, due: dueQueue.map(entry => entry.reviewItem.id) };
}

for (const { width, height, zh } of [
  { width: 1024, height: 768, zh: true },
  { width: 1536, height: 900, zh: false },
]) {
  test(`Python 04 can finish directly from Learning debrief at ${width}px (${zh ? "zh" : "en"})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const cardId = "pycourse.04_dicts_lookup";
    const csrf = await page.request.get("/api/csrf");
    const created = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId, mode: "learning", assistLevel: "L1" },
    });
    expect(created.status()).toBe(201);
    const { session: { id } } = await created.json();
    const before = await reviewSchedule(page);
    const writes: string[] = [];
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (request.method() === "POST" && /\/(run|evaluate|complete)$/.test(path)) writes.push(path);
    });
    await page.goto("/drills/" + id);
    const pane = page.locator(".examiner-pane");
    await expect(pane).toBeVisible();
    if (zh) await page.locator(".locale-button").click();
    await pane.getByRole("button", { name: zh ? "复盘" : "Debrief", exact: true }).click();
    const finish = pane.getByRole("button", { name: zh ? "结束学习" : "Finish Session", exact: true });
    const prompt = pane.getByText(zh ? /无需评分，可直接结束学习/ : /Finish anytime without a rating/);
    const optional = pane.getByText(zh ? /评估可选。开始评估会结束本次作答/ : /Evaluation is optional.*ends your attempt/);
    const required = /FSRS|尚待核对|完成前请先|Not yet reviewed|before completing|unassessed|verify manually|Pending manual verification|review clarity against rubric|^REQ$/i;
    await expect(finish).toHaveCount(1);
    await expect(finish).toBeInViewport({ ratio: 1 });
    await expect(prompt).toBeInViewport();
    await expect(optional).toBeInViewport();
    await expect(pane.getByText(zh ? /不会改变复习间隔/ : /review interval unchanged/)).toBeInViewport();
    await expect(pane.getByText(required)).toHaveCount(0);
    await expect(page.locator("button.main-tool:visible, button.bg-accent:visible")).toHaveAccessibleName(
      zh ? "运行代码" : "Run Code",
    );
    expect(writes).toEqual([]);

    const endpoint = "/api/sessions/" + id + "/complete";
    const completion = page.waitForResponse(res => res.url().endsWith(endpoint));
    if (zh) await finish.press("Enter");
    else await finish.click();
    expect(await (await completion).json()).toMatchObject({
      session: { id, cardId, mode: "learning", stage: "COMPLETED", userFinalRating: null },
      reviewLog: null,
    });
    const saved = pane.getByText(zh ? "练习已保存" : "Session saved", { exact: true });
    await expect(saved).toBeVisible();
    await page.reload();
    await expect(saved).toBeVisible();
    await expect(finish).toHaveCount(0);
    await expect(prompt).toHaveCount(0);
    await expect(optional).toHaveCount(0);
    await expect(pane.getByText(required)).toHaveCount(0);
    expect(writes).toEqual([endpoint]);
    expect(await reviewSchedule(page)).toEqual(before);
  });
}
