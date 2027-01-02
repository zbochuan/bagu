import { expect, test, type Page } from "@playwright/test";
import type { SettingsApiResponse } from "../src/core/assistant-status";

async function readSettings(page: Page): Promise<SettingsApiResponse> {
  const result = await page.request.get("/api/settings");
  expect(result.ok()).toBe(true);
  return result.json();
}

async function saveAndReload(page: Page) {
  const response = page.waitForResponse(r => r.url().endsWith("/api/settings") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Save Settings", exact: true }).click();
  expect((await response).ok()).toBe(true);
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Save Settings", exact: true })).toBeEnabled();
  const settings = await readSettings(page);
  const selected = settings.providers.find(p => p.providerId === settings.activeProviderId);
  return { settings, selected };
}

test("custom cloud sharing requires consent for the selected destination and can be revoked", async ({ page }) => {
  const before = await readSettings(page);
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/settings");
  try {
    const advanced = page.locator("details").filter({ hasText: "Advanced · Ollama and custom providers" });
    if (!await advanced.evaluate(el => el.hasAttribute("open"))) await advanced.locator("summary").click();
    await advanced.getByRole("button", { name: "Cloud Endpoint" }).click();
    const baseUrl = advanced.locator("input[type=text]").nth(await advanced.locator("input[type=text]").count() - 2);
    const consent = advanced.getByRole("checkbox", { name: /I consent/ }).last();
    const first = "https://one.example.invalid/v1";
    const second = "https://two.example.invalid/v1";
    await baseUrl.fill(first);
    await expect(consent).not.toBeChecked();
    const disabled = await saveAndReload(page);
    expect(disabled.selected).toMatchObject({ baseUrl: first, optedIn: false, optedInAt: null });
    expect(disabled.settings).toMatchObject({ privacyPolicy: "local_only", assistantStatus: { mode: "offline" } });
    await expect(consent).not.toBeChecked();
    await expect(page.getByText(/Saving keeps the assistant offline/)).toBeVisible();
    await page.locator(".locale-button").click();
    await expect(page.getByText(/保存后助手将保持离线/)).toBeVisible();
    await page.locator(".locale-button").click();

    await consent.check();
    const shared = await saveAndReload(page);
    expect(shared.selected).toMatchObject({ baseUrl: first, optedIn: true, optedInAt: expect.any(String) });
    expect(shared.settings).toMatchObject({ privacyPolicy: "cloud_minimal", assistantStatus: { mode: "online" } });
    await expect(consent).toBeChecked();
    await page.getByLabel("Retention days").fill("120");
    expect((await saveAndReload(page)).selected?.optedInAt).toBe(shared.selected?.optedInAt);

    await consent.uncheck();
    const revoked = await saveAndReload(page);
    expect(revoked.selected).toMatchObject({ optedIn: false, optedInAt: null });
    expect(revoked.settings).toMatchObject({ privacyPolicy: "local_only", assistantStatus: { mode: "offline" } });
    await expect(consent).not.toBeChecked();

    await page.setViewportSize({ width: 1440, height: 900 });
    await consent.check();
    await saveAndReload(page);
    await baseUrl.fill(second);
    await expect(consent).not.toBeChecked();
    const moved = await saveAndReload(page);
    expect(moved.selected).toMatchObject({ baseUrl: second, optedIn: false, optedInAt: null });
    expect(moved.settings.assistantStatus?.mode).toBe("offline");

    await consent.check();
    await page.getByLabel(/Also include conversation/).check();
    const renewed = await saveAndReload(page);
    expect(renewed.selected).toMatchObject({ baseUrl: second, optedIn: true });
    expect(renewed.settings).toMatchObject({ privacyPolicy: "cloud_full", assistantStatus: { mode: "online" } });

    await advanced.getByRole("button", { name: "Local Ollama", exact: true }).click();
    const local = await saveAndReload(page);
    expect(local.selected).toMatchObject({ kind: "local_ollama", optedIn: true });
    expect(local.settings).toMatchObject({ privacyPolicy: "local_only", assistantStatus: { mode: "online" } });
    await expect(consent).not.toBeChecked();

    await advanced.getByRole("radio", { name: /OpenAI-Compatible Cloud/ }).last().check();
    const reselected = await saveAndReload(page);
    expect(reselected.selected).toMatchObject({ baseUrl: second, optedIn: false, optedInAt: null });
    expect(reselected.settings.assistantStatus?.mode).toBe("offline");
    await baseUrl.fill("http://127.0.0.1:11434/v1");
    const loopback = await saveAndReload(page);
    expect(loopback.selected).toMatchObject({ kind: "openai_compatible", optedIn: true });
    expect(loopback.settings).toMatchObject({ privacyPolicy: "local_only", assistantStatus: { mode: "online" } });
    await baseUrl.fill(first);
    await expect(consent).not.toBeChecked();
    expect((await saveAndReload(page)).settings.assistantStatus?.mode).toBe("offline");
    await page.getByRole("button", { name: /^Offline/ }).click();
    const offline = await saveAndReload(page);
    expect(offline.settings).toMatchObject({ activeProviderId: null, privacyPolicy: "local_only", assistantStatus: { mode: "offline" } });
  } finally {
    const { csrfToken } = await (await page.request.get("/api/csrf")).json();
    const restored = await page.request.post("/api/settings", {
      headers: { "x-bagu-csrf": csrfToken, origin: new URL(page.url()).origin },
      data: before,
    });
    expect(restored.ok()).toBe(true);
  }
});
