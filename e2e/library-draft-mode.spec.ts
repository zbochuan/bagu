import { expect, test } from "@playwright/test";

const lesson = "pycourse.04_dicts_lookup";
const title = "04 · Dictionaries & Fast Lookup (Two Sum)";

for (const width of [1024, 1440]) {
  for (const saved of ["Learning", "Practice"]) {
    test(`Library distinguishes a ${saved} draft from a fresh attempt at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 1024 ? 768 : 900 });
      const csrf = await page.request.get("/api/csrf");
      const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
      async function post(path: string, data: object) {
        const response = await page.request.post("/api/sessions" + path, { headers, data });
        expect(response.ok()).toBeTruthy();
        return response.json();
      }
      const mode = saved.toLowerCase();
      const selected = saved === "Learning" ? "Practice" : "Learning";
      const { session } = await post("", { cardId: lesson, mode });
      const draftCode = "# saved lesson " + saved;
      const ids = [session.id];
      try {
        await post("/" + session.id + "/checkpoint", { draftCode });
        await page.goto("/library?tab=python-course");
        const row = page.locator(`[id="question-${lesson}"]`);
        const start = page.locator(".question").filter({
          has: page.getByRole("button", { name: "Start", exact: true }),
        }).first();
        await expect(start).toBeVisible();
        await expect(start.getByText(/^(Learning|Practice)$/)).toHaveCount(0);
        const select = (name: string) => page.getByRole("button", { name: new RegExp("^" + name + "$", "i") }).click();
        const resume = row.locator(".launch");
        const details = row.locator("summary");
        const label = row.getByText(saved, { exact: true });
        await select(saved);
        await expect(label).toBeVisible();
        await expect(resume).toHaveAccessibleName("Continue " + saved + " draft · " + title);
        await details.press("Enter");
        await expect(row.getByRole("button", { name: "Start " + saved + " · keep draft" })).toBeVisible();
        await page.keyboard.press("Escape");
        await select(selected);
        await expect(resume).toHaveAttribute("href", "/drills/" + session.id);
        await expect(resume).toHaveAccessibleName("Continue " + saved + " draft · " + title);
        await expect(page.locator(".question .primary")).toHaveCount(1);
        await resume.hover();
        await expect(label).toBeInViewport({ ratio: 1 });
        await expect(resume).toBeInViewport({ ratio: 1 });
        const locale = page.locator(".locale-button");
        await locale.click();
        const zhMode = saved === "Learning" ? "学习" : "练习";
        await expect(row.getByText(zhMode, { exact: true })).toBeVisible();
        await expect(resume).toHaveAccessibleName("继续" + zhMode + " · " + title);
        await details.click();
        const zhSelected = selected === "Learning" ? "学习" : "练习";
        await expect(row.getByRole("button", { name: "开始" + zhSelected + "，保留草稿" })).toBeVisible();
        await locale.click();

        if (width === 1024) await resume.press("Enter");
        else {
          // A pointer on the mode cue still activates the row's existing link.
          const box = (await label.boundingBox())!;
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        }
        await expect(page).toHaveURL("/drills/" + session.id);
        const editor = page.locator(".cm-content").first();
        await expect(editor).toContainText(draftCode);
        const example = page.getByText("Walk through a pair", { exact: true });
        await expect(example).toBeVisible({ visible: saved === "Learning" });
        await page.getByRole("link", { name: "Back to Library" }).click();
        await expect(resume).toBeFocused();
        await select(selected);
        await details.click();
        const fresh = row.getByRole("button", { name: "Start " + selected + " · keep draft" });
        const created = page.waitForResponse("**/api/sessions");
        await fresh.press("Enter");
        const { session: next } = await (await created).json();
        expect(next.id).not.toBe(session.id);
        ids.push(next.id);
        expect(next).toMatchObject({ cardId: lesson, mode: selected.toLowerCase() });
        await expect(page).toHaveURL("/drills/" + next.id);
        await expect(editor).toBeVisible();
        await expect(editor).not.toContainText(draftCode);
        await expect(example).toBeVisible({ visible: selected === "Learning" });
        const original = await page.request.get("/api/sessions/" + session.id);
        expect((await original.json()).session).toMatchObject({ mode, draftCode, stage: "CODING" });
      } finally {
        for (const id of ids) await post("/" + id + "/discard", {});
      }
    });
  }
}
