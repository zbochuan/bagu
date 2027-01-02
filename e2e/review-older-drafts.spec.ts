import { expect, test } from "@playwright/test";

test("Review resumes a draft beyond the recent 50 without replacing a newer attempt on the same card", async ({ page }) => {
  const csrf = await page.request.get("/api/csrf");
  const headers = { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin };
  const ids: string[] = [];
  const post = async (path: string, data: object) => {
    const response = await page.request.post("/api/sessions" + path, { headers, data });
    expect(response.ok(), path).toBeTruthy();
    return response.json();
  };
  try {
    for (let i = 0; i < 51; i++) {
      const { session } = await post("", { cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" });
      ids.push(session.id);
    }
    const first = ids[0]!;
    const latest = ids.at(-1)!;
    await post("/" + first + "/checkpoint", { draftCode: "# my older solution" });
    await post("/" + latest + "/checkpoint", { draftCode: "# my newer solution" });
    const limited = await (await page.request.get("/api/history?limit=50")).json();
    expect(limited.sessions).toHaveLength(50);
    expect(limited.sessions.some(({ session }: { session: { id: string } }) => session.id === first)).toBe(false);

    await page.goto("/review#sessions");
    const resume = (id: string) => page.locator('#sessions a[href="/coding/' + id + '"]')
      .filter({ hasText: /^(Resume|继续练习)$/ });
    await expect(resume(first)).toHaveCount(1);
    const links = await page.locator("#sessions").getByRole("link", { name: "Resume", exact: true })
      .evaluateAll(items => items.map(item => item.getAttribute("href")));
    const expected = ids.map(id => "/coding/" + id);
    expect(links.filter(href => href && expected.includes(href)).sort()).toEqual(expected.sort());
    await resume(first).press("Enter");
    await expect(page).toHaveURL("/coding/" + first);
    await expect(page.locator(".cm-content").first()).toContainText("my older solution");

    await page.getByRole("link", { name: "Back to Review" }).click();
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.locator(".locale-button").click();
    await expect(resume(first)).toHaveText("继续练习");
    await resume(latest).click();
    await expect(page).toHaveURL("/coding/" + latest);
    await expect(page.locator(".cm-content").first()).toContainText("my newer solution");
  } finally {
    // The server's test database is shared across browser contexts.
    for (const id of ids) await post("/" + id + "/discard", {});
  }
});
