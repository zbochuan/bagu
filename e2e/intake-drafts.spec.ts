import { expect, test, type Locator, type Page } from "@playwright/test";
import type { QuickIntakeCardInput } from "../src/core/content/intake-types";

const notes = "面试笔记：聊了缓存和注意力的区别。";
const candidates = [
  { question: "Why cache keys?", keyCriteria: "Reduce repeated work" },
  { question: "How does attention scale?", keyCriteria: "Explain sequence length" },
];

async function openIntake(page: Page, failFirstSave = false) {
  const attempts: QuickIntakeCardInput[][] = [];
  await page.route("**/api/cards/intake", route => {
    const request = route.request();
    if (request.method() === "GET") {
      return route.fulfill({ json: { aiAvailable: true, providerName: "Mock" } });
    }
    const body = request.postDataJSON();
    if (body.action === "extract") {
      return route.fulfill({ json: { ok: true, candidates } });
    }
    attempts.push(body.cards);
    if (failFirstSave && attempts.length === 1) {
      return route.fulfill({ status: 503, json: { error: "Try saving again" } });
    }
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/library?tab=theory");
  const add = page.getByRole("button", { name: "Add question" });
  await add.click();
  const dialog = page.getByRole("dialog", { name: /Quick Intake/ });
  const button = (name: string) => dialog.getByRole("button", { name, exact: true });
  const raw = dialog.getByPlaceholder(/Paste rough interview/);
  const question = dialog.getByPlaceholder(/Why does RMSNorm/);
  const criteria = dialog.getByPlaceholder(/Re-scaling invariance/);
  const reference = dialog.getByPlaceholder(/Key intuition/);
  const slug = dialog.getByPlaceholder("auto-generated");
  const extract = async () => {
    await button("Paste Notes (AI)").click();
    await raw.fill(notes);
    await button("Extract Candidate Cards").click();
    await expect(dialog.getByRole("checkbox")).toHaveCount(2);
  };
  const manual = async () => {
    await button("Offline 3-Field Form").click();
    await question.fill("Describe a queue.");
    await criteria.fill("First in, first out.");
    await reference.fill("Compare with stacks.");
    await slug.fill("queue-basics");
  };
  const saveAndReopen = async (save: Locator) => {
    const refresh = page.waitForResponse(r => r.url().endsWith("/api/cards?type=bagu") && r.ok());
    await save.click();
    await expect(dialog).toBeHidden();
    await refresh;
    await add.click();
    await expect(dialog).toBeVisible();
  };
  return { dialog, button, raw, question, criteria, reference, slug, extract, manual, saveAndReopen, attempts };
}

test("saving a manual question keeps pasted notes, edits and candidate selection", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const form = await openIntake(page);
  await form.extract();
  const second = form.dialog.getByLabel("Select candidate 2");
  await second.uncheck();
  const edited = form.dialog.getByLabel("Candidate 2 criteria");
  await edited.fill("Describe quadratic cost.");
  await form.manual();
  await form.saveAndReopen(form.button("Create & Sync Card"));
  expect(form.attempts).toMatchObject([[{ question: "Describe a queue." }]]);
  for (const field of [form.question, form.criteria, form.reference, form.slug]) {
    await expect(field).toHaveValue("");
  }
  await form.button("Paste Notes (AI)").click();
  await expect(form.raw).toHaveValue(notes);
  await expect(edited).toHaveValue("Describe quadratic cost.");
  await expect(second).not.toBeChecked();
});

test("retrying a partial save keeps the manual draft and remaining candidate with its notes", async ({ page }) => {
  const form = await openIntake(page, true);
  await form.manual();
  await form.extract();
  await form.dialog.getByLabel("Candidate 2 question").fill("Edited question");
  await form.dialog.getByLabel("Select candidate 2").uncheck();
  const save = form.button("Save Selected Cards");
  await save.click();
  await expect(form.dialog.getByText("Try saving again")).toBeVisible();
  await expect(form.dialog.getByLabel("Candidate 2 question")).toHaveValue("Edited question");
  await form.saveAndReopen(save);
  expect(form.attempts).toEqual([[candidates[0]], [candidates[0]]]);
  await expect(form.raw).toHaveValue(notes);
  await expect(form.dialog.getByRole("checkbox")).toHaveCount(1);
  await expect(form.dialog.getByLabel("Candidate 1 question")).toHaveValue("Edited question");
  await expect(save).toBeDisabled();
  await form.dialog.getByLabel("Select candidate 1").check();
  await form.saveAndReopen(save);
  expect(form.attempts[2]).toMatchObject([{ question: "Edited question" }]);
  await expect(form.raw).toHaveValue("");
  await expect(form.dialog.getByRole("checkbox")).toHaveCount(0);
  await form.button("Offline 3-Field Form").click();
  await expect(form.question).toHaveValue("Describe a queue.");
  await expect(form.criteria).toHaveValue("First in, first out.");
  await expect(form.reference).toHaveValue("Compare with stacks.");
  await expect(form.slug).toHaveValue("queue-basics");
});

test("saving all candidates keeps new notes typed since extraction", async ({ page }) => {
  const form = await openIntake(page);
  await form.extract();
  await form.raw.fill("New draft for another question.");
  await form.saveAndReopen(form.button("Save Selected Cards"));
  expect(form.attempts).toEqual([candidates]);
  await expect(form.raw).toHaveValue("New draft for another question.");
  await expect(form.dialog.getByRole("checkbox")).toHaveCount(0);
});
