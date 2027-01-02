import { expect, test } from "@playwright/test";

test.use({ timezoneId: "UTC" });

test("backup previews count each record type without starting a restore", async ({ page }) => {
  const requests: string[] = [];
  await page.route(/\/api\/(export|import)$/, route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto("/settings");
  const input = page.locator('input[type="file"]');
  const download = page.getByRole("button", { name: "Download current backup" });
  const confirm = page.getByRole("button", { name: "Replace workspace" });
  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  const preview = page.locator('section:has(input[type="file"]) p').filter({ hasText: "2026" });
  const cases = [
    { cards: 2, sessions: 1, messages: 0, reviews: 3, takeaways: undefined,
      expected: "2 cards · 1 session · 0 messages · 3 reviews · 0 takeaways" },
    { cards: 1, sessions: 2, messages: 1, reviews: 1, takeaways: 1,
      expected: "1 card · 2 sessions · 1 message · 1 review · 1 takeaway" },
    { cards: 0, sessions: 0, messages: 3, reviews: 0, takeaways: 2,
      expected: "0 cards · 0 sessions · 3 messages · 0 reviews · 2 takeaways" },
  ];
  for (const row of cases) {
    const records = (n: number) => Array.from({ length: n }, () => ({}));
    await input.setInputFiles({
      name: "backup.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({
        format: "bagu-workspace", version: 1, checksum: "mock", exportedAt: "2026-12-01T08:00:00Z",
        cards: records(row.cards), sessions: records(row.sessions), messages: records(row.messages),
        fsrsReviewLogs: records(row.reviews),
        takeaways: row.takeaways === undefined ? undefined : records(row.takeaways),
      })),
    });
    await expect(preview).toHaveText("12/1/2026, 8:00:00 AM · " + row.expected);
    await expect(download).toBeEnabled();
    await expect(confirm).toBeDisabled();
    if (row.takeaways === undefined) {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.locator(".locale-button").click();
      await expect(preview).toContainText("2026/12/1 08:00:00");
      await page.locator(".locale-button").click();
      await expect(preview).toHaveText("12/1/2026, 8:00:00 AM · " + row.expected);
      await cancel.press("Enter");
    } else {
      await cancel.click();
    }
    await expect(confirm).toHaveCount(0);
    await expect(preview).toHaveCount(0);
    expect(requests).toEqual([]);
  }
});
