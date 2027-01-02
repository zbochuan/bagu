import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import type { SessionDetailData } from "../src/components/lib/ui-types";

const markdown = readFileSync("content/ai-coding/self-attention.md", "utf8");
const solution: string = parse(markdown.split("---")[1]!).solution_code;

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

async function launch(page: Page, cardId: string) {
  const csrf = await page.request.get("/api/csrf");
  const response = await page.request.post("/api/sessions", {
    headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
    data: { cardId, mode: "practice" },
  });
  expect(response.status(), await response.text()).toBe(201);
  const { session } = await response.json();
  await page.goto(`/${cardId.startsWith("bagu.") ? "bagu" : "coding"}/${session.id}`);
  await expect(button(page, "Pause")).toBeVisible();
  return session.id as string;
}

async function detail(page: Page, id: string): Promise<SessionDetailData> {
  const response = await page.request.get("/api/sessions/" + id);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

async function replaceCode(page: Page, code: string) {
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
}

test("Hot 100 starter → local sample checks", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/\d+[mhd] overdue/)).toHaveCount(0);
  await expect(button(page, "Start exercise")).toBeVisible();
  await page.screenshot({path:test.info().outputPath("first-visit.png")});
  await button(page, "Start exercise").click();
  await expect(page.locator(".cm-content")).toContainText("two_sum");
  await replaceCode(page, "def two_sum(nums, target):\n    return next([i,j] for i,x in enumerate(nums) for j in range(i) if x+nums[j]==target)");
  await button(page, "Run Code").click();
  await expect(page.getByText("3/3 passed")).toBeVisible();
});

test("AI coding → real Python runner → follow-up → manual grade → FSRS → delete evidence", async ({ page }) => {
  await page.goto("/coding");
  await button(page, /^AI Coding/).click();
  await page.getByPlaceholder(/Search by title/).fill("attention.self");
  const start = page.waitForResponse(r => r.url().endsWith("/api/sessions") && r.status() === 201);
  await button(page, "Start").first().click();
  const { session, snapshot } = await (await start).json();
  expect(session.cardId).toBe("attention.self");
  expect(session.reviewItemId).toBeTruthy();
  expect(snapshot.payload.solution_code).toBe("");
  await expect(page.locator(".cm-content")).toBeVisible();
  expect((await detail(page, session.id)).snapshot.payload.solution_code).toBe("");

  await replaceCode(page, solution + "\n# private-run-marker");
  await button(page, "Run Code").click();
  await expect(page.getByText("4/4 passed")).toBeVisible();
  await page.reload();
  await button(page, "Tests").click();
  await expect(page.getByText("4/4 passed")).toBeVisible();
  expect((await detail(page, session.id)).snapshot.payload.solution_code).toBe("");
  await page.getByPlaceholder(/Answer follow-up/).fill("Scaling controls the variance of the logits.");
  await button(page, "Reply").click();
  await page.locator(".examiner-pane summary").filter({ hasText: "Re-evaluate" }).click();
  const manual = page.waitForResponse(r => r.url().endsWith(`/api/sessions/${session.id}/evaluate`));
  await button(page, "Offline / Static Rubric").click();
  expect((await manual).ok()).toBeTruthy();
  await expect(page.getByText(/Evaluated via STATIC/)).toBeVisible();
  await expect(button(page, /Confirm & Complete/)).toBeDisabled();
  await button(page, /^pass$/i).first().click();
  await page.getByPlaceholder(/Optional note/).first().fill("My confirmed assessment");
  await button(page, "Examiner").click();
  await page.keyboard.press("3");
  await page.keyboard.press("Enter");
  await button(page, "Debrief").click();
  await expect(page.getByPlaceholder(/Optional note/).first()).toHaveValue("My confirmed assessment");
  await expect(button(page, /Confirm & Complete/)).toBeDisabled();
  await button(page, "Hide manual grading").click();
  await button(page, /Good/).click();
  await button(page, /Confirm & Complete/).click();
  await expect(page.getByText(/Saved final rating: GOOD/)).toBeVisible();
  await page.reload();
  const completed = await detail(page, session.id);
  expect(completed.assessments.length).toBeGreaterThanOrEqual(1);
  expect(completed.assessments.slice(1).every(a => a.verdict === "unassessed")).toBe(true);
  await expect(page.getByText("PASS", { exact: true })).toHaveCount(1);
  await expect(page.getByText("My confirmed assessment", { exact: true })).toBeVisible();
  expect(completed.debrief?.assessments).toEqual(completed.assessments);
  expect(completed.assessments[0]?.verdict).toBe("pass");
  expect(completed.assessments[0]?.rationale).toBe("My confirmed assessment");

  await page.getByRole("link", { name: "Back to Library" }).last().click();
  await expect(page.getByRole("searchbox")).toHaveValue("attention.self");
  await page.goto("/history");
  const row = page.locator("div").filter({ has: page.locator(`a[href="/coding/${session.id}"]`) })
    .filter({ has: button(page, "Evidence") }).last();
  await row.getByRole("button", { name: "Evidence" }).click();
  await button(page, "Delete Evidence (Keep FSRS)").click();
  await expect(page.getByText(/Raw evidence deleted for session/)).toBeVisible();
  const deleted = await detail(page, session.id);
  expect(deleted.latestRun).toBeNull();
  expect(deleted.session.draftCode).toBe("");
  expect(deleted.messages).toEqual([]);
  const exported = await (await page.request.get("/api/export")).json();
  expect(JSON.stringify(exported)).not.toContain("private-run-marker");
  expect(exported.fsrsReviewLogs.filter((log: { sessionId: string }) => log.sessionId === session.id)).toHaveLength(1);
});

test("code and question drafts survive immediate pause, reload and give-up", async ({ page }) => {
  const id = await launch(page, "attention.self");
  await expect(button(page, "Debrief")).toBeDisabled();
  await replaceCode(page, "# keep me");
  await page.getByPlaceholder(/Ask the examiner/).fill("pending explanation");
  await button(page, "Pause").click();
  await expect(button(page, "Resume")).toBeVisible();
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText("# keep me");
  await expect(page.getByPlaceholder(/Ask the examiner/)).toHaveValue("pending explanation");
  await button(page, "Resume").click();
  await expect(button(page, "Pause")).toBeVisible();
  await replaceCode(page, "# last edit before reveal");
  await button(page, "Give Up / Reveal Solution").click();
  await button(page, "Give Up & Reveal").click();
  await expect(page.getByText(/Reference Solution \(revealed\)/)).toBeVisible();
  const result = await detail(page, id);
  expect(result.session.draftCode).toBe("# last edit before reveal");
  expect(result.snapshot.payload.solution_code.trim()).toBe(solution.trim());
  await button(page, /^Again/).click();
  await button(page, /Confirm & Complete/).click();
  await expect(page.getByText(/Saved final rating: AGAIN/)).toBeVisible();
  expect((await detail(page, id)).session.stage).toBe("COMPLETED");
});

test("theory drafts autosave, serialize with pause and clear only after submit", async ({ page }) => {
  await launch(page, "bagu.flash_attention");
  const answer = page.getByPlaceholder(/Write your explanation/);
  const saved = page.waitForResponse(r => r.url().endsWith("/checkpoint") && r.ok());
  await answer.fill("first draft");
  await saved;
  await page.reload();
  await expect(answer).toHaveValue("first draft");

  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/checkpoint", async route => {
    await gate;
    await route.continue();
  }, { times: 1 });
  const saving = page.waitForRequest("**/checkpoint");
  await answer.fill("in flight");
  await saving;
  await answer.fill("last edit during save");
  await button(page, "Pause").click();
  release();
  await expect(button(page, "Resume")).toBeVisible();
  await page.reload();
  await expect(answer).toHaveValue("last edit during save");
  await button(page, "Resume").click();
  await button(page, "Submit Answer").click();
  await expect(answer).toHaveValue("");
  await page.reload();
  await expect(answer).toHaveValue("");
  await expect(page.getByText("last edit during save", { exact: true })).toBeVisible();
});

test("a failed checkpoint keeps the unsaved draft and blocks give-up until retry", async ({ page }) => {
  const id = await launch(page, "bagu.flash_attention");
  const answer = page.getByPlaceholder(/Write your explanation/);
  const end = button(page, "End & Reveal Checklist");
  let rejectSave = true;
  await page.route("**/checkpoint", route => rejectSave
    ? route.fulfill({ status: 503, json: { error: "Checkpoint unavailable" } })
    : route.continue());
  await answer.fill("keep this on failed writes");
  await end.click();
  await expect(page.getByText(/Checkpoint unavailable/)).toBeVisible();
  await expect(answer).toHaveValue("keep this on failed writes");
  await expect(end).toBeEnabled();
  expect((await detail(page, id)).session.stage).toBe("PROMPT");
  rejectSave = false;
  await page.route("**/give-up", route => route.fulfill({
    status: 503, json: { error: "Reveal unavailable" },
  }), { times: 1 });
  await end.click();
  await expect(page.getByText(/Reveal unavailable/)).toBeVisible();
  await expect(answer).toHaveValue("keep this on failed writes");
  await expect(end).toBeEnabled();
  await end.click();
  await expect(button(page, "Offline / Static Rubric")).toBeVisible();
  await expect(end).toHaveCount(0);
  const frozen = await detail(page, id);
  expect(frozen.session).toMatchObject({ stage: "GUIDED_REVIEW", draftAnswer: "keep this on failed writes" });
  expect(frozen.messages.filter(m => m.content.startsWith("Attempt frozen."))).toHaveLength(1);
  expect(frozen.observations.filter(o => o.eventType === "solution_reveal")).toHaveLength(1);
});

test("guided theory review keeps the checklist without a second reveal after reload", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const id = await launch(page, "bagu.flash_attention");
  await page.locator(".locale-button").click();
  await expect(button(page, "清单核对")).toBeDisabled();
  const answer = page.getByPlaceholder(/Write your explanation/);
  await answer.fill("Tiling reduces HBM transfers.");
  await button(page, "Submit Answer").click();
  await expect(answer).toHaveValue("");
  const end = button(page, "结束并对照清单");
  await end.hover();
  await end.press("Enter");
  const rubric = button(page, "离线静态清单");
  await expect(rubric).toBeEnabled();
  const frozen = await detail(page, id);
  expect(frozen.session.stage).toBe("GUIDED_REVIEW");
  await page.reload();
  await expect(rubric).toBeEnabled();
  await expect(button(page, /^(End & Reveal Checklist|结束并对照清单)$/)).toHaveCount(0);
  await expect(answer).toBeEditable();
  await button(page, "清单核对").click();
  await expect(rubric).toBeHidden();
  await button(page, "清单核对").click();
  await expect(rubric).toBeVisible();
  expect((await detail(page, id)).session.version).toBe(frozen.session.version);
  await button(page, "暂停").click();
  await button(page, "继续").click();
  await expect(answer).toBeEditable();
  await expect(end).toHaveCount(0);
  await rubric.click();
  await expect(page.getByText(/Evaluated via STATIC/)).toBeVisible();
  const reviewed = await detail(page, id);
  expect(reviewed.session.stage).toBe("DEBRIEF");
  expect(reviewed.messages.filter(m => m.content.startsWith("Attempt frozen."))).toHaveLength(1);
  expect(reviewed.observations.filter(o => o.eventType === "solution_reveal")).toHaveLength(1);
});

test("Hot 100 filters and full workspace restore", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "LeetCode Hot 100" }).first().click();
  await expect(page).toHaveURL(/\/library\?tab=algorithms/);
  await expect(page.getByText("100 cards")).toBeVisible();
  await expect(page.getByText("Hot 100 Algorithm Roadmap")).toBeVisible();
  await button(page, "Filters").click();
  await page.getByLabel("Topic", { exact: true }).selectOption("hot100:哈希");
  await expect(page.getByText("3 cards")).toBeVisible();
  await page.getByPlaceholder(/Search by title/).fill("两数之和");
  await expect(page.getByRole("link", { name: /^Continue (Learning|Practice) draft · Two Sum$/ }).or(button(page, "Start"))).toHaveCount(1);

  await page.goto("/library?tab=ai-coding");
  await expect(page.getByText("6 cards")).toBeVisible();
  await expect(page.getByText("AI Coding Roadmap")).toBeVisible();

  await page.goto("/coding");
  await expect(page).toHaveURL(/\/library\?tab=ai-coding/);
  await expect(page.getByText("6 cards")).toBeVisible();
  await button(page, /^Algorithms · Hot 100/).click();
  await expect(page).toHaveURL(/\/library\?tab=algorithms/);
  await expect(page.getByPlaceholder(/Search by title/)).toHaveValue("两数之和");
  await button(page, "Clear").click();
  await expect(page.getByText("100 cards")).toBeVisible();
  await page.goto("/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export all records" }).click();
  const file = await (await download).path();
  const backup = JSON.parse(readFileSync(file, "utf8"));
  expect(backup.cards).toHaveLength(129);
  expect(backup.messages.length).toBeGreaterThan(0);
  expect(backup.observations.length).toBeGreaterThan(0);
  await page.locator('input[type="file"]').setInputFiles(file);
  const safetyCopy = page.waitForEvent("download");
  await button(page, "Download current backup").click();
  const current = await safetyCopy;
  expect(current.suggestedFilename()).toContain("before-restore");
  expect(JSON.parse(readFileSync(await current.path(), "utf8")).sessions).toEqual(backup.sessions);
  const replace = button(page, "Replace workspace");
  await expect(replace).toBeDisabled();
  await page.getByRole("checkbox", { name: /I verified/ }).check();
  await replace.click();
  await expect(page.getByText(/Restored .* sessions/)).toBeVisible();
  const restored = await (await page.request.get("/api/export")).json();
  for (const key of ["messages", "observations", "sessions", "assessments", "snapshots", "fsrsReviewLogs"]) {
    expect(restored[key]).toEqual(backup[key]);
  }
});

test("subscription setup makes sharing explicit and allows going offline again", async ({ page }) => {
  let connected = false;
  let signInStarted = false;
  await page.route("**/api/chatgpt", route => {
    if (route.request().method() === "POST") {
      signInStarted = true;
      return route.fulfill({ json: { status: "pending", url: "https://auth.openai.com/oauth/authorize?state=test" } });
    }
    if (!connected && signInStarted) return route.fulfill({ json: { status: "pending" } });
    return route.fulfill({ json: { status: connected ? "connected" : "signed_out" } });
  });
  await page.goto("/settings");
  await button(page, /ChatGPT subscription/).click();
  await expect(page.getByLabel(/Current answer only/)).toBeChecked();
  await button(page, /Sign in with ChatGPT/).click();
  await expect(page.getByRole("link", { name: /Open ChatGPT sign-in/ })).toHaveAttribute("href", /^https:\/\/auth.openai.com/);
  connected = true;
  await expect(page.getByText(/Signed in with ChatGPT/)).toBeVisible();
  await button(page, "Save Settings").click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await page.reload();
  await expect(button(page, /ChatGPT subscription/)).toHaveAttribute("aria-pressed", "true");
  await button(page, /Offline/).click();
  await button(page, "Save Settings").click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  const settings = await (await page.request.get("/api/settings")).json();
  expect(settings.activeProviderId).toBeNull();
  expect(settings.privacyPolicy).toBe("local_only");
});

test("Claude subscription streams before commit, cancels, retries and validates grading", async ({ page }) => {
  await page.goto("/settings");
  await button(page, /Claude subscription/).click();
  await expect(page.getByText(/Signed in with Claude/)).toBeVisible();
  await button(page, "Save Settings").click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  const id = await launch(page, "algo.two_sum");
  const preview = page.getByTestId("stream-preview");
  await button(page, "Intuition").click();
  await expect(preview).toHaveText("Look for a complement.");
  await button(page, "Cancel").click();
  await expect(button(page, "Retry")).toBeVisible();
  expect((await detail(page, id)).messages).toHaveLength(0);
  await button(page, "Retry").click();
  await expect(preview).toContainText("Look for a complement.");
  await expect(preview).toBeHidden();
  expect((await detail(page, id)).messages).toHaveLength(1);
  const question = page.getByRole("textbox", { name: /Ask the examiner/ });
  await question.fill("Can I use the same index twice");
  await expect(button(page, "Ask")).toHaveAccessibleDescription(/count as hints/);
  await button(page, "Ask").click();
  await expect(preview).toHaveText("Use two different indices.");
  await expect(preview).toBeHidden();
  const asked = await detail(page, id);
  expect(asked.session.stage).toBe("CODING");
  expect(asked.messages.at(-1)?.content).toBe("Use two different indices. The values can be equal.");
  expect(asked.observations.map(o => o.eventType)).toEqual(["hint_request", "hint_request"]);
  await expect(button(page, "Debrief")).toBeDisabled();

  await question.fill("I would store previous indices.");
  await button(page, "Submit answer").click();
  await expect(preview).toHaveText("What about duplicates?");
  await button(page, "Cancel").click();
  await expect(button(page, "Retry")).toBeVisible();
  await expect(question).toHaveValue("I would store previous indices.");
  await button(page, "Retry").click();
  await expect(preview).toContainText("What about duplicates?");
  await expect(preview).toBeHidden();
  await expect(page.getByPlaceholder(/Answer follow-up/)).toBeVisible();
  expect((await detail(page, id)).messages.filter(m => m.role === "user").map(m => m.content))
    .toEqual(["Can I use the same index twice", "I would store previous indices."]);
  await button(page, "Debrief").click();
  await expect(button(page, /Confirm & Complete/)).toHaveCount(0);
  await button(page, "Evaluate (AI)").click();
  await expect(page.getByText(/Grading against rubric/)).toBeVisible();
  await expect(preview).toBeHidden();
  await button(page, "Cancel").click();
  await expect(button(page, "Retry")).toBeVisible();
  expect((await detail(page, id)).debrief).toBeNull();
  await button(page, "Retry").click();
  await expect(page.getByText(/Evaluated via LLM/)).toBeVisible();
  const timings = await page.evaluate(() => performance.getEntriesByType("measure")
    .filter(entry => entry.name.startsWith("assistant.")).map(e => [e.name, e.duration]));
  expect(timings.some(([name]) => name === "assistant.first-visible")).toBeTruthy();
  expect(timings.some(([name]) => name === "assistant.complete")).toBeTruthy();
  await page.goto("/settings");
  await button(page, /Offline/).click();
  await button(page, "Save Settings").click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
});

test("Python 2h course roadmap and lesson countdown", async ({ page }) => {
  await page.goto("/library?tab=python-course");
  await expect(page.getByText("12 cards")).toBeVisible();
  await expect(page.getByText("2-Hour Python Syntax Roadmap (120m)")).toBeVisible();
  await expect(page.getByRole("button", { name: /Part 1 · Core Types & Loops/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Part 4 · Stacks, Queues, Heaps & Classes/ })).toBeVisible();

  const start = page.waitForResponse((r) => r.url().endsWith("/api/sessions") && r.status() === 201);
  await page.getByRole("button", { name: "Start" }).first().click();
  expect((await (await start).json()).session.assistLevel).toBe("L1");
  await expect(page).toHaveURL(/\/drills\//);
  await expect(page.getByTitle("Drill countdown")).toContainText("10:00");

});

test("sidebar and navigation chords checkpoint a theory draft before exit", async ({ page }) => {
  const id = await launch(page, "bagu.flash_attention");
  const answer = page.getByPlaceholder(/Write your explanation/);
  const review = page.locator(".rail nav").getByRole("link", { name: "Review" });
  await page.route("**/checkpoint", route => route.fulfill({ status: 503, json: {} }));
  await answer.fill("last thought");
  await review.click();
  await expect(page.getByText(/Draft not saved/)).toBeVisible();
  await expect(answer).toHaveValue("last thought");
  await page.unroute("**/checkpoint");
  await review.click();
  await expect(page).toHaveURL(/\/review$/);
  expect((await detail(page, id)).session.draftAnswer).toBe("last thought");
  await page.goto("/bagu/" + id);
  await expect(answer).toHaveValue("last thought");
  await page.waitForTimeout(1100);
  await answer.fill("saved via keyboard");
  await answer.blur();
  await page.keyboard.press("g");
  await page.keyboard.press("l");
  await expect(page).toHaveURL(/\/library/);
  const { session } = await detail(page, id);
  expect(session.draftAnswer).toBe("saved via keyboard");
  expect(session.elapsedSeconds).toBeGreaterThan(0);
});
