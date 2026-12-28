import { describe, expect, it } from "vitest";
import { fsrsReviewLogs } from "@/infrastructure/db/schema";
import type { EvaluatorResponse } from "@/core/contracts";

import { setupHarness } from "./harness";

describe("Evidence and transfer between sessions", () => {
  it("7. Repeated syntax_lookup alone never activates a weakness", async () => {
    const { app } = await setupHarness();
    const { session } = await app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });

    await app.recordObservation({
      sessionId: session.id,
      eventType: "syntax_lookup",
      payload: { cheatsheet: "numpy-tensor-ops", section: "broadcasting" },
    });
    await app.recordObservation({
      sessionId: session.id,
      eventType: "syntax_lookup",
      payload: { cheatsheet: "numpy-tensor-ops", section: "expand_dims" },
    });
    await app.recordObservation({
      sessionId: session.id,
      eventType: "syntax_lookup",
      payload: { cheatsheet: "transformer-math-shapes", section: "mask" },
    });

    const evalRes = await app.evaluateSession({
      sessionId: session.id,
      preferManual: true,
      manualAssessments: [
        { criterionId: "scaling", verdict: "pass" },
        { criterionId: "mask", verdict: "pass" },
      ],
    });
    await app.completeSession({
      sessionId: session.id,
      expectedSessionVersion: evalRes.session.version,
      rating: "good",
    });

    const history = await app.getHistory();
    expect(history.weaknesses).toHaveLength(0);
  });

  it("8. Deleting raw evidence marks dependent findings unverifiable and preserves FSRS history", async () => {
    const { app, dbHandle } = await setupHarness();
    const { session } = await app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });
    await app.runCode({ sessionId: session.id, code: "def scaled_dot_product_attention(q,k,v,mask=None): pass" });
    await app.requestHint({ sessionId: session.id, tier: "intuition" });
    const evalRes = await app.evaluateSession({ sessionId: session.id });
    await app.completeSession({
      sessionId: session.id,
      expectedSessionVersion: evalRes.session.version,
      rating: "good",
    });

    const delRes = await app.deleteRawEvidence({ sessionId: session.id });
    expect(delRes.observationsDeleted).toBeGreaterThan(0);
    expect(delRes.messagesDeleted).toBeGreaterThan(0);
    expect(delRes.assessmentsInvalidated).toBe(2);
    expect(delRes.fsrsHistoryPreserved).toBe(true);

    const detail = await app.getSessionDetail(session.id);
    expect(detail.observations).toHaveLength(0);
    expect(detail.messages).toHaveLength(0);
    expect(detail.assessments.every((a) => a.evidenceInvalidated)).toBe(true);

    const logs = await dbHandle.db.select().from(fsrsReviewLogs);
    expect(logs).toHaveLength(1);
  });

  it("9. Full ADR-0005 §4 attention.self 2-session acceptance flow", async () => {
    let sessionNum = 1;
    const { app, clock, dbHandle } = await setupHarness({
      evaluator: {
        async evaluate(req): Promise<EvaluatorResponse> {
          const ev = req.validEvidenceIds[0]!;
          if (sessionNum === 1) {
            return {
              assessments: [
                {
                  criterion_id: "scaling",
                  skill_id: "attention.scaling",
                  verdict: "pass",
                  evidence_ids: [ev],
                  assistance_used: [],
                  confidence: 0.95,
                  rationale: "Correctly scaled QK^T by 1/sqrt(d_k).",
                },
                {
                  criterion_id: "mask",
                  skill_id: "tensor.mask_broadcast",
                  verdict: "fail",
                  evidence_ids: [ev],
                  assistance_used: [],
                  confidence: 0.9,
                  rationale: "Failed mask broadcast alignment.",
                },
              ],
              interview_feedback: {
                correctness: "Scaling passed; mask broadcast needs work.",
                independence: "Independent attempt.",
                reasoning: "Solid variance explanation.",
                expression: "Clear.",
              },
              suggested_rating: "hard",
              suggested_rating_reason: "Review mask broadcast.",
              proposed_tasks: [],
              model: "fake-eval",
              prompt_version: "v1",
            };
          }
          // Session 2: variant mask shape (B, K) passed independently!
          return {
            assessments: req.rubric.map((c) => ({
              criterion_id: c.id,
              skill_id: c.skill_id,
              verdict: "pass",
              evidence_ids: [ev],
              assistance_used: [],
              confidence: 0.95,
              rationale: "Broadcast (B, K) mask cleanly.",
            })),
            interview_feedback: {
              correctness: "Variant passed.",
              independence: "No hints or lookups.",
              reasoning: "Clean reshape to (B, 1, 1, K).",
              expression: "Concise.",
            },
            suggested_rating: "good",
            suggested_rating_reason: "Independent transfer pass.",
            proposed_tasks: [],
            model: "fake-eval",
            prompt_version: "v1",
          };
        },
      },
    });

    // Session 1: attention.self
    const s1 = await app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });
    const run1 = await app.runCode({
      sessionId: s1.session.id,
      code: "def scaled_dot_product_attention(q, k, v, mask=None): return q",
    });
    expect(run1.session.stage).toBe("FOLLOW_UP");

    const ans1 = await app.submitAnswer({
      sessionId: s1.session.id,
      answer: "We divide by sqrt(d_k) so dot-product variance stays ~1.",
      skipRemainingProbes: true,
    });
    expect(ans1.session.stage).toBe("DEBRIEF");

    const eval1 = await app.evaluateSession({ sessionId: s1.session.id });
    expect(eval1.debrief?.assessments).toHaveLength(2);

    const done1 = await app.completeSession({
      sessionId: s1.session.id,
      expectedSessionVersion: eval1.session.version,
      rating: "hard",
    });
    expect(done1.reviewLog).not.toBeNull();

    // Promote proposed tensor.mask_broadcast weakness -> targeted ReviewItem
    const ccAfterS1 = await app.getCommandCenter();
    const maskWeakness = ccAfterS1.weaknesses.find(
      (w) => w.skillId === "tensor.mask_broadcast",
    );
    expect(maskWeakness).toBeDefined();
    expect(ccAfterS1.transferMetric.insufficientData).toBe(true);

    const managed = await app.manageWeakness({
      weaknessId: maskWeakness!.id,
      action: "create_review_item",
      targetCardId: "attention.multi_head",
      prompt: "Broadcast (B, K) mask to (B, 1, 1, K) in multi-head attention.",
    });
    const targetedItem = managed.createdReviewItem!;

    // Advance clock so due queue surfaces the targeted item
    clock.advanceDays(1);
    const ccBeforeS2 = await app.getCommandCenter();
    const dueMaskEntry = ccBeforeS2.dueQueue.find(
      (d) => d.reviewItem.id === targetedItem.id,
    );
    expect(dueMaskEntry).toBeDefined();

    // Session 2: reopen from due queue on variant card (different mask shape)
    sessionNum = 2;
    const s2 = await app.startSession({
      cardId: "attention.multi_head",
      reviewItemId: targetedItem.id,
      mode: "practice",
      assistLevel: "L3",
    });
    await app.runCode({
      sessionId: s2.session.id,
      code: "def scaled_dot_product_attention(q, k, v, mask=None): return v",
    });
    const eval2 = await app.evaluateSession({ sessionId: s2.session.id });
    const done2 = await app.completeSession({
      sessionId: s2.session.id,
      expectedSessionVersion: eval2.session.version,
      rating: "good",
    });
    expect(done2.reviewLog?.reviewItemId).toBe(targetedItem.id);

    const allLogs = await dbHandle.db.select().from(fsrsReviewLogs);
    expect(allLogs).toHaveLength(2);

    const history = await app.getHistory();
    const updatedWeakness = history.weaknesses.find(
      (w) => w.skillId === "tensor.mask_broadcast",
    );
    expect(updatedWeakness?.status).toBe("improving");
    expect(history.transferMetric.insufficientData).toBe(false);
    expect(history.transferMetric.passedChecksCount).toBe(1);
    expect(history.transferMetric.checkedGapsCount).toBe(1);
  });
});
