import { expect, test, type Page, type Route } from "@playwright/test";

const notes = "Explain how KV caching changes inference.";
const unavailable = { status: 503, json: { error: "Please try again" } };

async function openIntake(page: Page) {
  const pending: Route[] = [];
  await page.route("**/api/cards/intake", route => {
    if (route.request().method() === "GET") {
      return route.fulfill({ json: { aiAvailable: true, providerName: "Test" } });
    }
    pending.push(route);
  });
  await page.goto("/library?tab=theory");
  const add = page.getByRole("button", { name: "Add question" });
  await add.click();
  const dialog = page.getByRole("dialog", { name: /Quick Intake/ });
  const button = (name: string) => dialog.getByRole("button", { name, exact: true });
  const manual = button("Offline 3-Field Form");
  const ai = button("Paste Notes (AI)");
  const raw = dialog.getByPlaceholder(/Paste rough interview/);
  const question = dialog.getByPlaceholder(/Why does RMSNorm/);
  const nextRequest = async (index: number) => {
    await expect.poll(() => pending.length).toBe(index + 1);
    return pending[index]!;
  };
  const expectLocked = async () => {
    await expect(manual).toBeDisabled();
    await expect(ai).toBeDisabled();
    await expect(button("Close")).toBeDisabled();
    await expect(button("Cancel")).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
  };
  return { pending, dialog, button, add, ai, raw, question, nextRequest, expectLocked };
}

test("manual intake blocks duplicate submits and keeps the draft available for retry", async ({ page }) => {
  const { pending, dialog, button, add, question, nextRequest, expectLocked } = await openIntake(page);
  const criteria = dialog.getByPlaceholder(/Re-scaling/);
  const create = button("Create & Sync Card");
  await question.fill("What does a KV cache store?");
  await criteria.fill("Keys and values");
  await question.press("Enter");
  const first = await nextRequest(0);
  await expect(question).toBeDisabled();
  await expect(criteria).toBeDisabled();
  await expect(create).toBeDisabled();
  await expectLocked();
  await dialog.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
  await first.fulfill(unavailable);
  await expect(dialog.getByText("Please try again")).toBeVisible();
  await expect(question).toHaveValue("What does a KV cache store?");
  await expect(criteria).toHaveValue("Keys and values");
  await criteria.fill("Previous keys and values");
  await create.click();
  const retry = await nextRequest(1);
  expect(retry.request().postDataJSON()).toMatchObject({
    action: "save", cards: [{ question: "What does a KV cache store?", keyCriteria: "Previous keys and values" }],
  });
  await retry.fulfill({ json: { ok: true } });
  await expect(dialog).toBeHidden();
  await add.click();
  await expect(question).toHaveValue("");
  expect(pending).toHaveLength(2);
});

test("extraction and candidate saves run one at a time and keep unsaved edits", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const { pending, dialog, button, ai, raw, nextRequest, expectLocked } = await openIntake(page);
  await ai.click();
  await raw.fill(notes);
  const extract = button("Extract Candidate Cards");
  const save = button("Save Selected Cards");
  await extract.click();
  const extraction = await nextRequest(0);
  expect(extraction.request().postDataJSON()).toEqual({ action: "extract", rawNotes: notes });
  await expect(raw).toBeDisabled();
  await expect(extract).toBeDisabled();
  await expectLocked();
  const candidates = ["Keys", "Values"].map(question => ({ question, keyCriteria: "Shape" }));
  await extraction.fulfill({ json: { ok: true, candidates } });
  const candidate = dialog.getByLabel("Candidate 1 question");
  await candidate.fill("Keys shape?");
  await dialog.getByLabel("Candidate 2 question").fill("Unsaved edit");
  await dialog.getByLabel("Select candidate 2").uncheck();
  await extract.click();
  const secondExtraction = await nextRequest(1);
  await expect(candidate).toBeDisabled();
  await expect(save).toBeDisabled();
  await secondExtraction.fulfill({ status: 503, json: { error: "Extraction unavailable" } });
  await expect(dialog.getByText("Extraction unavailable")).toBeVisible();
  await expect(extract).toBeEnabled();
  await expect(candidate).toHaveValue("Keys shape?");
  await save.click();
  const first = await nextRequest(2);
  await expectLocked();
  await expect(candidate).toBeDisabled();
  await expect(dialog.getByLabel("Select candidate 2")).toBeDisabled();
  await expect(button("Remove candidate").first()).toBeDisabled();
  await expect(raw).toBeDisabled();
  await expect(save).toBeDisabled();
  await expect(extract).toBeDisabled();
  await first.fulfill(unavailable);
  await expect(dialog.getByText("Please try again")).toBeVisible();
  await expect(candidate).toHaveValue("Keys shape?");
  await expect(dialog.getByLabel("Candidate 2 question")).toHaveValue("Unsaved edit");
  await expect(raw).toHaveValue(notes);
  await expect(dialog.getByLabel("Select candidate 2")).not.toBeChecked();
  await candidate.fill("Edited before retry");
  await save.click();
  const retry = await nextRequest(3);
  expect(retry.request().postDataJSON()).toEqual({
    action: "save", cards: [{ question: "Edited before retry", keyCriteria: "Shape" }],
  });
  await retry.fulfill({ json: { ok: true } });
  await expect(dialog).toBeHidden();
  expect(pending).toHaveLength(4);
});
