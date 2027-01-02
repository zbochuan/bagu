import { expect, test, type Route } from "@playwright/test";

for (const { cardId, width, zh, skip } of [
  { cardId: "algo.two_sum", width: 1024, zh: false, skip: false },
  { cardId: "attention.self", width: 1440, zh: true, skip: false },
  { cardId: "softmax.stable", width: 1024, zh: false, skip: true },
]) {
  test(`Practice rating shortcuts let Enter ${skip ? "skip by choice" : "confirm Again"} for ${cardId}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1024 ? 768 : 900 });
    const csrf = await page.request.get("/api/csrf");
    const created = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId, mode: "practice" },
    });
    expect(created.status()).toBe(201);
    const { session } = await created.json();
    const path = "/api/sessions/" + session.id;
    const writes: Route[] = [];
    await page.route("**" + path + "/complete", route => { writes.push(route); });
    await page.goto("/coding/" + session.id);
    const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
    await button("Give Up / Reveal Solution").click();
    await button("Give Up & Reveal").click();
    const without = button("Complete without rating");
    const confirm = button(/Confirm & Complete/);
    await expect(without).toBeEnabled();
    if (zh) await page.locator(".locale-button").click();

    if (skip) {
      const field = page.getByRole("textbox", { name: "Personal takeaway" });
      await field.press("2");
      await expect(field).toHaveValue("2");
      const options = page.getByLabel("Editor options");
      await options.press("Enter");
      await page.keyboard.press("4");
      await expect(options).toBeFocused();
      await page.keyboard.press("Escape");
    }
    await expect(confirm).toBeDisabled();
    await without.focus();
    if (zh) {
      await page.keyboard.press("3");
      await expect(confirm).toBeFocused();
      await expect(button(/^Good\b/)).toHaveAttribute("aria-pressed", "true");
    }
    await page.keyboard.press("1");
    await expect(confirm).toBeFocused();
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await expect(confirm).toHaveAccessibleName("Confirm & Complete (again)");
    await expect(confirm).toHaveAttribute("aria-keyshortcuts", "Enter");
    const again = button(/^Again\b/);
    await expect(again).toHaveAttribute("aria-pressed", "true");
    await expect(again).toHaveAttribute("aria-keyshortcuts", "1");
    const preview = await again.locator("span").last().innerText();
    expect(preview).toBeTruthy();
    await expect(confirm).toHaveAccessibleDescription(preview);
    await expect(page.getByText(/Press 1–4|按 1–4/)).toHaveCount(0);

    await page.keyboard.press("Shift+Tab");
    await expect(without).toBeFocused();
    if (!skip) {
      await page.keyboard.press("1");
      await expect(confirm).toBeFocused();
    }
    expect(writes).toHaveLength(0);
    const finished = page.waitForResponse(res => res.url().endsWith(path + "/complete"));
    await page.keyboard.press("Enter");
    await expect.poll(() => writes.length).toBe(1);
    const rating = skip ? null : "again";
    expect(writes[0]!.request().postDataJSON().rating).toBe(rating);
    await page.keyboard.press("4");
    await page.keyboard.press("Enter");
    await writes[0]!.continue();
    expect((await (await finished).json()).reviewLog).toEqual(skip ? null : expect.objectContaining({ sessionId: session.id, rating }));
    await expect(page.getByText(/Saved final rating/)).toBeVisible();
    const detail = await (await page.request.get(path)).json();
    expect(detail.session).toMatchObject({ stage: "COMPLETED", userFinalRating: rating });
    expect(writes).toHaveLength(1);
  });
}
