import { expect, test } from "@playwright/test";

// Each card starts unseen in the seeded workspace, even when the suite runs serially.
for (const { width, height, cardId, key, rating, delay } of [
  { width: 1024, height: 768, cardId: "algo.trap", key: "1", rating: "Again", delay: "1m" },
  { width: 1440, height: 900, cardId: "algo.can_jump", key: "2", rating: "Hard", delay: "5m30s" },
]) {
  test(`Review delays from preview to saved attempt at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const csrf = await page.request.get("/api/csrf");
    const response = await page.request.post("/api/sessions", {
      headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
      data: { cardId, mode: "practice", assistLevel: "L2" },
    });
    expect(response.status()).toBe(201);
    const { session } = await response.json();
    const path = "/coding/" + session.id;
    await page.goto(path);
    const button = (name: string) => page.getByRole("button", { name: new RegExp("^" + name) });
    await button("Give Up / Reveal Solution").click();
    await button("Give Up & Reveal").click();

    for (const prefix of ["next ", "下次 "]) {
      for (const [label, interval] of [["Again", "1m"], ["Hard", "5m30s"], ["Good", "10m"]] as const) {
        const choice = button(label);
        const preview = choice.getByText(prefix + interval, { exact: true });
        await expect(preview).toBeVisible();
        expect(await preview.evaluate(node =>
          node.scrollWidth <= node.clientWidth &&
          node.clientHeight <= parseFloat(getComputedStyle(node).lineHeight) + 1
        )).toBe(true);
        expect(await choice.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      }
      await expect(button("Easy")).toContainText(/\d+d$/);
      await page.locator(".locale-button").click();
    }
    await button("Again").press(key);
    await expect(button(rating)).toHaveAttribute("aria-pressed", "true");
    await button("Confirm & Complete").click();
    const saved = page.getByText("New → " + delay, { exact: true });
    await expect(saved).toBeVisible();
    await page.reload();
    await expect(saved).toBeVisible();
    await expect(button("Again")).toHaveCount(0);

    await page.goto("/review");
    const link = page.locator(`a[href="${path}"]`);
    await expect(link.locator("..")).toContainText(`FSRS: ${rating.toUpperCase()} (+${delay})`);
    await link.click();
    await expect(saved).toBeVisible();
    await page.locator(".locale-button").click();
    await expect(page.getByText("新题 → " + delay, { exact: true })).toBeVisible();
  });
}
