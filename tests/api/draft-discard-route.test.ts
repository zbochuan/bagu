import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";
import {
  CSRF_HEADER_NAME,
  SESSION_COOKIE_NAME,
} from "@/infrastructure/security/request-guard";
import { createAppContainer, type AppContainer } from "@/application";
import { seedOneCard } from "./seed-card";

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
import { GET as getCards } from "@/app/api/cards/route";
import { POST as postStartSession } from "@/app/api/sessions/route";
import { POST as postDiscard } from "@/app/api/sessions/[id]/discard/route";

const LOCAL_HOST = "127.0.0.1:3000";
const LOCAL_ORIGIN = "http://127.0.0.1:3000";

function makeRequest(
  path: string,
  options: {
    method?: string;
    cookie?: string;
    csrf?: string;
    body?: unknown;
  } = {},
): Request {
  const headers = new Headers({
    host: LOCAL_HOST,
    origin: LOCAL_ORIGIN,
  });
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.csrf) headers.set(CSRF_HEADER_NAME, options.csrf);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new Request(`${LOCAL_ORIGIN}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Draft lookup and discard API routes (#10)", () => {
  let cookie = "";
  let csrf = "";

  beforeAll(async () => {
    dbHandle = await createInitializedDb(":memory:");
    testContainer = await createAppContainer({ dbHandle });
    await seedOneCard(testContainer);

    const csrfRes = await getCsrf(makeRequest("/api/csrf"));
    const csrfJson = (await csrfRes.json()) as { csrfToken: string };
    csrf = csrfJson.csrfToken;
    const setCookie = csrfRes.headers.get("set-cookie") ?? "";
    cookie = setCookie.split(";")[0] ?? "";
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=`);
  });

  afterAll(() => {
    dbHandle.close();
  });

  it("exposes activeDraftsByCardId from GET /api/cards and discards via POST /api/sessions/[id]/discard", async () => {
    const startRes = await postStartSession(
      makeRequest("/api/sessions", {
        method: "POST",
        cookie,
        csrf,
        body: { cardId: "attention.test", mode: "practice" },
      }),
    );
    expect(startRes.status).toBe(201);
    const started = (await startRes.json()) as { session: { id: string; version: number } };

    // Verify CSRF enforcement on discard
    const unauthDiscard = await postDiscard(
      makeRequest(`/api/sessions/${started.session.id}/discard`, {
        method: "POST",
        body: {},
      }),
      { params: Promise.resolve({ id: started.session.id }) },
    );
    expect(unauthDiscard.status).toBe(403);

    // GET /api/cards exposes active draft count and metadata
    const cardsRes = await getCards(makeRequest("/api/cards?type=ai_coding"));
    expect(cardsRes.status).toBe(200);
    const cardsJson = (await cardsRes.json()) as {
      activeDraftsByCardId: Record<string, { sessionId: string; count: number; stage: string }>;
    };
    expect(cardsJson.activeDraftsByCardId["attention.test"]).toMatchObject({
      sessionId: started.session.id,
      count: 1,
      stage: "CODING",
    });

    // Discard via authenticated POST
    const discardRes = await postDiscard(
      makeRequest(`/api/sessions/${started.session.id}/discard`, {
        method: "POST",
        cookie,
        csrf,
        body: { expectedVersion: started.session.version },
      }),
      { params: Promise.resolve({ id: started.session.id }) },
    );
    expect(discardRes.status).toBe(200);
    expect(await discardRes.json()).toEqual({
      sessionId: started.session.id,
      cardId: "attention.test",
      discarded: true,
    });

    // Draft is gone from GET /api/cards
    const afterRes = await getCards(makeRequest("/api/cards?type=ai_coding"));
    const afterJson = (await afterRes.json()) as {
      activeDraftsByCardId: Record<string, unknown>;
    };
    expect(afterJson.activeDraftsByCardId["attention.test"]).toBeUndefined();
  });
});
