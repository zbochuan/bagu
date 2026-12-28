import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { configuredClient } from "@/infrastructure/llm/configured-client";
import { beginLogin } from "@/infrastructure/llm/subscription-login";
import { createAppContainer } from "@/application/container";
import { setupHarness } from "../core/harness";

const provider = {
  providerId: "chatgpt", kind: "chatgpt", displayName: "ChatGPT subscription",
  baseUrl: "https://chatgpt.com", optedIn: true, optedInAt: null, tokenBudget: 6000, model: "default",
} as const;

it("requires consent and cloud sharing even if the CLI is local", async () => {
  const req = { role: "examiner", messages: [], effectivePolicy: "local_only" } as const;
  expect(await configuredClient({ ...provider, baseUrl: "http://localhost" })
    .send({ ...req, messages: [] })).toMatchObject({ ok: false, code: "BLOCKED_BY_POLICY" });
  expect(configuredClient({ ...provider, optedIn: false }).getEndpoint()).toBeNull();
});

it("uses the signed-in CLI for redacted hints and grading, then disconnects after restore", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bagu-test-cli-"));
  const bin = join(dir, "codex");
  try {
    vi.stubEnv("BAGU_CODEX_BIN", bin);
    vi.stubEnv("OPENAI_API_KEY", "must-not-be-forwarded");
    await writeFile(bin, `#!/bin/sh
set -eu
test -z "${'$'}{OPENAI_API_KEY:-}"
if [ "$1" = login ]; then
  if [ "$#" = 1 ]; then touch "$0.ready"; exit 0; fi
  test -f "$0.ready"
  echo 'Logged in using ChatGPT' >&2
  exit 0
fi
test "$1" = exec
case "$*" in *--ephemeral*read-only*) ;; *) exit 1 ;; esac
input=$(cat)
case "$input" in
  *sk-test*) exit 2 ;;
  *"Rubric Evaluator"*)
    while [ "$#" -gt 0 ] && [ "$1" != "--output-schema" ]; do shift; done
    test "$1" = "--output-schema"
    grep -q '"interview_feedback"' "$2"
    if [ -f "$0.invalid" ]; then echo '{"assessments":[],"interview_feedback":"bad shape"}'; exit 0; fi
    echo '{"assessments":[],"interview_feedback":{"correctness":"ok","independence":"ok","reasoning":"ok","expression":"ok"}}' ;;
  *REDACTED_API_KEY*) echo 'Consider your loop invariant.' ;;
  *) exit 3 ;;
esac
`, { mode: 0o700 });
    expect((await beginLogin("chatgpt")).status).toBe("connected");
    const { dbHandle, wholeCardItem } = await setupHarness();
    const { app } = await createAppContainer({ dbHandle });
    await app.updateSettings({
      activeProviderId: provider.providerId, providers: [provider], privacyPolicy: "cloud_minimal",
    });
    const { session } = await app.startSession({ cardId: wholeCardItem.cardId });
    await app.checkpointDraft({ sessionId: session.id, draftCode: "# sk-test12345678901234567890" });
    const hint = await app.requestHint({ sessionId: session.id, tier: "intuition" });
    expect(hint.isFallback).toBe(false);
    expect((await app.getSessionDetail(session.id)).messages.at(-1)?.content).toContain("loop invariant");
    const result = await app.evaluateSession({ sessionId: session.id });
    expect(result.usedFallback).toBe(false);
    expect(result.debrief?.evaluatorType).toBe("llm");
    await writeFile(bin + ".invalid", "");
    const onText = vi.fn();
    await expect(app.evaluateSession({ sessionId: session.id, onPhase: vi.fn(), onText }))
      .rejects.toMatchObject({ code: "INFRASTRUCTURE_ERROR" });
    expect(onText).not.toHaveBeenCalled();
    const afterFailure = await app.getSessionDetail(session.id);
    expect(afterFailure.session.pendingOperationId).toBeNull();
    expect(afterFailure.debrief).toEqual(result.debrief);
    const invalid = await app.evaluateSession({ sessionId: session.id });
    expect(invalid.usedFallback).toBe(true);
    expect(invalid.debrief?.evaluatorType).toBe("static");
    expect(invalid.debrief?.warnings.join(" ")).toContain("schema mismatch");
    await app.restoreWorkspaceData(await app.exportWorkspaceData());
    expect(await app.getSettings()).toMatchObject({ activeProviderId: null, privacyPolicy: "local_only" });
  } finally {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  }
});
