import { expect, test } from "@playwright/test";

for (const width of [1024, 1536]) {
  test(`custom provider labels and keyboard focus stay in their own row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/api/settings", async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: {
        ...await response.json(),
        activeProviderId: null,
        privacyPolicy: "local_only",
        providers: [{
          providerId: "saved", displayName: "Saved endpoint", kind: "openai_compatible",
          baseUrl: "https://example.invalid/v1", model: "example", optedIn: false,
          optedInAt: null, tokenBudget: 6000,
        }],
        providerAuth: { saved: { hasApiKey: true, source: "stored" } },
      } });
    });
    await page.goto("/settings");
    if (width === 1024) await page.getByRole("button", { name: "Switch to Chinese" }).click();
    await page.getByText("Advanced · Ollama and custom providers").click();
    await page.getByRole("button", { name: "Local Ollama" }).click();
    await expect(page.getByLabel("Base URL", { exact: true })).toHaveCount(2);
    const saved = page.getByRole("group", { name: "Saved endpoint" });
    const local = page.getByRole("group", { name: "Local Ollama" });
    for (const row of [saved, local]) {
      for (const name of [/^Base URL$/, /^Model ID$/, /^API Key/]) {
        const field = row.getByLabel(name);
        await row.getByText(name).click();
        await expect(field).toBeFocused();
        await expect(field).toHaveAccessibleName(name);
      }
      await expect(row.getByLabel(/^API Key/)).toHaveAttribute("type", "password");
    }

    const key = local.getByLabel(/^API Key/);
    await local.getByLabel("Base URL").press("Tab");
    await expect(local.getByLabel("Model ID")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(key).toBeFocused();
    const id = await key.getAttribute("id");
    await key.fill("test-only-draft");
    await expect(key).toHaveId(id!);
    await expect(key).not.toHaveAccessibleName(/test-only-draft/);
    await expect(saved.getByText("Saved (local key)")).toBeVisible();
    await saved.getByLabel("Model ID").press("Tab");
    await expect(saved.getByRole("button", { name: "Clear" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(saved.getByText("Saved (local key)")).toBeHidden();
    await expect(saved.getByLabel(/^API Key/)).toHaveValue("");
    await expect(key).toHaveValue("test-only-draft");
  });
}
