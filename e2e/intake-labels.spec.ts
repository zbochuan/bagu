import { expect, test, type Locator } from "@playwright/test";

async function checkLabel(dialog: Locator, field: Locator, label: string, required: boolean) {
  await dialog.getByText(label, { exact: true }).click();
  const count = await field.evaluate((input: HTMLInputElement | HTMLTextAreaElement) => input.labels?.length);
  expect(count, label).toBe(1);
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleName(label);
  await expect(field).toHaveJSProperty("required", required);
}

for (const width of [1024, 1536]) {
  test(`Quick Intake labels focus the matching draft fields at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/api/cards/intake", route => route.fulfill({ json: { aiAvailable: false } }));
    await page.goto("/library");
    if (width === 1024) await page.getByRole("button", { name: "Switch to Chinese" }).click();
    await page.getByRole("button", { name: "Add question" }).click();
    const dialog = page.getByRole("dialog", { name: /Quick Intake/ });
    const ai = dialog.getByRole("button", { name: "Paste Notes (AI)" });
    const manual = dialog.getByRole("button", { name: "Offline 3-Field Form" });
    const question = dialog.getByPlaceholder(/Why does RMSNorm/);
    const criteria = dialog.getByPlaceholder(/Re-scaling/);
    const reference = dialog.getByPlaceholder(/Key intuition/);
    const raw = dialog.getByPlaceholder(/Paste rough interview/);
    const criteriaLabel = "2. Key Scoring Criteria (one per line) *";
    await ai.click();
    await checkLabel(dialog, raw, "Paste raw interview notes (Nowcoder / post-interview memory dump)", false);
    await raw.fill("Notes about attention");
    await manual.click();
    await checkLabel(dialog, question, "1. Interview Question *", true);
    await question.fill("How does attention work?");
    await question.press("Tab");
    await expect(criteria).toBeFocused();
    await checkLabel(dialog, criteria, criteriaLabel, true);
    await criteria.fill("Score\n\nNormalize");
    await expect(criteria).toHaveAccessibleName(criteriaLabel);
    await expect(criteria).toHaveAccessibleDescription("2/12");
    await checkLabel(dialog, reference, "3. Reference Notes / Talking Points (optional, hidden until hint/debrief)", false);
    await reference.fill("Softmax");
    await ai.click();
    await expect(raw).toHaveValue("Notes about attention");
    await manual.click();
    await expect(question).toHaveValue("How does attention work?");
    await expect(criteria).toHaveValue("Score\n\nNormalize");
    await expect(reference).toHaveValue("Softmax");
  });
}
