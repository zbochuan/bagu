import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAppContainer, resetAppContainerForTests } from "@/application/container";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";
import { GET as getCsrf } from "@/app/api/csrf/route";
import { GET as getCards } from "@/app/api/cards/route";
import { GET as getIntake, POST as postIntake } from "@/app/api/cards/intake/route";
import { seedOneCard } from "./seed-card";

const LOCAL_ORIGIN = "http://127.0.0.1:3000";

function makeRequest(
  urlPath: string,
  options?: { method?: string; cookie?: string; csrf?: string; body?: unknown },
): Request {
  const headers = new Headers({ host: "127.0.0.1:3000" });
  if (options?.method === "POST") {
    headers.set("origin", LOCAL_ORIGIN);
    headers.set("content-type", "application/json");
  }
  if (options?.cookie) headers.set("cookie", options.cookie);
  if (options?.csrf) headers.set("x-bagu-csrf", options.csrf);

  return new Request(`${LOCAL_ORIGIN}${urlPath}`, {
    method: options?.method ?? "GET",
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("cards mastery & quick intake API routes", () => {
  let dbHandle: BaguDbHandle;
  let sessionCookie = "";
  let csrfToken = "";

  beforeEach(async () => {
    resetAppContainerForTests();
    dbHandle = await createInitializedDb(":memory:");
    const container = await createAppContainer({ dbHandle });
    await seedOneCard(container);
    const appMod = await import("@/application");
    vi.spyOn(appMod, "getAppContainer").mockResolvedValue(container);

    const csrfRes = await getCsrf(makeRequest("/api/csrf"));
    const body = (await csrfRes.json()) as { csrfToken: string };
    csrfToken = body.csrfToken;
    sessionCookie = (csrfRes.headers.get("set-cookie") ?? "").split(";")[0]!;
  });

  it("returns masteryByCardId and passedIds for non-leetcode types on GET /api/cards", async () => {
    const res = await getCards(makeRequest("/api/cards?type=ai_coding"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      cards: Array<{ id: string }>;
      passedIds: string[];
      masteryByCardId: Record<string, { status: string; passed: boolean }>;
    };
    expect(json.cards).toHaveLength(1);
    expect(json.passedIds).toEqual([]);
    expect(json.masteryByCardId["attention.test"]?.status).toBe("unpracticed");
  });

  it("reports offline AI status on GET /api/cards/intake when no provider is configured", async () => {
    const res = await getIntake(makeRequest("/api/cards/intake"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { aiAvailable: boolean; privacyPolicy: string };
    expect(json.aiAvailable).toBe(false);
    expect(json.privacyPolicy).toBe("local_only");
  });

  it("returns graceful fallback on extract when offline and rejects path traversal slugs on save", async () => {
    const missingCsrf = await postIntake(
      makeRequest("/api/cards/intake", {
        method: "POST",
        body: { action: "extract", rawNotes: "Some long interview notes about attention." },
      }),
    );
    expect(missingCsrf.status).toBe(403);

    const extractRes = await postIntake(
      makeRequest("/api/cards/intake", {
        method: "POST",
        cookie: sessionCookie,
        csrf: csrfToken,
        body: {
          action: "extract",
          rawNotes: "Interview notes about FlashAttention and online softmax rescaling.",
        },
      }),
    );
    expect(extractRes.status).toBe(200);
    const extractJson = (await extractRes.json()) as {
      ok: boolean;
      usedFallback: boolean;
      candidates: unknown[];
    };
    expect(extractJson.ok).toBe(false);
    expect(extractJson.usedFallback).toBe(true);
    expect(extractJson.candidates).toEqual([]);

    const badSaveRes = await postIntake(
      makeRequest("/api/cards/intake", {
        method: "POST",
        cookie: sessionCookie,
        csrf: csrfToken,
        body: {
          action: "save",
          cards: [
            {
              question: "Bad path traversal card",
              keyCriteria: "Point one\nPoint two",
              slug: "../../outside",
            },
          ],
        },
      }),
    );
    expect(badSaveRes.status).toBe(400);
    const badJson = (await badSaveRes.json()) as { code: string };
    expect(badJson.code).toBe("PATH_TRAVERSAL");
  });

  it("rolls back written card files when sync throws an exception", async () => {
    const contentMod = await import("@/infrastructure/content");
    const fakeAbsPath = "/tmp/bagu-rollback-test.md";
    const saveSpy = vi.spyOn(contentMod, "saveQuickIntakeCard").mockReturnValue({
      ok: true,
      card: {
        cardId: "bagu.custom_rollback_test",
        slug: "rollback-test",
        contentPath: "bagu/rollback-test.md",
        absolutePath: fakeAbsPath,
        markdown: "---\n---\n",
      },
    });
    const syncSpy = vi
      .spyOn(contentMod, "syncContentDirectory")
      .mockRejectedValue(new Error("UNIQUE constraint failed: cards.slug"));
    const deleteSpy = vi
      .spyOn(contentMod, "deleteIntakeFileSafe")
      .mockImplementation(() => {});

    try {
      const res = await postIntake(
        makeRequest("/api/cards/intake", {
          method: "POST",
          cookie: sessionCookie,
          csrf: csrfToken,
          body: {
            action: "save",
            cards: [
              {
                question: "Rollback test card",
                keyCriteria: "Point one\nPoint two",
              },
            ],
          },
        }),
      );
      expect(res.status).toBe(500);
      expect(deleteSpy).toHaveBeenCalledWith(fakeAbsPath);
    } finally {
      saveSpy.mockRestore();
      syncSpy.mockRestore();
      deleteSpy.mockRestore();
    }
  });
});
