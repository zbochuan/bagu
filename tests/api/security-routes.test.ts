import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";
import {
  SESSION_COOKIE_NAME,
} from "@/infrastructure/security/request-guard";
import type { AppContainer } from "@/application";
import { seedOneCard } from "./seed-card";
import { LOCAL_ORIGIN, extractCookiePair, makeRequest } from "./request-helpers";

let testContainer: AppContainer;
let dbHandle: BaguDbHandle;

vi.mock("@/application", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/application")>();
  return {
    ...actual,
    getAppContainer: async () => testContainer,
  };
});

import { GET as getCsrf } from "@/app/api/csrf/route";
import { GET as getCommandCenter } from "@/app/api/command-center/route";
import { GET as getCards } from "@/app/api/cards/route";
import { GET as getCheatsheets } from "@/app/api/cheatsheets/route";
import { GET as getHistory } from "@/app/api/history/route";
import { GET as getSettings, POST as postSettings } from "@/app/api/settings/route";
import { POST as postSettingsTest } from "@/app/api/settings/test/route";
import { POST as postImport } from "@/app/api/import/route";
import { POST as postSignIn } from "@/app/api/chatgpt/route";
import { POST as postClaude } from "@/app/api/claude/route";
import { GET as getExport } from "@/app/api/export/route";
import { POST as postSync } from "@/app/api/sync/route";
import { POST as postStartSession } from "@/app/api/sessions/route";
import { GET as getSession } from "@/app/api/sessions/[id]/route";
import { POST as postCheckpoint } from "@/app/api/sessions/[id]/checkpoint/route";
import { POST as postObserve } from "@/app/api/sessions/[id]/observe/route";
import { POST as postRun } from "@/app/api/sessions/[id]/run/route";
import { POST as postHint } from "@/app/api/sessions/[id]/hint/route";
import { POST as postAnswer } from "@/app/api/sessions/[id]/answer/route";
import { POST as postGiveUp } from "@/app/api/sessions/[id]/give-up/route";
import { POST as postPause } from "@/app/api/sessions/[id]/pause/route";
import { POST as postResume } from "@/app/api/sessions/[id]/resume/route";
import { POST as postEvaluate } from "@/app/api/sessions/[id]/evaluate/route";
import { POST as postComplete } from "@/app/api/sessions/[id]/complete/route";
import { POST as postWeakness } from "@/app/api/weaknesses/[id]/route";
import { POST as postEvidenceDelete } from "@/app/api/evidence/delete/route";
import { createAppContainer } from "@/application";

describe("BFF API security & mutating route guards", () => {
  let sessionCookie = "";
  let csrfToken = "";

  beforeAll(async () => {
    dbHandle = await createInitializedDb(":memory:");
    testContainer = await createAppContainer({ dbHandle });
    await seedOneCard(testContainer);

    const csrfRes = await getCsrf(makeRequest("/api/csrf"));
    expect(csrfRes.status).toBe(200);
    const setCookie = csrfRes.headers.get("set-cookie");
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    sessionCookie = extractCookiePair(setCookie);
    const body = (await csrfRes.json()) as { csrfToken: string };
    expect(body.csrfToken).toBeTruthy();
    csrfToken = body.csrfToken;
  });

  afterAll(() => {
    dbHandle.close();
  });

  const mutatingCases: Array<{
    name: string;
    path: string;
    invoke: (req: Request) => Promise<Response>;
    body?: Record<string, unknown>;
  }> = [
    { name: "POST /api/import", path: "/api/import", invoke: postImport, body: {} },
    { name: "POST /api/chatgpt", path: "/api/chatgpt", invoke: postSignIn, body: {} },
    { name: "POST /api/claude", path: "/api/claude", invoke: postClaude, body: {} },
    { name: "POST /api/sync", path: "/api/sync", invoke: (r) => postSync(r), body: {} },
    {
      name: "POST /api/sessions",
      path: "/api/sessions",
      invoke: (r) => postStartSession(r),
      body: { cardId: "attention.test" },
    },
    {
      name: "POST /api/sessions/[id]/checkpoint",
      path: "/api/sessions/s1/checkpoint",
      invoke: (r) => postCheckpoint(r, { params: Promise.resolve({ id: "s1" }) }),
      body: { draftCode: "x=1" },
    },
    {
      name: "POST /api/sessions/[id]/observe",
      path: "/api/sessions/s1/observe",
      invoke: (r) => postObserve(r, { params: Promise.resolve({ id: "s1" }) }),
      body: { eventType: "syntax_lookup", payload: {} },
    },
    {
      name: "POST /api/sessions/[id]/run",
      path: "/api/sessions/s1/run",
      invoke: (r) => postRun(r, { params: Promise.resolve({ id: "s1" }) }),
      body: { code: "pass" },
    },
    {
      name: "POST /api/sessions/[id]/hint",
      path: "/api/sessions/s1/hint",
      invoke: (r) => postHint(r, { params: Promise.resolve({ id: "s1" }) }),
      body: { tier: "intuition" },
    },
    {
      name: "POST /api/sessions/[id]/answer",
      path: "/api/sessions/s1/answer",
      invoke: (r) => postAnswer(r, { params: Promise.resolve({ id: "s1" }) }),
      body: { answer: "O(n^2)" },
    },
    {
      name: "POST /api/sessions/[id]/give-up",
      path: "/api/sessions/s1/give-up",
      invoke: (r) => postGiveUp(r, { params: Promise.resolve({ id: "s1" }) }),
      body: {},
    },
    {
      name: "POST /api/sessions/[id]/pause",
      path: "/api/sessions/s1/pause",
      invoke: (r) => postPause(r, { params: Promise.resolve({ id: "s1" }) }),
      body: {},
    },
    {
      name: "POST /api/sessions/[id]/resume",
      path: "/api/sessions/s1/resume",
      invoke: (r) => postResume(r, { params: Promise.resolve({ id: "s1" }) }),
      body: {},
    },
    {
      name: "POST /api/sessions/[id]/evaluate",
      path: "/api/sessions/s1/evaluate",
      invoke: (r) => postEvaluate(r, { params: Promise.resolve({ id: "s1" }) }),
      body: { preferManual: true },
    },
    {
      name: "POST /api/sessions/[id]/complete",
      path: "/api/sessions/s1/complete",
      invoke: (r) => postComplete(r, { params: Promise.resolve({ id: "s1" }) }),
      body: { expectedSessionVersion: 1, rating: null },
    },
    {
      name: "POST /api/weaknesses/[id]",
      path: "/api/weaknesses/w1",
      invoke: (r) => postWeakness(r, { params: Promise.resolve({ id: "w1" }) }),
      body: { action: "dismiss" },
    },
    {
      name: "POST /api/evidence/delete",
      path: "/api/evidence/delete",
      invoke: (r) => postEvidenceDelete(r),
      body: { sessionId: "s1" },
    },
    {
      name: "POST /api/settings",
      path: "/api/settings",
      invoke: (r) => postSettings(r),
      body: { privacyPolicy: "local_only" },
    },
    {
      name: "POST /api/settings/test",
      path: "/api/settings/test",
      invoke: (r) => postSettingsTest(r),
      body: {
        provider: {
          providerId: "test-ollama",
          displayName: "Test Ollama",
          kind: "local_ollama",
          baseUrl: "http://127.0.0.1:11434/v1",
          model: "qwen2.5-coder:7b",
          optedIn: true,
          optedInAt: null,
          tokenBudget: 6000,
        },
      },
    },
  ];

  it("rejects bad Host on GET routes with 403", async () => {
    const res1 = await getCsrf(makeRequest("/api/csrf", { host: "evil.example:3000" }));
    expect(res1.status).toBe(403);
    const res2 = await getCommandCenter(
      makeRequest("/api/command-center", { host: "evil.example:3000" }),
    );
    expect(res2.status).toBe(403);
  });

  it("rejects cross-origin Origin with 403 on ALL mutating routes", async () => {
    for (const tc of mutatingCases) {
      const res = await tc.invoke(
        makeRequest(tc.path, {
          method: "POST",
          origin: "https://attacker.example",
          cookie: sessionCookie,
          csrf: csrfToken,
          body: tc.body,
        }),
      );
      expect(res.status, `${tc.name} should reject cross-origin`).toBe(403);
      const data = (await res.json()) as { code?: string };
      expect(data.code).toBe("INVALID_ORIGIN");
    }
  });

  it("rejects bad Host with 403 on ALL mutating routes", async () => {
    for (const tc of mutatingCases) {
      const res = await tc.invoke(
        makeRequest(tc.path, {
          method: "POST",
          host: "attacker.example:3000",
          origin: LOCAL_ORIGIN,
          cookie: sessionCookie,
          csrf: csrfToken,
          body: tc.body,
        }),
      );
      expect(res.status, `${tc.name} should reject bad Host`).toBe(403);
      const data = (await res.json()) as { code?: string };
      expect(data.code).toBe("INVALID_HOST");
    }
  });

  it("rejects Sec-Fetch-Site: cross-site with 403", async () => {
    const res = await postSettings(
      makeRequest("/api/settings", {
        method: "POST",
        origin: LOCAL_ORIGIN,
        secFetchSite: "cross-site",
        cookie: sessionCookie,
        csrf: csrfToken,
        body: { privacyPolicy: "local_only" },
      }),
    );
    expect(res.status).toBe(403);
    const data = (await res.json()) as { code?: string };
    expect(data.code).toBe("CROSS_SITE_BLOCKED");
  });

  it("rejects missing and invalid CSRF tokens with 403 on ALL mutating routes", async () => {
    for (const tc of mutatingCases) {
      const missingRes = await tc.invoke(
        makeRequest(tc.path, {
          method: "POST",
          origin: LOCAL_ORIGIN,
          cookie: sessionCookie,
          csrf: null,
          body: tc.body,
        }),
      );
      expect(missingRes.status, `${tc.name} should reject missing CSRF`).toBe(403);
      const missingJson = (await missingRes.json()) as { code?: string };
      expect(missingJson.code).toBe("MISSING_CSRF_TOKEN");

      const tamperedCsrf = `${csrfToken.slice(0, -1)}${csrfToken.endsWith("A") ? "B" : "A"}`;
      const invalidRes = await tc.invoke(
        makeRequest(tc.path, {
          method: "POST",
          origin: LOCAL_ORIGIN,
          cookie: sessionCookie,
          csrf: tamperedCsrf,
          body: tc.body,
        }),
      );
      expect(invalidRes.status, `${tc.name} should reject invalid CSRF`).toBe(403);
      const invalidJson = (await invalidRes.json()) as { code?: string };
      expect(invalidJson.code).toBe("INVALID_CSRF_TOKEN");

      const noCookieRes = await tc.invoke(
        makeRequest(tc.path, {
          method: "POST",
          origin: LOCAL_ORIGIN,
          cookie: null,
          csrf: csrfToken,
          body: tc.body,
        }),
      );
      expect(noCookieRes.status, `${tc.name} should reject missing cookie`).toBe(403);
      const noCookieJson = (await noCookieRes.json()) as { code?: string };
      expect(noCookieJson.code).toBe("MISSING_SESSION");
    }
  });

  it("allows valid same-origin + CSRF requests through the full session lifecycle", async () => {
    // GET command center & cards
    const ccRes = await getCommandCenter(makeRequest("/api/command-center"));
    expect(ccRes.status).toBe(200);
    const cc = (await ccRes.json()) as {
      stats: { totalCards: number };
      transferMetric: { label: string };
      privacyPolicy: string;
    };
    expect(cc.stats.totalCards).toBe(1);
    expect(cc.privacyPolicy).toBe("local_only");
    expect(cc.transferMetric.label).toBe("Insufficient data");

    const cardsRes = await getCards(makeRequest("/api/cards?type=ai_coding"));
    expect(cardsRes.status).toBe(200);
    const cardsJson = (await cardsRes.json()) as { cards: Array<{ id: string }> };
    expect(cardsJson.cards.map((c) => c.id)).toContain("attention.test");

    const csRes = await getCheatsheets(makeRequest("/api/cheatsheets"));
    expect(csRes.status).toBe(200);

    // POST /api/settings
    const setRes = await postSettings(
      makeRequest("/api/settings", {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: { retentionDays: 90, vimEnabled: true },
      }),
    );
    expect(setRes.status).toBe(200);
    const getSetRes = await getSettings(makeRequest("/api/settings"));
    const settingsJson = (await getSetRes.json()) as { retentionDays: number };
    expect(settingsJson.retentionDays).toBe(90);

    // Start session (learning mode)
    const startRes = await postStartSession(
      makeRequest("/api/sessions", {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: { cardId: "attention.test", mode: "learning", assistLevel: "L2" },
      }),
    );
    expect(startRes.status).toBe(201);
    const started = (await startRes.json()) as {
      session: { id: string; version: number };
    };
    const sid = started.session.id;

    // GET session detail
    const detailRes = await getSession(makeRequest(`/api/sessions/${sid}`), {
      params: Promise.resolve({ id: sid }),
    });
    expect(detailRes.status).toBe(200);

    // Checkpoint draft
    const cpRes = await postCheckpoint(
      makeRequest(`/api/sessions/${sid}/checkpoint`, {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: {
          draftCode: "def scaled_dot_product_attention(q, k, v, mask=None): return v",
          assistLevel: "L1",
          expectedVersion: started.session.version,
        },
      }),
      { params: Promise.resolve({ id: sid }) },
    );
    expect(cpRes.status).toBe(200);
    const cpJson = (await cpRes.json()) as { session: { version: number } };

    // Record syntax_lookup observation
    const obsRes = await postObserve(
      makeRequest(`/api/sessions/${sid}/observe`, {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: {
          eventType: "syntax_lookup",
          payload: { cheatsheetId: "numpy-tensor-ops" },
        },
      }),
      { params: Promise.resolve({ id: sid }) },
    );
    expect(obsRes.status).toBe(200);

    // Pause & resume
    const pauseRes = await postPause(
      makeRequest(`/api/sessions/${sid}/pause`, {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: { expectedVersion: cpJson.session.version },
      }),
      { params: Promise.resolve({ id: sid }) },
    );
    expect(pauseRes.status).toBe(200);
    const paused = (await pauseRes.json()) as { session: { stage: string; version: number } };
    expect(paused.session.stage).toBe("PAUSED");

    const resumeRes = await postResume(
      makeRequest(`/api/sessions/${sid}/resume`, {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: { expectedVersion: paused.session.version },
      }),
      { params: Promise.resolve({ id: sid }) },
    );
    expect(resumeRes.status).toBe(200);
    const resumed = (await resumeRes.json()) as { session: { version: number } };

    // Offline manual evaluation + complete
    const evalRes = await postEvaluate(
      makeRequest(`/api/sessions/${sid}/evaluate`, {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: { preferManual: true, expectedVersion: resumed.session.version },
      }),
      { params: Promise.resolve({ id: sid }) },
    );
    expect(evalRes.status).toBe(200);
    const evalJson = (await evalRes.json()) as { session: { version: number } };

    const completeRes = await postComplete(
      makeRequest(`/api/sessions/${sid}/complete`, {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: {
          expectedSessionVersion: evalJson.session.version,
          rating: null,
        },
      }),
      { params: Promise.resolve({ id: sid }) },
    );
    expect(completeRes.status).toBe(200);

    // Delete raw evidence (preserving FSRS history)
    const delRes = await postEvidenceDelete(
      makeRequest("/api/evidence/delete", {
        method: "POST",
        origin: LOCAL_ORIGIN,
        cookie: sessionCookie,
        csrf: csrfToken,
        body: { sessionId: sid, deleteFsrsHistory: false },
      }),
    );
    expect(delRes.status).toBe(200);
    const delJson = (await delRes.json()) as { fsrsHistoryPreserved: boolean };
    expect(delJson.fsrsHistoryPreserved).toBe(true);

    // History & export
    const histRes = await getHistory(makeRequest("/api/history"));
    expect(histRes.status).toBe(200);

    const expRes = await getExport(makeRequest("/api/export"));
    expect(expRes.status).toBe(200);
    const backup = await expRes.json();
    backup.sessions = [];
    const damaged = await postImport(makeRequest("/api/import", {
      method: "POST", origin: LOCAL_ORIGIN, cookie: sessionCookie, csrf: csrfToken,
      body: { backup, replace: true },
    }));
    expect(damaged.status).toBe(400);
    expect((await testContainer.app.getSessionDetail(sid)).session.id).toBe(sid);
    expect(expRes.headers.get("content-type")).toContain("application/json");
  });

  it("keeps the legacy answer path and rejects premature question checkpoints", async () => {
    const { app } = testContainer;
    const { session: { id } } = await app.startSession({ cardId: "attention.test" });
    const post = (body: unknown) => postAnswer(makeRequest(`/api/sessions/${id}/answer`, {
      method: "POST", body, origin: LOCAL_ORIGIN, cookie: sessionCookie, csrf: csrfToken,
    }), { params: Promise.resolve({ id }) });
    const original = await post({ answer: "My approach", draftCode: "original" });
    expect(original.status).toBe(200);
    const saved = await app.getSessionDetail(id);
    expect(saved.session).toMatchObject({ draftCode: "original", stage: "FOLLOW_UP" });
    expect(saved.observations.map(o => o.eventType)).toEqual(["answer_submit"]);
    expect((await post({ intent: "question", answer: "Why", draftCode: "new" })).status).toBe(400);
    expect((await post({ intent: "question", answer: "Why" })).status).toBe(409);
    expect((await app.getSessionDetail(id)).session).toEqual(saved.session);
  });
});
