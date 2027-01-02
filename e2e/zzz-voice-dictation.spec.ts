import { expect, test, type Page } from "@playwright/test";
import type { SpeechRecognitionLike } from "../src/components/bagu/speech-helpers";

type FirstStop = "error" | "success" | "pending";

async function openComposer(page: Page, firstStop: FirstStop) {
  await page.addInitScript((firstStop) => {
    let attempt = 0;
    let finishAborted: SpeechRecognitionLike["onend"] = null;
    class LocalSpeech {
      static async available({ processLocally }: { processLocally: boolean }) {
        return processLocally ? "available" : "unavailable";
      }
      onresult: SpeechRecognitionLike["onresult"] = null;
      onerror: SpeechRecognitionLike["onerror"] = null;
      onend: SpeechRecognitionLike["onend"] = null;
      lang = "";
      local = false;
      get processLocally() { return this.local; }
      set processLocally(value: boolean) { this.local = value; }

      start() {
        if (!this.local) throw new Error("Expected on-device dictation");
        Object.assign(window, { lastSpeechLanguage: this.lang });
        attempt++;
        this.onresult?.({
          resultIndex: 0,
          results: [
            { isFinal: true, 0: { transcript: "Confirmed." } },
            { isFinal: false, 0: { transcript: "Interim words" } },
          ],
        });
        // An earlier recognizer can finish shutting down during a retry.
        finishAborted?.();
      }
      stop() {
        if (attempt === 1 && firstStop === "pending") return;
        if (attempt === 1 && firstStop === "error") {
          this.onerror?.({ error: "audio-capture" });
        } else {
          this.onresult?.({
            resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "Last sentence." } }],
          });
        }
        this.onend?.();
      }
      abort() {
        finishAborted = this.onend;
        this.onerror?.({ error: "aborted" });
      }
    }
    Object.assign(window, { SpeechRecognition: LocalSpeech });
  }, firstStop);

  const csrf = await page.request.get("/api/csrf");
  const response = await page.request.post("/api/sessions", {
    headers: { "x-bagu-csrf": (await csrf.json()).csrfToken, origin: new URL(csrf.url()).origin },
    data: { cardId: "bagu.flash_attention", mode: "practice" },
  });
  expect(response.status()).toBe(201);
  const { session } = await response.json();
  const answers: string[] = [];
  page.on("request", request => {
    if (request.url().endsWith("/answer")) answers.push(request.postDataJSON().answer);
  });
  await page.goto("/bagu/" + session.id);
  const draft = page.getByPlaceholder(/Write your explanation/);
  const mic = page.getByRole("button", { name: "Hold to Speak" });
  const finish = page.getByRole("button", { name: "Finish & Submit" });
  await draft.fill("Typed.");
  return { draft, mic, finish, answers };
}

async function startRecording(page: Page, firstStop: FirstStop) {
  const composer = await openComposer(page, firstStop);
  const { mic, draft } = composer;
  await mic.press("Enter");
  await expect(draft).toHaveValue("Typed. Confirmed.");
  await expect(page.getByText(/Interim words/)).toBeVisible();
  return composer;
}

for (const [locale, width, height] of [["zh-TW", 1024, 768], ["en-US", 1536, 960]] as const) {
  test.describe(`Browser locale ${locale} at ${width}px`, () => {
    test.use({ locale, viewport: { width, height } });
    test("dictation language is labelled in the UI language and switches independently", async ({ page }) => {
      const { draft, mic, answers } = await openComposer(page, "success");
      const toggle = page.locator("form button").filter({ hasText: /^(EN|ZH|中文)$/ });
      const check = async (chinese: boolean, ui: "en" | "zh") => {
        const name = ui === "en"
          ? chinese ? "ZH · Chinese dictation. Switch to English." : "EN · English dictation. Switch to Chinese."
          : chinese ? "ZH · 中文听写，切换到英语" : "EN · 英语听写，切换到中文";
        await expect(page.locator("html")).toHaveAttribute("lang", ui);
        await expect(toggle).toHaveText(chinese ? "ZH" : "EN");
        await expect(toggle).toHaveAccessibleName(name);
        await expect(toggle).toHaveAttribute("title", name);
        await toggle.hover();
        await expect(toggle).toBeInViewport({ ratio: 1 });
        await expect(mic).toBeInViewport({ ratio: 1 });
      };
      const initialChinese = locale === "zh-TW";
      await check(initialChinese, "en");
      await toggle.press("Enter");
      await expect(toggle).toBeFocused();
      await check(!initialChinese, "en");
      await page.locator(".locale-button").click();
      await check(!initialChinese, "zh");
      await expect(draft).toHaveValue("Typed.");
      await mic.press("Enter");
      await expect(toggle).toBeDisabled();
      expect(await page.evaluate(() => Reflect.get(window, "lastSpeechLanguage")))
        .toBe(initialChinese ? "en-US" : "zh-CN");
      await page.getByRole("button", { name: "Listening…" }).press("Space");
      await expect(toggle).toBeEnabled();
      await toggle.press("Space");
      await check(initialChinese, "zh");
      await expect(draft).toHaveValue("Typed. Confirmed. Last sentence.");
      expect(answers).toEqual([]);
    });
  });
}

test("failed Finish & Submit keeps the editable draft and does not submit a later recording", async ({ page }) => {
  const { draft, mic, finish, answers } = await startRecording(page, "error");
  await finish.click();
  await expect(page.getByText(/No microphone detected/)).toBeVisible();
  await expect(page.getByText(/Interim words/)).toHaveCount(0);
  await expect(draft).toHaveValue("Typed. Confirmed.");
  await expect(draft).toBeEditable();
  await draft.fill("Typed. Confirmed. Edited.");
  await mic.click();
  expect(answers).toEqual([]);
  await expect(finish).toBeVisible();
  const saved = page.waitForResponse(r => r.url().endsWith("/checkpoint") && r.ok()
    && r.request().postDataJSON().draftAnswer?.endsWith("Last sentence."));
  await page.getByRole("button", { name: "Listening…" }).click();
  const expected = "Typed. Confirmed. Edited. Confirmed. Last sentence.";
  await expect(draft).toHaveValue(expected);
  await saved;
  expect(answers).toEqual([]);
  await page.reload();
  await expect(draft).toHaveValue(expected);
});

test("explicit keyboard submit includes the final recognition result exactly once", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const { draft, answers } = await startRecording(page, "success");
  await draft.press("ControlOrMeta+Enter");
  await expect(draft).toHaveValue("");
  expect(answers).toEqual(["Typed. Confirmed. Last sentence."]);
});

test("pausing while finalizing cancels submission, including after resume and release outside the mic", async ({ page }) => {
  const { draft, mic, finish, answers } = await startRecording(page, "pending");
  await finish.click();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(draft).toHaveValue("Typed. Confirmed.");
  await page.clock.install();
  await mic.hover();
  await page.mouse.down();
  await expect(finish).toBeVisible();
  await page.clock.fastForward(300);
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await expect(mic).toBeVisible();
  await expect(draft).toHaveValue("Typed. Confirmed. Confirmed. Last sentence.");
  expect(answers).toEqual([]);
});
