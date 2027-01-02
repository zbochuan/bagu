import { expect, test, type Page } from "@playwright/test";

async function mockNotes(page: Page) {
  const card = { cardId: "kv_cache.attention", cardTitle: "Attention with KV Cache", cardType: "ai_coding" };
  const notes = [
    { ...card, id: "keep", note: "Keep this reminder" },
    { ...card, id: "remove", note: "Transpose before merging heads" },
  ];
  const deletes: string[] = [];
  await page.route("**/api/takeaways**", route => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: { takeaways: notes } });
    expect(req.method()).toBe("DELETE");
    const id = new URL(req.url()).searchParams.get("id")!;
    deletes.push(id);
    if (deletes.length === 1) return route.fulfill({ status: 503, json: {} });
    const index = notes.findIndex(note => note.id === id);
    if (index !== -1) notes.splice(index, 1);
    return route.fulfill({ json: { deleted: true } });
  });
  return { notes, deletes };
}

async function retryDeletion(page: Page, deletes: string[]) {
  const trigger = page.getByRole("button", { name: "Delete takeaway" }).nth(1);
  const dialog = page.getByRole("dialog", { name: "Delete this takeaway?" });
  for (const attempt of [1, 2]) {
    await trigger.click();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Delete takeaway" }).press("Enter");
    await expect(dialog).toBeHidden();
    await expect.poll(() => deletes.length).toBe(attempt);
    if (attempt === 1) await expect(trigger).toBeEnabled();
  }
  await expect(page.getByRole("button", { name: "Delete takeaway" })).toHaveCount(1);
  expect(deletes).toEqual(["remove", "remove"]);
}

test("Cram keeps the selected takeaway hidden through confirmation, cancel and retry", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const { notes, deletes } = await mockNotes(page);
  await page.route("**/api/history", route => route.fulfill({ json: {
    sessions: [], weaknesses: [], transferMetric: { assessedCount: 0, confirmedCount: 0 },
    cram: { takeaways: notes, weakCriteria: [], hardCards: [], syntaxLookups: [], generatedAt: "2026-12-31" },
  } }));
  await page.goto("/review");
  await page.getByRole("button", { name: "Cram Mode" }).click();
  await page.getByRole("button", { name: "Quick-Flip" }).click();
  const trigger = page.getByRole("button", { name: "Delete takeaway" }).nth(1);
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Delete this takeaway?" });
  await expect(dialog).toHaveAccessibleDescription(/Hidden note 2.*Attention with KV Cache/);
  await expect(dialog).not.toContainText("Transpose before merging heads");
  await page.keyboard.press("h");
  await page.keyboard.press("c");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.getByText("Click to reveal pitfall note")).toHaveCount(2);
  await page.locator(".locale-button").click();
  await page.getByRole("button", { name: "删除笔记" }).nth(1).click();
  const zhDialog = page.getByRole("dialog", { name: "删除这条笔记？" });
  await expect(zhDialog).toHaveAccessibleDescription(/已遮挡/);
  await expect(zhDialog).not.toContainText("Transpose before merging heads");
  await zhDialog.getByRole("button", { name: "取消" }).click();
  await page.locator(".locale-button").click();
  expect(deletes).toEqual([]);
  await retryDeletion(page, deletes);
  await page.getByRole("button", { name: "Reveal All" }).click();
  await expect(page.getByText("Keep this reminder")).toBeVisible();
});

test("Debrief keeps the unsaved note, rating and manual grade when deleting a saved takeaway", async ({ page }) => {
  const { notes, deletes } = await mockNotes(page);
  const csrf = await page.request.get("/api/csrf");
  const response = await page.request.post("/api/sessions", {
    headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
    data: { cardId: notes[0]!.cardId, mode: "practice" },
  });
  expect(response.status()).toBe(201);
  const { session } = await response.json();
  await page.route("**/api/sessions/" + session.id, async route => {
    const data = await (await route.fetch()).json();
    await route.fulfill({ json: { ...data, takeaways: notes } });
  });
  await page.goto("/coding/" + session.id);
  await page.getByRole("button", { name: "Give Up / Reveal Solution" }).click();
  await page.getByRole("button", { name: "Give Up & Reveal" }).click();
  const draft = page.getByRole("textbox", { name: "Personal takeaway" });
  const grade = page.getByPlaceholder(/Optional note/).first();
  const rating = page.getByRole("button", { name: /^Good\b/ });
  await rating.click();
  await grade.fill("Unsaved grade");
  await draft.fill("Unsaved reminder");
  const trigger = page.getByRole("button", { name: "Delete takeaway" }).nth(1);
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Delete this takeaway?" });
  await expect(dialog).toHaveAccessibleDescription(/Transpose before merging heads/);
  await page.keyboard.press("1");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(trigger).toBeFocused();
  expect(deletes).toEqual([]);
  await retryDeletion(page, deletes);
  await expect(draft).toHaveValue("Unsaved reminder");
  await expect(grade).toHaveValue("Unsaved grade");
  await expect(rating).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Keep this reminder")).toBeVisible();
});
