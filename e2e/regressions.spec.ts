import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The filled accent is the visual distinction between primary and secondary actions.
const primary = (page: Page) => page.locator("button.bg-accent:visible, a.bg-accent:visible");

test("two due reviews without a plan or draft highlight only the first Start", async ({ page }) => {
  await page.route(/\/api\/command-center(?:\?|$)/, async route => {
    const response = await route.fetch();
    const data = await response.json();
    const dueQueue = ["first", "second"].map(id => ({
      card: { ...data.starterCard, id, title: id, type: "leetcode", difficulty: "easy" },
      reviewItem: { id, targetType: "card" },
      fsrsState: { reps: 0 },
    }));
    const dailyPlan = { ...data.dailyPlan, tasks: [], totalEstimatedMinutes: 0 };
    await route.fulfill({ response, json: { ...data, activeSession: null, dailyPlan, dueQueue } });
  });
  await page.goto("/");
  const starts = page.getByRole("button", { name: "Start", exact: true });
  await expect(starts).toHaveCount(2);
  await expect(primary(page)).toHaveCount(1);
  await expect(starts.first()).toHaveClass(/\bbg-accent\s/);
  await page.route("**/api/sessions", route => route.fulfill({ status: 409, json: {} }));
  const launch = page.waitForRequest("**/api/sessions");
  await starts.first().click();
  expect((await launch).postDataJSON().reviewItemId).toBe("first");
});

test("the most recent visible draft wins, including after filtering", async ({ page }) => {
  await page.route("**/api/cards?type=ai_coding", async route => {
    const response = await route.fetch();
    const data = await response.json();
    const activeDraftsByCardId = Object.fromEntries(data.cards.slice(0, 2).map(
      (card: { id: string }, i: number) => [card.id, {
        sessionId: "draft-" + i, version: 1, mode: "practice", stage: "PROMPT",
        count: 1, elapsedSeconds: 0, updatedAt: new Date(1000 * i).toISOString(),
      }],
    ));
    await route.fulfill({ response, json: { ...data, activeDraftsByCardId } });
  });
  const cards = page.waitForResponse("**/api/cards?type=ai_coding");
  await page.goto("/coding");
  const first = (await (await cards).json()).cards[0];
  await expect(page.getByRole("link", { name: /^Continue Practice draft · / })).toHaveCount(2);
  await expect(primary(page)).toHaveAttribute("href", "/coding/draft-1");
  await page.getByPlaceholder(/Search by title/).fill(first.id);
  await expect(primary(page)).toHaveAttribute("href", "/coding/draft-0");
});

test("opening the Learning checklist keeps Submit Answer primary", async ({ page }) => {
  await page.goto("/");
  const { csrfToken } = await (await page.request.get("/api/csrf")).json();
  const response = await page.request.post("/api/sessions", {
    headers: { "x-bagu-csrf": csrfToken, origin: new URL(page.url()).origin },
    data: { cardId: "bagu.flash_attention", mode: "learning" },
  });
  expect(response.status(), await response.text()).toBe(201);
  const { session } = await response.json();
  await page.goto("/bagu/" + session.id);
  await page.getByRole("button", { name: /Checklist Diff/ }).click();
  await expect(page.getByRole("button", { name: "Finish Session" })).toBeVisible();
  await expect(primary(page)).toHaveAccessibleName("Submit Answer");
  const completion = page.waitForResponse(r => r.url().endsWith("/" + session.id + "/complete"));
  await page.getByRole("button", { name: "Finish Session" }).click();
  const responseBody = await (await completion).json();
  expect(responseBody.session).toMatchObject({ stage: "COMPLETED", userFinalRating: null });
  await expect(page.getByRole("button", { name: "Finish Session" })).toHaveCount(0);
});

const widths = process.env.EXTENDED_DESKTOP === "true" ? [1024, 1152, 1280, 1440, 1536] : [1024, 1536];
for (const width of widths) {
  test("desktop navigation and primary action at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route(/\/api\/command-center(?:\?|$)/, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...await response.json(), activeSession: null, dueQueue: [] } });
    });
    await page.goto("/");
    const action = page.getByRole("button", { name: "Start plan" });
    await expect(primary(page)).toHaveAccessibleName("Start plan");
    await action.hover();
    await action.focus();
    await expect(action).toBeFocused();
    const links = page.locator("nav a");
    await expect(links).toHaveCount(4);
    for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 });
    await expect(action).toBeInViewport({ ratio: 1 });
    const result = await new AxeBuilder({ page }).include("nav").include("button.bg-accent")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(result.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
    await page.getByRole("button", { name: "Switch to Chinese" }).click();
    await expect(page.getByRole("button", { name: "Switch to English UI" })).toBeVisible();
    for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 });
  });
}
