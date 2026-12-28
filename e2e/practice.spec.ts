import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import type { SessionDetailData } from "../src/components/lib/ui-types";

const markdown = readFileSync("content/ai-coding/self-attention.md", "utf8");
const solution: string = parse(markdown.split("---")[1]!).solution_code;

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

async function launch(page: Page, cardId: string) {
  const csrf = await (await page.request.get("/api/csrf")).json();
  const response = await page.request.post("/api/sessions", {
    headers: { "x-bagu-csrf": csrf.csrfToken, origin: "http://127.0.0.1:3197" },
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

test("Starter → real Python runner → follow-up → manual grade → FSRS → delete evidence", async ({ page }) => {
  await page.goto("/");
  const start = page.waitForResponse(r => r.url().endsWith("/api/sessions") && r.status() === 201);
  await button(page, "Launch Starter").click();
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
  await button(page, "Offline / Static Rubric").click();
  await expect(page.getByText(/Evaluated via STATIC/)).toBeVisible();
  await button(page, /^pass$/i).first().click();
  await page.getByPlaceholder(/Optional note/).first().fill("My confirmed assessment");
  await button(page, "Hide manual grading").click();
  await button(page, /Good/).click();
  await button(page, /Confirm & Complete/).click();
  await expect(page.getByText(/Saved final rating: GOOD/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("PASS", { exact: true })).toHaveCount(1);
  await expect(page.getByText("My confirmed assessment", { exact: true })).toBeVisible();
  const completed = await detail(page, session.id);
  expect(completed.debrief?.assessments).toEqual(completed.assessments);
  expect(completed.assessments[0]?.verdict).toBe("pass");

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

test("code and follow-up drafts survive immediate pause, reload and give-up", async ({ page }) => {
  const id = await launch(page, "attention.self");
  await replaceCode(page, "# keep me");
  await page.getByPlaceholder(/Answer follow-up/).fill("pending explanation");
  await button(page, "Pause").click();
  await expect(button(page, "Resume")).toBeVisible();
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText("# keep me");
  await expect(page.getByPlaceholder(/Answer follow-up/)).toHaveValue("pending explanation");
  await button(page, "Resume").click();
  await expect(button(page, "Pause")).toBeVisible();
  await replaceCode(page, "# last edit before reveal");
  await button(page, "Give Up / Reveal Solution").click();
  await button(page, "Give Up & Reveal").click();
  await expect(page.getByText(/Reference Solution \(revealed\)/)).toBeVisible();
  const result = await detail(page, id);
  expect(result.session.draftCode).toBe("# last edit before reveal");
  expect(result.snapshot.payload.solution_code.trim()).toBe(solution.trim());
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
  let rejectSave = true;
  await page.route("**/checkpoint", route => rejectSave
    ? route.fulfill({ status: 503, json: { error: "Checkpoint unavailable" } })
    : route.continue());
  await answer.fill("keep this on failed writes");
  await button(page, "End & Reveal Checklist").click();
  await expect(page.getByText(/Checkpoint unavailable/)).toBeVisible();
  await expect(answer).toHaveValue("keep this on failed writes");
  expect((await detail(page, id)).session.stage).toBe("PROMPT");
  rejectSave = false;
  await button(page, "End & Reveal Checklist").click();
  await expect(button(page, "Offline / Static Rubric")).toBeVisible();
  expect((await detail(page, id)).session.draftAnswer).toBe("keep this on failed writes");
});
