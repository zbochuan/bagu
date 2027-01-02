import { describe, expect, it, vi } from "vitest";
import { RunnerResultSchema, type EvaluatorRequest, type ExaminerTurnRequest } from "@/core/contracts";
import { buildEvidenceMap } from "@/components/coding/evidence-labels";
import { assistanceFlags } from "@/core/assessment";
import { ExaminerAdapter, OutboundLlmClient } from "@/infrastructure/llm";
import { setupHarness } from "./harness";

const practice = { mode: "practice", cardId: "attention.self", assistLevel: "L2" } as const;
const ask = { intent: "question", answer: "Why is there a syntax error" } as const;
const provider = {
  kind: "local_ollama", providerId: "ollama", displayName: "Local Ollama",
  baseUrl: "http://localhost:11434", model: "local", tokenBudget: 6000, optedIn: true, optedInAt: null,
} as const;
const diagnostic = "SyntaxError: expected ':' (line 3, column 9)\n    def private_line()";

function runResult(error: string | null = diagnostic) {
  return RunnerResultSchema.parse({
    verdict: error ? "SYNTAX_ERROR" : "WA", phase: error ? "syntax" : "complete",
    error, startup_ms: 1, import_ms: 2, execution_ms: 3, validation_ms: 4,
    stdout: "private_stdout", stderr: "private_stderr", cases: [],
  });
}

describe("asking while coding", () => {
  it.each(["en", "zh"] as const)("keeps the attempt intact with a local last-run diagnostic in %s", async locale => {
    const respond = vi.fn().mockResolvedValue({ message: "Unrelated probe", isFallback: false });
    const { app } = await setupHarness({ runner: { execute: async () => runResult() }, examiner: { respond } });
    const { session: { id } } = await app.startSession(practice);
    await app.runCode({ sessionId: id, code: "bad code" });
    const saved = await app.checkpointDraft({
      sessionId: id, draftCode: "changed since last run", draftAnswer: ask.answer, elapsedSeconds: 41,
    });
    const result = await app.submitAnswer({ sessionId: id, ...ask, locale, expectedVersion: saved.version });
    expect(result.session).toMatchObject({
      stage: "CODING", draftCode: saved.draftCode, draftAnswer: "", elapsedSeconds: 41, pendingOperationId: null,
      endReason: null, version: saved.version + 2, solutionExposed: false,
    });
    expect(respond).not.toHaveBeenCalled();
    expect(result.observation).toBeNull();
    const detail = await app.getSessionDetail(id);
    expect(detail.messages).toMatchObject([
      { role: "user", content: ask.answer, stage: "CODING" }, { role: "examiner", stage: "CODING" },
    ]);
    const text = detail.messages[1]!.content;
    expect(text).toMatch(locale === "zh" ? /上次运行.*第 3 行/ : /Last run.*line 3/);
    expect(text).toContain("`:`");
    expect(text).toMatch(locale === "zh" ? /冒号/ : /colon/);
    expect(text).not.toMatch(/private_|bad code|changed since/);
    expect(detail.observations.map(o => o.eventType)).toEqual(["code_run"]);
    expect(assistanceFlags(detail.session, detail.observations).hadHints).toBe(false);
    const evaluated = await app.evaluateSession({ sessionId: id, preferManual: true });
    expect(evaluated.debrief?.interviewFeedback.expression).not.toMatch(/Structure check/);
  });

  it("offers a next step without inventing locations or resurrecting old diagnostics", async () => {
    const execute = vi.fn().mockResolvedValueOnce(runResult("SyntaxError: invalid syntax (line 3, column 4)\nprivate_code"))
      .mockResolvedValueOnce(runResult(null))
      .mockResolvedValueOnce(runResult("private_trace line 5\nSyntaxError: stale (line 5, column 7)"));
    const { app, clock } = await setupHarness({ runner: { execute } });
    const { session: { id } } = await app.startSession(practice);
    const question = () => app.submitAnswer({ sessionId: id, ...ask });
    expect((await question()).examinerMessage?.content).toMatch(/Run Code/);
    for (let i = 0; i < 3; i++) {
      clock.advanceMinutes(1);
      await app.runCode({ sessionId: id, code: String(i) });
      const text = (await question()).examinerMessage?.content;
      expect(text).not.toMatch(/private|stale/);
      if (i === 0) expect(text).toContain("SyntaxError: invalid syntax");
      else {
        expect(text).toMatch(/Run Code/);
        expect(text).not.toMatch(/line [35]/);
      }
    }
  });

  it("uses the connected examiner privately and counts substantive help without spending probes", async () => {
    let payload = "";
    const examiner = new ExaminerAdapter(new OutboundLlmClient({
      endpoint: provider,
      fetchImpl: async (_url, init) => {
        payload = String(init?.body);
        return Response.json({ message: { content: "A colon ends the function header." } });
      },
    }));
    const { app } = await setupHarness({ examiner, runner: { execute: async () => runResult() } });
    await app.updateSettings({ activeProviderId: provider.providerId, providers: [provider], privacyPolicy: "local_only" });
    const { session: { id } } = await app.startSession(practice);
    await app.runCode({ sessionId: id, code: "def draft()" });
    const saved = await app.submitAnswer({ sessionId: id, ...ask });
    expect(payload).toContain(ask.answer);
    expect(payload).toContain("def draft()");
    expect(payload).toContain("expected colon");
    expect(payload).toMatch(/answer.*directly/i);
    expect(payload).not.toMatch(/private_|# reference|Socratic/);
    expect(saved.examinerMessage?.content).toBe("A colon ends the function header.");
    expect(saved.session).toMatchObject({ stage: "CODING", endReason: null });
    const detail = await app.getSessionDetail(id);
    expect(detail.observations.map(o => o.eventType)).toEqual(["code_run", "hint_request"]);
    expect(assistanceFlags(detail.session, detail.observations).hadHints).toBe(true);
  });

  it("keeps prior questions out of hints, follow-up probes and the evaluator's answers and evidence", async () => {
    const requests: ExaminerTurnRequest[] = [];
    let evaluated: EvaluatorRequest | undefined;
    const { app } = await setupHarness({
      examiner: { async respond(request) {
        requests.push(request);
        return { message: "Real probe", suggestedAction: "continue", model: "test", promptVersion: "1", hintTier: null, isFallback: false };
      } },
      evaluator: { async evaluate(request) {
        evaluated = request;
        throw new Error("offline");
      } },
    });
    const { session: { id } } = await app.startSession(practice);
    const pair = await app.submitAnswer({ sessionId: id, ...ask });
    await app.requestHint({ sessionId: id, tier: "key_api" });
    await app.runCode({ sessionId: id, code: "pass" });
    await expect(app.submitAnswer({ sessionId: id, ...ask })).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    const first = await app.submitAnswer({ sessionId: id, answer: "First explanation" });
    expect(first.session.stage).toBe("FOLLOW_UP");
    const second = await app.submitAnswer({ sessionId: id, answer: "Second explanation" });
    expect(second.session.stage).toBe("DEBRIEF");
    expect(requests.map(r => r.probeCountSoFar)).toEqual([0, 1]);
    expect(JSON.stringify(requests)).not.toContain(ask.answer);
    const result = await app.evaluateSession({ sessionId: id });
    expect(evaluated?.draftAnswer).toBe("Second explanation");
    expect(evaluated?.transcript.filter(m => m.role === "user").map(m => m.content))
      .toEqual(["First explanation", "Second explanation"]);
    const detail = await app.getSessionDetail(id);
    const evidence = buildEvidenceMap(detail.observations, detail.messages);
    expect(evidence.get(first.userMessage!.id)?.label).toBe("Turn 1 Answer");
    for (const msg of [pair.userMessage!, pair.examinerMessage!]) {
      expect(evidence.has(msg.id)).toBe(false);
      expect(evaluated?.validEvidenceIds).not.toContain(msg.id);
      expect(JSON.stringify(evaluated)).not.toContain(msg.content);
    }
    expect(result.debrief?.interviewFeedback.expression).toContain("Structure check (2 turns)");
  });

  it("answers locally when the selected provider is blocked by privacy", async () => {
    const respond = vi.fn();
    const { app } = await setupHarness({ examiner: { respond } });
    const blocked = { ...provider, kind: "openai_compatible" as const, baseUrl: "https://example.invalid" };
    await app.updateSettings({ activeProviderId: blocked.providerId, providers: [blocked], privacyPolicy: "local_only" });
    const { session: { id } } = await app.startSession(practice);
    const result = await app.submitAnswer({ sessionId: id, ...ask, onPhase: vi.fn() });
    expect(respond).not.toHaveBeenCalled();
    expect(result.examinerMessage?.content).toContain("Run Code");
    expect(result.observation).toBeNull();
  });

  it.each(["cancel", "failure", "superseded"] as const)("does not save partial help on %s", async outcome => {
    const controller = new AbortController();
    const respond = vi.fn();
    const { app } = await setupHarness({ examiner: { respond } });
    await app.updateSettings({ activeProviderId: provider.providerId, providers: [provider], privacyPolicy: "local_only" });
    const { session: { id } } = await app.startSession(practice);
    respond.mockImplementation(async () => {
      if (outcome === "cancel") controller.abort();
      if (outcome === "superseded") await app.checkpointDraft({ sessionId: id, draftCode: "new edit" });
      return { message: "Partial", isFallback: outcome === "failure" };
    });
    const result = app.submitAnswer({ sessionId: id, ...ask, signal: controller.signal, onPhase: vi.fn() });
    if (outcome === "superseded") {
      await expect(result).resolves.toMatchObject({ stale: true, session: { draftCode: "new edit" } });
    } else {
      await expect(result).rejects.toMatchObject(outcome === "cancel" ? { name: "AbortError" } : { code: "INFRASTRUCTURE_ERROR" });
    }
    const detail = await app.getSessionDetail(id);
    expect(detail.messages).toHaveLength(0);
    expect(detail.observations).toHaveLength(0);
    expect(detail.session).toMatchObject({ stage: "CODING", draftAnswer: ask.answer });
    if (outcome !== "superseded") expect(detail.session.pendingOperationId).toBeNull();
  });

  it.each(["learning", "give up", "pass", "reply", "ordinary draft"])(
    "keeps an unsent question separate from real expression evidence on %s", async path => {
      const { app } = await setupHarness();
      const { session: { id } } = await app.startSession({ ...practice, mode: "learning" });
      if (path !== "ordinary draft") await app.checkpointDraft({ sessionId: id, draftAnswer: ask.answer });
      if (path === "give up") await app.giveUp({ sessionId: id });
      if (["pass", "reply", "ordinary draft"].includes(path)) {
        const run = await app.runCode({ sessionId: id, code: "pass" });
        if (path !== "ordinary draft") expect(run.session.draftAnswer).toBe(ask.answer);
        if (path === "reply") await app.submitAnswer({ sessionId: id, answer: "My explanation" });
        if (path === "ordinary draft") await app.checkpointDraft({ sessionId: id, draftAnswer: "My explanation" });
      }
      const { session } = await app.getSessionDetail(id);
      await app.completeSession({ sessionId: id, expectedSessionVersion: session.version, rating: null });
      const { debrief } = await app.getSessionDetail(id);
      expect(debrief).not.toBeNull();
      expect(debrief?.interviewFeedback.expression.includes("Structure check")).toBe(["reply", "ordinary draft"].includes(path));
    },
  );
});
