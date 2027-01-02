import { expect, test } from "@playwright/test";

for (const drill of [true, false]) {
  test(`a coding question stays editable after a parser error in ${drill ? "a Python drill" : "an algorithm"}`, async ({ page }) => {
    await page.setViewportSize(drill ? { width: 1024, height: 768 } : { width: 1440, height: 900 });
    const csrf = await page.request.get("/api/csrf");
    const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
    const response = await page.request.post("/api/sessions", {
      headers, data: { cardId: drill ? "pycourse.04_dicts_lookup" : "algo.two_sum", mode: "practice" },
    });
    expect(response.status()).toBe(201);
    const { session } = await response.json();
    const path = "/api/sessions/" + session.id;
    const code = "def lookup(values)\n    return values\n";
    const run = await page.request.post(path + "/run", { headers, data: { code } });
    const { session: coding, runnerResult } = await run.json();
    expect(runnerResult.verdict).toBe("SYNTAX_ERROR");
    const evaluationRequests: string[] = [];
    page.on("request", request => {
      if (request.url().endsWith(path + "/evaluate")) evaluationRequests.push(request.url());
    });

    try {
      await page.goto((drill ? "/drills/" : "/coding/") + session.id);
      const pane = page.locator(".examiner-pane");
      const field = pane.locator("form textarea");
      const question = drill ? "Why is there a syntax error" : "为什么这里有语法错误";
      if (!drill) await page.locator(".locale-button").click();
      await field.fill(question);
      const answered = page.waitForResponse(r => r.url().endsWith(path + "/answer"));
      if (drill) await field.press("Control+Enter");
      else await pane.getByRole("button", { name: "提问", exact: true }).click();
      expect((await answered).ok()).toBeTruthy();
      const detail = async () => (await page.request.get(path)).json();
      await expect.poll(async () => (await detail()).messages.length).toBeGreaterThan(0);
      const saved = await detail();
      expect(saved.session).toMatchObject({
        stage: "CODING", draftCode: code, draftAnswer: "", endReason: coding.endReason,
        solutionExposed: false, pendingOperationId: null,
      });
      expect(saved.debrief).toBeNull();
      expect(saved.messages).toMatchObject([
        { role: "user", content: question }, { role: "examiner", stage: "CODING" },
      ]);
      expect(saved.observations.map((record: { eventType: string }) => record.eventType)).toEqual(["code_run"]);
      const thread = page.getByTestId("examiner-thread");
      await expect(thread).toContainText(question);
      await expect(thread).toContainText(drill ? "Last run" : "上次运行");
      await expect(thread).toContainText(/line 1|第\s*1\s*行/i);
      await expect(thread).not.toContainText("return values");
      await expect(field).toHaveValue("");
      await page.reload();
      await expect(thread).toContainText(question);
      await expect(thread).toContainText(drill ? "Last run" : "上次运行");
      await expect(thread.locator("[data-message-id]")).toHaveCount(2);
      await expect(page.getByRole("button", { name: drill ? "Run Code" : "运行代码", exact: true })).toBeEnabled();
      const editor = page.locator(".cm-content").first();
      await expect(editor).toHaveAttribute("contenteditable", "true");
      await editor.focus();
      await editor.press("ControlOrMeta+Home");
      await editor.press("End");
      await page.keyboard.insertText(":");
      await expect(editor).toContainText("def lookup(values):");
      expect(evaluationRequests).toEqual([]);
    } finally {
      await page.request.post(path + "/discard", { headers, data: {} });
    }
  });
}
