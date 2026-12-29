import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";
import {
  CSRF_HEADER_NAME,
  issueCsrfToken,
  SESSION_COOKIE_NAME,
} from "@/infrastructure/security/request-guard";
import { createAppContainer, type AppContainer } from "@/application";
import { PythonRunner } from "@/infrastructure/runner/python-runner";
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

import { POST as postScratchpad } from "@/app/api/sessions/[id]/scratchpad/route";

const LOCAL_HOST = "127.0.0.1:3000";
const LOCAL_ORIGIN = "http://127.0.0.1:3000";

function makeScratchpadRequest(
  sessionId: string,
  body: Record<string, unknown>,
  opts?: { csrf?: string; cookie?: string },
): Request {
  const headers = new Headers({
    host: LOCAL_HOST,
    origin: LOCAL_ORIGIN,
    "content-type": "application/json",
  });
  if (opts?.csrf) headers.set(CSRF_HEADER_NAME, opts.csrf);
  if (opts?.cookie) headers.set("cookie", opts.cookie);
  return new Request(`${LOCAL_ORIGIN}/api/sessions/${sessionId}/scratchpad`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("POST /api/sessions/[id]/scratchpad", () => {
  beforeAll(async () => {
    dbHandle = await createInitializedDb(":memory:");
    testContainer = await createAppContainer({
      dbHandle,
      runner: new PythonRunner(),
    });
    await seedOneCard(testContainer);
  });

  afterAll(() => {
    dbHandle?.close();
  });

  it("blocks requests missing CSRF headers", async () => {
    const res = await postScratchpad(
      makeScratchpadRequest("sess_x", { code: "", snippet: "print(1)" }),
      { params: Promise.resolve({ id: "sess_x" }) },
    );
    expect(res.status).toBe(403);
  });

  it("returns 404 for unknown session", async () => {
    const sid = "session_1234567890abcdef";
    const csrf = issueCsrfToken(sid);
    const cookie = `${SESSION_COOKIE_NAME}=${sid}`;

    const res = await postScratchpad(
      makeScratchpadRequest(
        "missing_session",
        { code: "def f(): pass", snippet: "print(1)" },
        { csrf, cookie },
      ),
      { params: Promise.resolve({ id: "missing_session" }) },
    );
    expect(res.status).toBe(404);
  });

  it("rejects empty snippet with 400 and runs valid snippet without mutating session state", async () => {
    const sid = "session_1234567890abcdef";
    const csrf = issueCsrfToken(sid);
    const cookie = `${SESSION_COOKIE_NAME}=${sid}`;

    const started = await testContainer.app.startSession({
      cardId: "attention.test",
      mode: "practice",
    });

    const emptyRes = await postScratchpad(
      makeScratchpadRequest(
        started.session.id,
        { code: "def f(): pass", snippet: "" },
        { csrf, cookie },
      ),
      { params: Promise.resolve({ id: started.session.id }) },
    );
    expect(emptyRes.status).toBe(400);

    const runRes = await postScratchpad(
      makeScratchpadRequest(
        started.session.id,
        {
          code: "import numpy as np\ndef add_one(x): return x + 1\n",
          snippet: 'x = np.zeros((2, 3), dtype=np.float32)\ny = add_one(x)\nshow("y", y)\n',
        },
        { csrf, cookie },
      ),
      { params: Promise.resolve({ id: started.session.id }) },
    );
    expect(runRes.status).toBe(200);
    const payload = (await runRes.json()) as { verdict: string; stdout: string; error: string | null };
    expect(payload.verdict).toBe("AC");
    expect(payload.stdout).toContain("y: shape=(2, 3) dtype=float32");
    expect(payload.error).toBeNull();

    const after = await testContainer.app.getSessionDetail(started.session.id);
    expect(after.session.stage).toBe("CODING");
    expect(after.observations).toHaveLength(0);
    expect(after.messages).toHaveLength(0);
  });
});
