import { expect, test, type Page } from "@playwright/test";

async function save(page: Page) {
  const response = page.waitForResponse(r => r.url().endsWith("/api/settings") && r.request().method() === "POST");
  await page.getByRole("button", { name: /^(Save Settings|保存设置)$/ }).click();
  return response;
}

for (const { width, zh, savedKey } of [
  { width: 1536, zh: false, savedKey: false },
  { width: 1024, zh: true, savedKey: true },
]) {
  test(`removing a provider drops its invalid key draft on save retry at ${width}px`, async ({ page }) => {
    const before = await (await page.request.get("/api/settings")).json();
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/settings");
    try {
      if (zh) await page.getByRole("button", { name: "Switch to Chinese" }).click();
      const mode = page.getByLabel(zh ? "默认模式" : "Default mode");
      const local = page.getByRole("group", { name: "Local Ollama" });
      const other = page.getByRole("group", { name: "OpenAI-Compatible Cloud" });
      const key = local.getByLabel(/^API Key/);
      const saved = page.getByText(zh ? "设置已保存。" : "Settings saved.");
      await page.getByText("Advanced · Ollama and custom providers").click();
      await page.getByRole("button", { name: "Local Ollama" }).click();
      if (savedKey) {
        await key.fill("test-only-previous-key");
        expect((await save(page)).status()).toBe(200);
        await expect(local.getByText("Saved (local key)")).toBeVisible();
        await page.getByRole("button", { name: "Cloud Endpoint" }).click();
        await other.getByLabel("Base URL").fill("https://example.invalid/v1");
        await other.getByLabel(/^API Key/).fill("test-only-other-key");
        await local.getByRole("radio").check();
      }
      await mode.selectOption("learning");
      await key.fill("x".repeat(513));
      const failed = await save(page);
      expect(failed.status()).toBe(400);
      await expect(page.locator("header").getByRole("alert")).toBeVisible();
      const removedId = failed.request().postDataJSON().activeProviderId;
      await expect(key).toHaveValue("x".repeat(513));
      const remove = local.getByTitle("Remove provider");
      await remove.hover();
      if (zh) await remove.press("Enter");
      else await remove.click();
      await expect(local).toHaveCount(0);
      await expect(mode).toHaveValue("learning");

      const retry = await save(page);
      expect(retry.status()).toBe(200);
      const body = retry.request().postDataJSON();
      expect(body.providerApiKeys[removedId]).toBeNull();
      expect(body.activeProviderId).toBeNull();
      await expect(saved).toBeVisible();
      await page.reload();
      await expect(mode).toHaveValue("learning");
      await page.getByText("Advanced · Ollama and custom providers").click();
      await expect(local).toHaveCount(0);
      if (savedKey) {
        await expect(other.getByText("Saved (local key)")).toBeVisible();
        expect(Object.values(body.providerApiKeys)).toContain("test-only-other-key");
      }
    } finally {
      const { csrfToken } = await (await page.request.get("/api/csrf")).json();
      const restored = await page.request.post("/api/settings", {
        headers: { "x-bagu-csrf": csrfToken, origin: new URL(page.url()).origin },
        data: before,
      });
      expect(restored.ok()).toBe(true);
    }
  });
}
