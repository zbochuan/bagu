import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { parse } from "yaml";

async function start(page: Page, drill: boolean) {
  const csrf = await page.request.get("/api/csrf");
  const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
  const response = await page.request.post("/api/sessions", {
    headers, data: drill ? { cardId: "drill.python_count_pairs", mode: "learning" }
      : { cardId: "algo.two_sum", mode: "practice" },
  });
  expect(response.status()).toBe(201);
  const { session } = await response.json();
  await page.goto((drill ? "/drills/" : "/coding/") + session.id);
  return { headers, id: session.id };
}

async function checkCue(page: Page, text: string) {
  const thread = page.getByTestId("examiner-thread");
  await expect(thread).toHaveText(text);
  await expect(thread.locator("button, a")).toHaveCount(0);
  const cue = thread.getByText(text, { exact: true });
  await expect(cue).toBeInViewport({ ratio: 1 });
  const box = (await thread.boundingBox())!;
  const label = (await cue.boundingBox())!;
  expect(label.height).toBeLessThanOrEqual(24);
  expect(Math.abs(label.y + label.height / 2 - box.y - box.height / 2)).toBeLessThan(3);
}

test("an empty coding thread previews follow-up until the first hint", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const { headers, id } = await start(page, false);
  try {
    await checkCue(page, "If tests pass → Follow-up");
    await expect(page.getByRole("button", { name: "Run Code", exact: true })).toBeEnabled();
    await page.locator(".locale-button").click();
    await checkCue(page, "测试通过后 → 追问");
    await page.locator(".locale-button").click();
    await page.getByRole("button", { name: "Intuition" }).press("Enter");
    const thread = page.getByTestId("examiner-thread");
    await expect(thread).toContainText("hint: intuition");
    await expect(thread).not.toContainText("If tests pass");
    const saved = page.waitForResponse(r => r.url().endsWith("/" + id + "/checkpoint"));
    await page.getByPlaceholder(/Answer follow-up/).fill("I will check earlier positions.");
    await expect(page.getByRole("button", { name: "Reply", exact: true })).toBeEnabled();
    expect((await saved).ok()).toBeTruthy();
  } finally {
    const discarded = await page.request.post("/api/sessions/" + id + "/discard", { headers, data: {} });
    expect(discarded.ok()).toBeTruthy();
  }
});

test("an empty drill thread previews debrief only while coding", async ({ page }) => {
  const { id } = await start(page, true);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await checkCue(page, "If tests pass → Debrief");
  await page.locator(".locale-button").click();
  await checkCue(page, "测试通过后 → 复盘");
  await page.locator(".locale-button").click();
  const editor = page.locator(".cm-content");
  await editor.click();
  await editor.press("ControlOrMeta+a");
  const source = readFileSync("content/syntax-drills/python-count-pairs.md", "utf8");
  await page.keyboard.insertText(parse(source.split("---")[1]!).solution_code);
  const run = page.waitForResponse(r => r.url().endsWith("/" + id + "/run"));
  await editor.press("ControlOrMeta+Enter");
  expect((await (await run).json()).session.stage).toBe("DEBRIEF");
  await expect(button("Finish Session")).toBeVisible();
  await button("Examiner").click();
  await checkCue(page, "No messages");
  await button("Debrief").click();
  await button("Finish Session").click();
  await expect(page.getByText("Session saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Session saved", { exact: true })).toBeVisible();
  await button("Examiner").click();
  await checkCue(page, "No messages");
  await page.locator(".locale-button").click();
  await checkCue(page, "暂无消息");
  await expect(button("运行代码")).toHaveCount(0);
  await expect(button("发送")).toHaveCount(0);
});
