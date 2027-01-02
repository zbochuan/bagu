import { expect, test, type Page } from "@playwright/test";

const category = "/library?tab=algorithms";
const twoSum = category + "&card=algo.two_sum";
const key = "bagu.library.v1.algorithms";

async function post(page: Page, path: string, data: object) {
  const csrf = await page.request.get("/api/csrf");
  const response = await page.request.post("/api/sessions" + path, {
    headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
    data,
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

for (const resume of [false, true]) {
  test(`${resume ? "Resume Draft" : "Start"} from a card link returns to the chosen row and preserves the category`, async ({ page }) => {
    if (resume) await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(category);
    const row = page.locator('[id="question-algo.two_sum"]');
    const search = page.getByRole("searchbox");
    await row.locator("..").locator(".topic").click();
    await expect(row).toBeHidden();
    await search.fill("unmatched saved filter");
    await expect(page.getByText("No cards match these filters.")).toBeVisible();

    let id: string | undefined;
    try {
      if (resume) {
        await page.locator(".locale-button").click();
        id = (await post(page, "", { cardId: "algo.two_sum", mode: "practice" })).session.id;
      } else {
        // Another test may have left an older draft in the shared test database.
        await page.route("**/api/cards?type=leetcode", async route => {
          const data = await (await route.fetch()).json();
          await route.fulfill({ json: { ...data, activeDraftsByCardId: {} } });
        }, { times: 1 });
      }
      // The learner can also choose a different row after following the link.
      await page.goto(resume ? category + "&card=algo.three_sum" : twoSum);
      const draft = row.getByRole("link", { name: resume ? "继续练习 · Two Sum" : /^Continue (Learning|Practice) draft · Two Sum$/ });
      const target = resume ? page.locator('[id="question-algo.three_sum"]') : row;
      await expect(target.locator(".launch")).toBeFocused();
      await page.evaluate(k => {
        sessionStorage.setItem(k + ".focus", "algo.three_sum");
        sessionStorage.setItem(k + ".y", "917");
      }, key);
      if (resume) {
        await expect(draft).toHaveAttribute("href", "/coding/" + id);
        await draft.click();
      } else {
        const started = page.waitForResponse("**/api/sessions");
        await row.getByRole("button", { name: "Start", exact: true }).press("Enter");
        id = (await (await started).json()).session.id;
      }
      await expect(page).toHaveURL("/coding/" + id);
      const back = page.getByRole("link", { name: resume ? "返回题库" : "Back to Library" });
      await expect(back).toHaveAttribute("href", twoSum);
      await back.click();
      await expect(page).toHaveURL(twoSum);
      await expect(draft).toBeFocused();
      await expect(draft).toBeInViewport();
      await expect(draft).toHaveAttribute("href", "/coding/" + id);
      expect(await page.evaluate(k => [
        sessionStorage.getItem(k + ".focus"), sessionStorage.getItem(k + ".y"),
      ], key)).toEqual(["algo.three_sum", "917"]);

      await page.locator('.library-tabs [aria-pressed="true"]').click();
      await expect(page).toHaveURL(category);
      await expect(search).toHaveValue("unmatched saved filter");
      await search.clear();
      await expect(page.locator('.topic[aria-expanded="false"]')).toHaveCount(1);
      await expect(row).toBeHidden();
    } finally {
      if (id) await post(page, "/" + id + "/discard", {});
    }
  });
}

test("stored return links accept only known destinations and canonical card links", async ({ page }) => {
  const { session } = await post(page, "", { cardId: "algo.two_sum", mode: "practice" });
  try {
    await page.goto(category);
    const course = "/library?tab=python-course";
    const supported = ["/", "/review", "/library", course, course + "&card=pycourse.04_dicts_lookup"];
    const rejected = ["//example.invalid", "/library?tab=other", category + "&card=..%2Fsettings", twoSum + "&extra=1"];
    for (const path of [...supported, ...rejected]) {
      await page.evaluate(({ id, path }) => sessionStorage.setItem("bagu.origin.v1." + id, path),
        { id: session.id, path });
      await page.goto("/coding/" + session.id);
      await expect(page.locator(".cm-content").first()).toBeVisible();
      await expect(page.getByRole("link", { name: /^Back to / })).toHaveAttribute("href",
        supported.includes(path) ? path : category);
    }
  } finally {
    await post(page, "/" + session.id + "/discard", {});
  }
});
