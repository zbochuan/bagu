import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { beginLogin, connection } from "@/infrastructure/llm/subscription-login";
import { configuredClient } from "@/infrastructure/llm/configured-client";
import { readAssistantStream } from "@/infrastructure/llm/http-stream";
import { setupHarness } from "../core/harness";

it.each(["claude", "chatgpt"] as const)("shows only the %s CLI's browser link, then detects sign-in", async kind => {
  const dir = await mkdtemp(join(tmpdir(), "bagu-signin-"));
  const bin = join(dir, kind);
  const base = kind === "claude" ? "https://claude.ai/oauth/authorize?code=true&" :
    "https://auth.openai.com/oauth/authorize?";
  const url = base + "client_id=test&state=ok";
  try {
    vi.stubEnv(kind === "claude" ? "BAGU_CLAUDE_BIN" : "BAGU_CODEX_BIN", bin);
    await writeFile(bin, `#!/bin/sh
if [ "$1" = --restricted ]; then shift; fi
if [ "$2" = status ]; then
  test -f "$0.ready" || exit 1
  if [ "$1" = auth ]; then
    echo '{"loggedIn":true,"authMethod":"claude.ai","apiProvider":"firstParty"}'
  else
    echo 'Logged in using ChatGPT' >&2
  fi
  exit 0
fi
echo 'https://evil.example/oauth/authorize?client_id=x&state=y'
echo '${url}&access_token=private'
echo '${url}&code=private'
echo 'Open ${url}' >&2
sleep 0.25
touch "$0.ready"
`, { mode: 0o700 });
    expect(await beginLogin(kind)).toEqual({ status: "pending", url });
    expect(await connection(kind)).toEqual({ status: "pending" });
    expect(await beginLogin(kind)).toEqual({ status: "pending", url });
    await vi.waitFor(async () => expect(await connection(kind)).toEqual({ status: "connected" }));
  } finally {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  }
});

const provider = {
  kind: "claude", providerId: "claude", displayName: "Claude subscription",
  baseUrl: "http://localhost", model: "default", tokenBudget: 6000, optedIn: true, optedInAt: null,
} as const;

it("treats Claude Code as remote and refuses to use a Console login", async () => {
  const client = configuredClient(provider);
  expect(client.getDestination()).toBe("https://claude.ai");
  expect(await client.send({ role: "examiner", effectivePolicy: "local_only", messages: [] }))
    .toMatchObject({ ok: false, code: "BLOCKED_BY_POLICY" });
  const dir = await mkdtemp(join(tmpdir(), "bagu-console-"));
  try {
    const bin = join(dir, "claude");
    vi.stubEnv("BAGU_CLAUDE_BIN", bin);
    await writeFile(bin, `#!/bin/sh
echo '{"loggedIn":true,"authMethod":"console","apiProvider":"firstParty"}'
`, { mode: 0o700 });
    expect(await beginLogin("claude")).toEqual({ status: "api_key" });
    expect(await client.send({ role: "examiner", effectivePolicy: "cloud_minimal", messages: [] }))
      .toMatchObject({ ok: false });
  } finally {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  }
});

it("keeps failed streamed replies out of the transcript and preserves the draft for retry", async () => {
  const { app, wholeCardItem } = await setupHarness({
    examiner: {
      async respond(_req, opts) {
        opts.onText?.("Partial");
        return { message: "Fallback", model: "offline", promptVersion: "1",
          suggestedAction: "continue", isFallback: true, hintTier: null };
      },
    },
  });
  await app.updateSettings({ activeProviderId: "claude", providers: [provider], privacyPolicy: "cloud_minimal" });
  const { session } = await app.startSession({ cardId: wholeCardItem.cardId });
  const onText = vi.fn();
  await expect(app.submitAnswer({ sessionId: session.id, answer: "draft", onText, onPhase: vi.fn() }))
    .rejects.toMatchObject({ code: "INFRASTRUCTURE_ERROR" });
  expect(onText).toHaveBeenCalledWith("Partial");
  const detail = await app.getSessionDetail(session.id);
  expect(detail.session).toMatchObject({ draftAnswer: "draft", pendingOperationId: null });
  expect(detail.messages).toHaveLength(0);
});

it("decodes split UTF-8 and rejects a truncated stream", async () => {
  const bytes = new TextEncoder().encode('data: {"choices":[{"delta":{"content":"提示"}}]}\r\n\r\ndata: [DONE]\n');
  const stream = new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const onText = vi.fn();
  expect(await readAssistantStream(stream, false, onText)).toBe("提示");
  expect(onText).toHaveBeenCalledWith("提示");
  const partial = new Response('{"message":{"content":"hello"}}\n');
  await expect(readAssistantStream(partial.body!, true, onText)).rejects.toThrow("Incomplete");
});
