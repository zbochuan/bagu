import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

async function launch(page: Page, cardId: string) {
  const csrf = await page.request.get("/api/csrf");
  const response = await page.request.post("/api/sessions", {
    headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
    data: { cardId, mode: "practice", assistLevel: "L2" },
  });
  expect(response.status(), await response.text()).toBe(201);
  const { session } = await response.json();
  const arena = cardId.startsWith("pycourse.") ? "/drills/" : "/coding/";
  await page.goto(arena + session.id);
  await expect(page.locator(".cm-content")).toBeVisible();
}

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

for (const [privacyPolicy, en, zh] of [
  ["local_only", "On this device", "仅本机"],
  ["cloud_minimal", "Current answer", "仅当前作答"],
  ["cloud_full", "With conversation", "含本轮对话"],
] as const) {
  test(`Workspace shows the full sharing label for ${privacyPolicy} in both navigation layouts`, async ({ page }) => {
    const settings = await (await page.request.get("/api/settings")).json();
    await page.route("**/api/settings", route => route.fulfill({ json: { ...settings, privacyPolicy } }));
    await launch(page, "algo.two_sum");
    const trigger = page.getByLabel("Workspace status and shortcuts");
    const sheet = page.locator(".rail .option-sheet");
    const sharing = sheet.getByRole("link").nth(1);

    async function checkLabel(label: string) {
      await trigger.press("Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(sharing).toBeFocused();
      await expect(sharing).toHaveText(label, { useInnerText: true });
      await expect(sharing).toHaveAccessibleName(label);
      for (const [width, height] of [[1024, 768], [1440, 900]] as const) {
        await page.setViewportSize({ width, height });
        await expect(sheet).toBeInViewport({ ratio: 1 });
        await expect(sharing.getByText(label, { exact: true })).toBeInViewport({ ratio: 1 });
        expect(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
    }

    await checkLabel(en);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.locator(".locale-button").click();
    await checkLabel(zh);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/settings");
    await expect(page.locator("#defaultMode")).toBeVisible();
    await checkLabel(zh);
    await page.keyboard.press("Escape");
    await page.locator(".locale-button").click();
    await checkLabel(en);
  });
}

function editorFooter(page: Page) {
  return page.locator("[data-vim-mode] > div").filter({ hasText: "Python 3.12" });
}

function visibleDescriptions(page: Page) {
  return page.locator(".coding-tools")
    .getByText(/Curated Python|Autocomplete for keywords|Syntax highlighting only/)
    .filter({ visible: true });
}

async function checkPanes(page: Page) {
  await expect.poll(() => page.locator(".coding-panes > section").evaluate(el => el.clientWidth)).toBeGreaterThanOrEqual(360);
  await expect.poll(() => page.locator(".coding-panes").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
}

test("divider preferences survive narrow windows, Focus and a temporary cheatsheet", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 840 });
  await launch(page, "algo.two_sum");
  const left = page.getByRole("separator", { name: "Resize problem panel" });
  const right = page.getByRole("separator", { name: "Resize right panel" });
  await expect(left).toHaveAttribute("aria-valuenow", "380");
  await left.press("ArrowRight");
  await expect(left).toBeFocused();
  await expect(left).toHaveAttribute("aria-valuenow", "404");
  await right.hover();
  await page.mouse.down();
  const rect = (await right.boundingBox())!;
  await page.mouse.move(rect.x - 43, rect.y + rect.height / 2, { steps: 4 });
  await page.mouse.up();
  const rightWidth = await right.getAttribute("aria-valuenow");
  expect(Number(rightWidth)).toBeGreaterThan(400);
  await page.reload();
  await expect(left).toHaveAttribute("aria-valuenow", "404");
  await expect(right).toHaveAttribute("aria-valuenow", rightWidth!);
  const editor = page.locator(".cm-content");
  await editor.focus();
  await page.keyboard.insertText("# preserved");
  await button(page, "Focus editor").click();
  await expect(right).toBeHidden();
  await button(page, "Hide problem").click();
  await expect(page.locator(".problem-pane")).toBeHidden();
  await button(page, "Show problem").click();
  await button(page, "Cheatsheet").click();
  await expect(page.locator(".examiner-pane")).toBeHidden();
  await expect(page.locator(".cheat-pane")).toBeVisible();
  await checkPanes(page);
  await page.setViewportSize({ width: 1024, height: 740 });
  await checkPanes(page);
  await button(page, "Close cheatsheet drawer").click();
  await expect(right).toBeHidden();
  await button(page, "Show examiner").click();
  await expect(page.locator(".examiner-pane")).toBeVisible();
  await checkPanes(page);
  await page.setViewportSize({ width: 1440, height: 840 });
  await expect(left).toHaveAttribute("aria-valuenow", "404");
  await expect(right).toHaveAttribute("aria-valuenow", rightWidth!);
  await left.press("Enter");
  await expect(left).toHaveAttribute("aria-valuenow", "380");
  await expect(right).toHaveAttribute("aria-valuenow", "400");
  await expect(editor).toContainText("# preserved");
});

test("first-use setup discards uncommitted choices, Escape cancels a reveal and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  const writes: unknown[] = [];
  await page.route("**/api/settings", route => {
    if (route.request().method() !== "POST") return route.continue();
    writes.push(route.request().postDataJSON());
    return route.fulfill({ status: 503, json: {} });
  });
  await launch(page, "algo.two_sum");
  const banner = page.getByRole("region", { name: "Editor preference onboarding" });
  expect((await banner.boundingBox())!.height).toBeLessThan(48);
  await button(page, "Set keymap and assist defaults").click();
  await banner.getByRole("combobox", { name: "Keymap" }).selectOption("vim");
  await banner.getByRole("combobox", { name: "Assist level" }).selectOption("L3");
  await button(page, "Apply and save defaults").click();
  await expect(banner.getByRole("alert")).toBeVisible();
  await button(page, "Dismiss editor setup banner").click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-vim-enabled="false"][data-assist-level="L2"]')).toBeVisible();
  await expect(banner).toBeHidden();
  expect(writes).toEqual([{ vimEnabled: true, defaultAssistLevel: "L3" }]);
  const reveal = button(page, "Give Up / Reveal Solution");
  await reveal.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Reveal reference solution?" });
  await expect(dialog).toBeVisible();
  await expect(button(page, "Keep trying")).toBeFocused();
  const url = page.url();
  await page.keyboard.press("g");
  await page.keyboard.press("t");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(reveal).toBeFocused();
  await expect(page).toHaveURL(url);
  await page.locator(".locale-button").click();
  await page.getByRole("button", { name: /编码前思路/ }).click();
  const note = page.getByRole("textbox", { name: /核心思路/ });
  await note.fill("先写清输入输出");
  await page.reload();
  await page.getByRole("button", { name: /编码前思路/ }).click();
  await expect(note).toHaveValue("先写清输入输出");
  await checkPanes(page);
});

test("the editor footer keeps live status and only open Editor options show assistance details", async ({ page }) => {
  await launch(page, "algo.two_sum");
  const editor = page.locator(".cm-content");
  await editor.focus();
  await page.keyboard.insertText("# keep my draft\n");
  const options = page.locator(".coding-tools summary");
  await expect(visibleDescriptions(page)).toHaveCount(0);
  await options.press("Enter");
  await expect(visibleDescriptions(page)).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(options).toBeFocused();
  await expect(visibleDescriptions(page)).toHaveCount(0);
  for (const tier of ["L2 · OA Mode", "L1 · Full Hints", "L3 · Whiteboard"]) {
    await options.click();
    const choice = page.locator(".coding-tools button").filter({ hasText: tier });
    await expect(choice.locator("small")).toBeVisible();
    if (tier.startsWith("L3")) await choice.press("Enter");
    else await choice.click();
    await expect(options).toContainText(tier);
    await expect(visibleDescriptions(page)).toHaveCount(0);
    await expect(editorFooter(page)).toHaveText(/^STANDARD\s*Python 3\.12$/);
  }
  await page.locator(".locale-button").click();
  await expect(button(page, "运行代码")).toBeEnabled();
  await options.click();
  await expect(visibleDescriptions(page)).toHaveCount(3);
  await button(page, "Vim").click();
  await expect(visibleDescriptions(page)).toHaveCount(0);
  await expect(editorFooter(page)).toHaveText(/^-- NORMAL --\s*Python 3\.12$/);
  await expect(editor).toContainText("# keep my draft");
});

test("a solved drill restores tests and locks run controls during debrief", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 760 });
  await launch(page, "pycourse.02_lists_slicing");
  await expect(page.locator(".coding-bar a")).toHaveAttribute("href", "/library?tab=python-course");
  const markdown = readFileSync("content/syntax-drills/pycourse-02-lists-slicing.md", "utf8");
  const solution: string = parse(markdown.split("---")[1]!).solution_code;
  await page.locator(".coding-tools summary").click();
  await expect(visibleDescriptions(page)).toHaveCount(3);
  await button(page, "Hide problem").click();
  await expect(visibleDescriptions(page)).toHaveCount(0);
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(solution);
  await expect(button(page, "Run Code")).toBeEnabled();
  await expect(editorFooter(page)).toHaveText(/^STANDARD\s*Python 3\.12$/);
  let runs = 0;
  page.on("request", req => {
    if (req.method() === "POST" && req.url().endsWith("/run")) runs++;
  });
  await editor.press("ControlOrMeta+Enter");
  await expect(page.locator(".problem-pane")).toBeVisible();
  await expect(page.locator('[data-read-only="true"]')).toBeVisible();
  await expect(editorFooter(page)).toHaveText(/^STANDARD\s*Python 3\.12\s*Read-only$/);
  await expect(button(page, "Run Code")).toBeHidden();
  await expect(button(page, "Give Up / Reveal Solution")).toBeHidden();
  await checkPanes(page);
  const notes = page.getByRole("textbox", { name: "Personal takeaway" });
  await expect(notes).toBeVisible();
  expect(runs).toBe(1);
  expect((await notes.boundingBox())!.width).toBeGreaterThan(170);
  const ratings = page.getByRole("button", { name: /^(Again|Hard|Good|Easy)\b/ });
  await expect(ratings).toHaveCount(4);
  expect(await ratings.evaluateAll(items => items.every(el => el.scrollWidth <= el.clientWidth))).toBe(true);
  const first = (await ratings.first().boundingBox())!;
  const third = (await ratings.nth(2).boundingBox())!;
  expect(third.y).toBeGreaterThan(first.y);
});

async function runTwoSum(page: Page) {
  // Exercise offline grading even when a preceding provider journey was interrupted.
  const csrf = await page.request.get("/api/csrf");
  const saved = await page.request.post("/api/settings", {
    headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
    data: { activeProviderId: null, privacyPolicy: "local_only" },
  });
  expect(saved.ok()).toBeTruthy();
  await launch(page, "algo.two_sum");
  const markdown = readFileSync("content/leetcode/two-sum.md", "utf8");
  const solution: string = parse(markdown.split("---")[1]!).solution_code;
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(solution);
  await button(page, "Run Code").click();
  await expect(page.getByText("3/3 passed")).toBeVisible();
  await button(page, "Debrief").click();
  return editor;
}

test("model setup waits for the latest edit and a failed save keeps the editor open", async ({ page }) => {
  const editor = await runTwoSum(page);
  const sessionId = page.url().split("/").at(-1)!;
  const configure = page.getByRole("link", { name: /Configure model/ });
  await page.route("**/checkpoint", route => route.fulfill({ status: 503, json: {} }));
  await editor.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText("# latest follow-up edit");
  await configure.click();
  await expect(page.getByText(/Draft not saved/)).toBeVisible();
  await expect(editor).toContainText("latest follow-up edit");
  await page.unroute("**/checkpoint");
  await configure.click();
  await expect(page).toHaveURL(/\/settings$/);
  const response = await page.request.get("/api/sessions/" + sessionId);
  expect((await response.json()).session.draftCode).toBe("# latest follow-up edit");
});

for (const [width, height] of [[1024, 768], [1440, 900]] as const) {
  test(`clearing a correctness suggestion keeps a manual reasoning grade and note at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await runTwoSum(page);
    await button(page, "Offline / Static Rubric").click();
    const pane = page.locator(".examiner-pane");
    const summary = pane.getByRole("status").filter({ hasText: /Required grades|必评项/ });
    const partial = pane.getByRole("button", { name: /^partial$/i }).nth(1);
    const clear = button(page, "Clear 1 suggested");
    const stale = /Quick-check|Incomplete rubric coverage|Not yet reviewed|Static rubric debrief ready|Required checks are incomplete|Pending manual verification|Manual\/static debrief|No hints or solution reveals recorded/;

    await expect(pane.getByText(/Evaluated via STATIC/)).toBeVisible();
    await expect(pane).not.toContainText(stale);
    await expect(pane.getByText("Last run passed", { exact: true })).toBeInViewport();
    await expect(summary).toHaveText("Required grades 1/2 · 1 suggested");
    await expect(clear).toBeVisible();
    await expect(partial).toBeInViewport({ ratio: 1 });
    await expect(pane.getByRole("button", { name: /All Passed/ })).toBeVisible();
    const rationale = pane.getByText("All 3 test cases passed.", { exact: true });
    await expect(page.getByPlaceholder(/Optional note/).first()).toHaveValue("All 3 test cases passed.");
    await expect(rationale).toBeHidden();
    await button(page, "Hide manual grading").click();
    await expect(rationale).toBeVisible();
    await button(page, "Edit manual grades").click();
    await expect(rationale).toBeHidden();

    await page.locator(".locale-button").click();
    await expect(summary).toHaveText("必评项 1/2 · 建议 1 项");
    await expect(pane.getByText("上次运行通过", { exact: true })).toBeInViewport();
    await expect(partial).toBeInViewport({ ratio: 1 });
    await partial.click();
    const note = page.getByPlaceholder(/可选备注/).nth(1);
    await note.fill("Need a tighter complexity bound");
    await expect(summary).toHaveText("必评项 2/2 · 建议 1 项");
    await expect(pane).not.toContainText(stale);
    await page.locator(".locale-button").click();
    await expect(summary).toHaveText("Required grades 2/2 · 1 suggested");
    await clear.click();
    await expect(clear).toBeHidden();
    await expect(summary).toHaveText("Required grades 1/2");
    await expect(page.getByPlaceholder(/Optional note/).nth(1)).toHaveValue("Need a tighter complexity bound");
    await expect(pane.getByText("PARTIAL", { exact: true }).first()).toBeVisible();
    await expect(pane.getByRole("button", { name: /Confirm & Complete/ })).toBeDisabled();

    const evaluate = pane.locator("summary").filter({ hasText: "Re-evaluate" });
    await evaluate.press("Enter");
    await expect(button(page, "Offline / Static Rubric")).toBeVisible();
    await evaluate.press("Enter");
    await expect(button(page, "Offline / Static Rubric")).toBeHidden();
    const criteria = pane.locator("summary").filter({ hasText: /Criteria/ }).nth(1);
    const detail = pane.getByText(/Keep earlier positions keyed by value/);
    await expect(detail).toBeHidden();
    await criteria.press("Enter");
    await expect(detail).toBeVisible();
    await page.keyboard.press("3");
    await expect(pane.getByRole("button", { name: /Confirm & Complete \(good\)/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(pane.getByText("Saved final rating: GOOD")).toBeVisible();
    await page.reload();
    await expect(summary).toHaveText("Required grades 1/2");
    await expect(pane.getByText("Need a tighter complexity bound", { exact: true })).toBeVisible();
    await expect(pane.getByText("PARTIAL", { exact: true })).toBeVisible();
    await expect(pane.getByText("UNASSESSED", { exact: true })).toBeVisible();
    await expect(pane).not.toContainText(stale);
    await expect(clear).toBeHidden();
  });
}
