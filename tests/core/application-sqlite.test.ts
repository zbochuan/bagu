import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { fsrsReviewLogs, fsrsStates } from "@/infrastructure/db/schema";
import { ApplicationError } from "@/application";
import type { EvaluatorResponse, RunnerResult } from "@/core/contracts";

import { setupHarness } from "./harness";

describe("Bagu Application + SQLite Transaction Tests", () => {
  it("1. Learning mode never writes fsrs_review_logs or mutates fsrs_states", async () => {
    const { app, dbHandle, wholeCardItem } = await setupHarness();
    const stateBefore = await dbHandle.db
      .select()
      .from(fsrsStates)
      .where(eq(fsrsStates.reviewItemId, wholeCardItem.id));

    const { session } = await app.startSession({
      cardId: "attention.self",
      mode: "learning",
    });
    const evalRes = await app.evaluateSession({
      sessionId: session.id,
      preferManual: true,
    });
    expect(evalRes.session.aiSuggestedRating).toBeNull();

    // Explicit rating attempt in Learning mode is rejected
    await expect(
      app.completeSession({
        sessionId: session.id,
        expectedSessionVersion: evalRes.session.version,
        rating: "good",
      }),
    ).rejects.toThrow(ApplicationError);

    // Completing with rating: null succeeds without touching FSRS
    const completed = await app.completeSession({
      sessionId: session.id,
      expectedSessionVersion: evalRes.session.version,
      rating: null,
    });
    expect(completed.session.stage).toBe("COMPLETED");
    expect(completed.reviewLog).toBeNull();

    const logs = await dbHandle.db.select().from(fsrsReviewLogs);
    expect(logs).toHaveLength(0);
    const stateAfter = await dbHandle.db
      .select()
      .from(fsrsStates)
      .where(eq(fsrsStates.reviewItemId, wholeCardItem.id));
    expect(stateAfter).toEqual(stateBefore);
  });

  it("2. Refresh mid-hint / crash recovery resumes from last checkpoint", async () => {
    const { app, repos } = await setupHarness();
    const { session } = await app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });

    const cp = await app.checkpointDraft({
      sessionId: session.id,
      expectedVersion: session.version,
      draftCode: "def scaled_dot_product_attention(q, k, v, mask=None):\n    return q @ k.T\n",
      elapsedSeconds: 95,
    });

    // Simulate crash mid-hint leaving a dangling pendingOperationId
    await repos.sessions.update(
      { ...cp, pendingOperationId: "op_interrupted", version: cp.version + 1 },
      cp.version,
    );

    const cc = await app.getCommandCenter();
    expect(cc.activeSession?.session.id).toBe(session.id);
    expect(cc.activeSession?.clearedStaleOperationId).toBe("op_interrupted");

    const detail = await app.getSessionDetail(session.id);
    expect(detail.session.draftCode).toContain("return q @ k.T");
    expect(detail.session.elapsedSeconds).toBe(95);
    expect(detail.clearedStaleOperationId).toBe("op_interrupted");
  });

  it("3. Stale async runner/LLM reply (mismatched draft_version) is discarded", async () => {
    let releaseRunner!: () => void;
    const runnerStarted = new Promise<void>((res) => {
      releaseRunner = res;
    });
    let allowRunnerFinish!: () => void;
    const runnerGate = new Promise<void>((res) => {
      allowRunnerFinish = res;
    });

    const { app } = await setupHarness({
      runner: {
        async execute(): Promise<RunnerResult> {
          releaseRunner();
          await runnerGate;
          return {
            verdict: "AC",
            phase: "complete",
            error: null,
            startup_ms: 1,
            import_ms: 1,
            execution_ms: 1,
            validation_ms: 1,
            stdout: "",
            stderr: "",
            truncated: false,
            stdout_truncated: false,
            stderr_truncated: false,
            cases: [],
          };
        },
      },
    });

    const { session } = await app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });

    const runPromise = app.runCode({
      sessionId: session.id,
      code: "old code",
      operationId: "op_stale",
    });
    await runnerStarted;

    // User edits draft while runner is still in-flight -> bumps version!
    await app.checkpointDraft({
      sessionId: session.id,
      draftCode: "new edited code",
    });

    allowRunnerFinish();
    const runRes = await runPromise;

    expect(runRes.stale).toBe(true);
    expect(runRes.discardedReason).toBe("draft_version_mismatch");
    expect(runRes.observation).toBeNull();

    const detail = await app.getSessionDetail(session.id);
    expect(detail.session.stage).toBe("CODING");
    expect(detail.session.draftCode).toBe("new edited code");
    expect(detail.observations).toHaveLength(0);
  });

  it("4. Offline manual debrief against static rubric completes cleanly without LLM", async () => {
    const { app } = await setupHarness({
      evaluator: {
        async evaluate() {
          throw new Error("Network unreachable (offline)");
        },
      },
    });

    const { session } = await app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });
    const run = await app.runCode({
      sessionId: session.id,
      code: "def scaled_dot_product_attention(q, k, v, mask=None): pass",
    });
    expect(run.session.stage).toBe("FOLLOW_UP");

    // Try LLM eval -> fails offline -> falls back cleanly to static rubric
    const evalRes = await app.evaluateSession({ sessionId: session.id });
    expect(evalRes.usedFallback).toBe(true);
    expect(evalRes.debrief?.evaluatorType).toBe("static");
    expect(evalRes.debrief?.coverageComplete).toBe(false);

    // Complete manually against static rubric
    const done = await app.completeSession({
      sessionId: session.id,
      expectedSessionVersion: evalRes.session.version,
      rating: "good",
      manualAssessments: [
        { criterionId: "scaling", verdict: "pass", rationale: "Correctly scaled.", evidenceIds: [] },
        { criterionId: "mask", verdict: "pass", rationale: "Aligned mask shape.", evidenceIds: [] },
      ],
    });
    expect(done.session.stage).toBe("COMPLETED");
    expect(done.assessmentsSaved).toBe(2);
    expect(done.reviewLog?.rating).toBe("good");
  });

  it("5. Double-click / crash-before-commit yields at most 1 fsrs_review_logs row per (session_id, review_item_id)", async () => {
    const { app, dbHandle } = await setupHarness();
    const { session } = await app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });
    const evalRes = await app.evaluateSession({
      sessionId: session.id,
      preferManual: true,
    });

    const first = await app.completeSession({
      sessionId: session.id,
      expectedSessionVersion: evalRes.session.version,
      rating: "good",
    });
    const second = await app.completeSession({
      sessionId: session.id,
      expectedSessionVersion: evalRes.session.version, // stale version from double-click
      rating: "good",
    });

    expect(first.alreadyCompleted).toBe(false);
    expect(second.alreadyCompleted).toBe(true);
    expect(second.reviewLog?.id).toBe(first.reviewLog?.id);

    // Conflicting rating on already-completed session is rejected
    await expect(
      app.completeSession({
        sessionId: session.id,
        expectedSessionVersion: first.session.version,
        rating: "again",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const allLogs = await dbHandle.db.select().from(fsrsReviewLogs);
    expect(allLogs).toHaveLength(1);
  });

  it("6. Confirming whole-card grade does NOT grade a proposed mask ReviewItem", async () => {
    const { app, dbHandle, wholeCardItem } = await setupHarness({
      evaluator: {
        async evaluate(req): Promise<EvaluatorResponse> {
          const ev = req.validEvidenceIds[0]!;
          return {
            assessments: [
              {
                criterion_id: "scaling",
                skill_id: "attention.scaling",
                verdict: "pass",
                evidence_ids: [ev],
                assistance_used: [],
                confidence: 0.9,
                rationale: "Scaling is accurate.",
              },
              {
                criterion_id: "mask",
                skill_id: "tensor.mask_broadcast",
                verdict: "fail",
                evidence_ids: [ev],
                assistance_used: [],
                confidence: 0.9,
                rationale: "Mask failed to broadcast over heads.",
              },
            ],
            interview_feedback: {
              correctness: "Scaling passed; mask broadcast failed.",
              independence: "No hints.",
              reasoning: "Good intuition on variance.",
              expression: "Clear.",
            },
            suggested_rating: "hard",
            suggested_rating_reason: "Missed mask broadcast.",
            proposed_tasks: [],
            model: "fake-eval",
            prompt_version: "v1",
          };
        },
      },
    });

    const { session } = await app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });
    await app.runCode({ sessionId: session.id, code: "def scaled_dot_product_attention(q,k,v,mask=None): pass" });
    const evalRes = await app.evaluateSession({ sessionId: session.id });
    await app.completeSession({
      sessionId: session.id,
      expectedSessionVersion: evalRes.session.version,
      rating: "hard",
    });

    const history = await app.getHistory();
    const maskWeakness = history.weaknesses.find(
      (w) => w.skillId === "tensor.mask_broadcast",
    );
    expect(maskWeakness).toBeDefined();
    expect(maskWeakness?.status).toBe("proposed");

    // Promote proposed weakness to a targeted ReviewItem
    const managed = await app.manageWeakness({
      weaknessId: maskWeakness!.id,
      action: "create_review_item",
      targetCardId: "attention.multi_head",
      prompt: "Broadcast a (B, K) mask to (B, 1, 1, K).",
    });
    expect(managed.createdReviewItem).not.toBeNull();
    const maskItemId = managed.createdReviewItem!.id;

    // Only whole-card item has a review log; proposed mask item has ZERO history!
    const logs = await dbHandle.db.select().from(fsrsReviewLogs);
    expect(logs).toHaveLength(1);
    expect(logs[0]!.reviewItemId).toBe(wholeCardItem.id);

    const maskState = await dbHandle.db
      .select()
      .from(fsrsStates)
      .where(eq(fsrsStates.reviewItemId, maskItemId));
    expect(maskState[0]!.reps).toBe(0);
    expect(maskState[0]!.state).toBe("new");
  });

});
