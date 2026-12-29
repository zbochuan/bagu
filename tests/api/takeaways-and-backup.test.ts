import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";
import { canonicalizeJson, sha256Hex } from "@/core/content/hash";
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
import { GET as getExport } from "@/app/api/export/route";
import { POST as postImport } from "@/app/api/import/route";
import {
  DELETE as deleteTakeaway,
  GET as getTakeaways,
  POST as postTakeaway,
} from "@/app/api/takeaways/route";
import { GET as getHistory } from "@/app/api/history/route";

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

describe("Takeaways and backup export/import API routes (#11)", () => {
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

  it("enforces CSRF on /api/takeaways and supports CRUD + /api/history cram payload", async () => {
    const unauthPost = await postTakeaway(
      makeRequest("/api/takeaways", {
        method: "POST",
        body: { cardId: "attention.test", note: "blocked" },
      }),
    );
    expect(unauthPost.status).toBe(403);

    const unauthDel = await deleteTakeaway(
      makeRequest("/api/takeaways?id=missing", { method: "DELETE" }),
    );
    expect(unauthDel.status).toBe(403);

    const createRes = await postTakeaway(
      makeRequest("/api/takeaways", {
        method: "POST",
        cookie,
        csrf,
        body: { cardId: "attention.test", note: "Watch out for NaN on all-masked rows." },
      }),
    );
    expect(createRes.status).toBe(200);
    const created = (await createRes.json()) as {
      takeaway: { id: string; note: string };
    };
    expect(created.takeaway.note).toBe("Watch out for NaN on all-masked rows.");

    const listRes = await getTakeaways(makeRequest("/api/takeaways?cardId=attention.test"));
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { takeaways: Array<{ id: string }> };
    expect(listJson.takeaways.map((t) => t.id)).toEqual([created.takeaway.id]);

    const historyRes = await getHistory(makeRequest("/api/history"));
    expect(historyRes.status).toBe(200);
    const historyJson = (await historyRes.json()) as {
      takeaways: Array<{ id: string }>;
      cram: { takeaways: Array<{ id: string }> };
    };
    expect(historyJson.takeaways.map((t) => t.id)).toEqual([created.takeaway.id]);
    expect(historyJson.cram.takeaways.map((t) => t.id)).toEqual([created.takeaway.id]);

    const delRes = await deleteTakeaway(
      makeRequest(`/api/takeaways?id=${encodeURIComponent(created.takeaway.id)}`, {
        method: "DELETE",
        cookie,
        csrf,
      }),
    );
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ deleted: true });
  });

  it("round-trips /api/export -> /api/import with checksum, takeaways, and legacy backups", async () => {
    // Save one takeaway first
    const createRes = await postTakeaway(
      makeRequest("/api/takeaways", {
        method: "POST",
        cookie,
        csrf,
        body: { cardId: "attention.test", note: "Keep FP32 master weights in AdamW." },
      }),
    );
    expect(createRes.status).toBe(200);

    const exportRes = await getExport(makeRequest("/api/export"));
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("cache-control")).toBe("no-store");
    const exported = (await exportRes.json()) as Record<string, unknown> & {
      checksum: string;
      takeaways: Array<{ id: string; note: string }>;
    };
    expect(exported.takeaways).toHaveLength(1);

    // Tampered checksum is rejected without modifying workspace
    const tamperedRes = await postImport(
      makeRequest("/api/import", {
        method: "POST",
        cookie,
        csrf,
        body: {
          backup: { ...exported, checksum: "bad-checksum" },
          replace: true,
        },
      }),
    );
    expect(tamperedRes.status).toBe(400);

    // Remove the takeaway, then restore the valid backup
    await deleteTakeaway(
      makeRequest(`/api/takeaways?id=${encodeURIComponent(exported.takeaways[0]!.id)}`, {
        method: "DELETE",
        cookie,
        csrf,
      }),
    );
    const restoreRes = await postImport(
      makeRequest("/api/import", {
        method: "POST",
        cookie,
        csrf,
        body: { backup: exported, replace: true },
      }),
    );
    expect(restoreRes.status).toBe(200);
    expect(await restoreRes.json()).toMatchObject({ takeaways: 1 });

    // Verify legacy backup (no `takeaways` property) with original checksum is accepted
    const { checksum: _oldChecksum, takeaways: _oldTakeaways, ...legacyData } = exported;
    void _oldChecksum;
    void _oldTakeaways;
    const legacyChecksum = sha256Hex(canonicalizeJson(legacyData));
    const legacyRes = await postImport(
      makeRequest("/api/import", {
        method: "POST",
        cookie,
        csrf,
        body: { backup: { ...legacyData, checksum: legacyChecksum }, replace: true },
      }),
    );
    expect(legacyRes.status).toBe(200);
    expect(await legacyRes.json()).toMatchObject({ takeaways: 0 });
  });
});
