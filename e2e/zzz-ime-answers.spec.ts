import { expect, test } from "@playwright/test";

const cases = [
  { arena: "bagu", cardId: "bagu.flash_attention", schema: false, zh: false, submit: "Control+Enter" },
  { arena: "bagu", cardId: "bagu.flash_attention", schema: true, zh: true, submit: "Meta+Enter" },
  { arena: "coding", cardId: "algo.two_sum", schema: false, zh: true, submit: "Control+Enter" },
  { arena: "drills", cardId: "drill.python_count_pairs", schema: false, zh: false, submit: "button" },
];

for (const { arena, cardId, schema, zh, submit } of cases) {
  test((schema ? "Bullet Schema" : arena) + " leaves Enter shortcuts to the active IME", async ({ page }) => {
    if (zh) await page.setViewportSize({ width: 1024, height: 800 });
    const csrf = await page.request.get("/api/csrf");
    const response = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId, mode: "practice", assistLevel: "L2" },
    });
    expect(response.status()).toBe(201);
    const { session } = await response.json();
    const path = "/api/sessions/" + session.id;
    const answers: string[] = [];
    page.on("request", request => {
      if (request.url().endsWith("/answer")) answers.push(request.postDataJSON().answer);
    });
    await page.goto("/" + arena + "/" + session.id);
    if (zh) await page.locator(".locale-button").click();
    if (schema) await page.getByRole("button", { name: "Bullet Schema" }).click();
    const fields = schema ? page.locator("form label textarea") :
      page.getByPlaceholder(arena === "bagu" ? /Write your explanation/ : zh ? /向考官提问/ : /Ask the examiner/);
    await expect(fields).toHaveCount(schema ? 3 : 1);

    const ime = await page.context().newCDPSession(page);
    const shortcuts = await page.evaluateHandle(() => {
      // Observe each native event after React's handler, without interfering with composition.
      const events: { composing: boolean; prevented: boolean }[] = [];
      window.addEventListener("keydown", event => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          events.push({ composing: event.isComposing, prevented: event.defaultPrevented });
        }
      });
      return events;
    });
    for (const [i, field] of (await fields.all()).entries()) {
      await field.fill("Draft " + i);
      await field.press("End");
      await field.press("Enter");
      await page.keyboard.insertText("我的");
      for (const shortcut of ["Control+Enter", "Meta+Enter"]) {
        await ime.send("Input.imeSetComposition", { text: "da an", selectionStart: 5, selectionEnd: 5 });
        await page.keyboard.press(shortcut);
        expect(await shortcuts.evaluate(events => events.pop())).toEqual({ composing: true, prevented: false });
        await expect(field).toBeFocused();
        await expect(field).toHaveValue("Draft " + i + "\n我的da an");
        expect(answers).toEqual([]);
      }
      await ime.send("Input.insertText", { text: "答案" });
      await expect(field).toHaveValue("Draft " + i + "\n我的答案");
    }
    const read = async () => (await page.request.get(path)).json();
    const last = schema ? 2 : 0;
    await expect.poll(async () => (await read()).session.draftAnswer).toContain("Draft " + last + "\n我的答案");
    const draft = (await read()).session.draftAnswer;
    for (let i = 0; i <= last; i++) expect(draft).toContain("Draft " + i + "\n我的答案");
    expect(draft).not.toContain("da an");
    expect(answers).toEqual([]);
    if (submit === "button") await page.getByRole("button", { name: "Ask", exact: true }).click();
    else await fields.last().press(submit);
    await expect.poll(async () => (await read()).session.draftAnswer).toBe("");
    expect(answers).toEqual([draft]);
    await ime.detach();
  });
}
