import { expect, test, type Page } from "@playwright/test";

test.use({ locale: "zh-TW" });

async function checkSwitch(page: Page, language: "en" | "zh", compact = false) {
  const button = page.locator(".rail .locale-button");
  const name = language === "en" ? "Switch to Chinese" : "Switch to English UI";
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  await expect(button).toBeInViewport({ ratio: 1 });
  await button.hover();
  await expect(button).toHaveAccessibleName(name);
  await expect(button).toHaveAttribute("title", name);
  if (compact) {
    await expect(button.locator("span")).toBeHidden();
    await expect(button.locator("svg")).toBeVisible();
  } else {
    await expect(button.locator("span")).toBeVisible();
    await expect(button).toHaveText(language === "en" ? "Chinese" : "English");
    expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  return button;
}

test("Today starts in English and remembers both language choices across reloads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
  const button = await checkSwitch(page, "en");
  await button.press("Enter");
  await expect(button).toBeFocused();
  await checkSwitch(page, "zh");
  await page.reload();
  await checkSwitch(page, "zh");
  await button.click();
  await checkSwitch(page, "en");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
  await checkSwitch(page, "en");
  expect(await page.evaluate(() => localStorage.getItem("bagu.locale"))).toBe("en");
});

test("the compact editor switch names its destination and works from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const csrf = await page.request.get("/api/csrf");
  const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
  const created = await page.request.post("/api/sessions", {
    headers, data: { cardId: "algo.two_sum", mode: "practice" },
  });
  expect(created.status()).toBe(201);
  const { session } = await created.json();
  try {
    const path = "/coding/" + session.id;
    await page.goto(path);
    await expect(page.locator(".cm-content").first()).toBeVisible();
    const button = await checkSwitch(page, "en", true);
    await button.press("Space");
    await checkSwitch(page, "zh", true);
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await checkSwitch(page, "en", true);
    await expect(page).toHaveURL(path);
  } finally {
    const discarded = await page.request.post("/api/sessions/" + session.id + "/discard", { headers, data: {} });
    expect(discarded.ok()).toBeTruthy();
  }
});
