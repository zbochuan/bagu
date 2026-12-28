import { describe, expect, it } from "vitest";
import {
  SessionDomainError,
  assertTransition,
  canRevealSolution,
  canTransition,
  computeCrashRecoveryState,
  initialStageForCardType,
  isOperationReplyFresh,
  resolveResumeStage,
  resolveTransitionAfterRun,
  resolveTransitionAfterSubmit,
  validateCommandGuard,
} from "@/core/session";
import {
  applyWeaknessCandidate,
  buildStaticRubricDebrief,
  computeTransferMetric,
  deriveConservativeSuggestedRating,
  extractWeaknessCandidatesFromSession,
  isSyntaxLookupOnly,
  validateAssessmentsAgainstRubric,
} from "@/core/assessment";
import type { ObservationRecord, RubricCriterion, SessionRecord } from "@/core/contracts";

const SAMPLE_RUBRIC: RubricCriterion[] = [
  {
    id: "scaling",
    skill_id: "attention.scaling",
    required: true,
    title: "Dot-product scaling",
    description: "Scale logits by 1/sqrt(d_k).",
    criteria: [
      "Explain dot-product variance growth with head dimension.",
      "Relate scaling to softmax saturation.",
    ],
  },
  {
    id: "mask",
    skill_id: "tensor.mask_broadcast",
    required: true,
    title: "Mask broadcasting",
    description: "Broadcast key padding mask over heads and queries.",
    criteria: ["Align mask shape with (B, 1, 1, K) or broadcastable layout."],
  },
];

describe("Session FSM (pure domain)", () => {
  it("picks initial stage by card type and enforces transitions", () => {
    expect(initialStageForCardType("ai_coding")).toBe("CODING");
    expect(initialStageForCardType("leetcode")).toBe("CODING");
    expect(initialStageForCardType("syntax_drill")).toBe("CODING");
    expect(initialStageForCardType("bagu")).toBe("PROMPT");

    expect(canTransition("CODING", "FOLLOW_UP")).toBe(true);
    expect(canTransition("CODING", "COMPLETED")).toBe(false);
    expect(canTransition("DEBRIEF", "COMPLETED")).toBe(true);
    expect(canTransition("COMPLETED", "CODING")).toBe(false);

    expect(() => assertTransition("CODING", "COMPLETED")).toThrow(
      SessionDomainError,
    );
    expect(() => assertTransition("COMPLETED", "DEBRIEF")).toThrow(
      SessionDomainError,
    );
  });

  it("skips mandatory follow-up for syntax drills on AC", () => {
    expect(resolveTransitionAfterRun("ai_coding", "AC", "CODING")).toBe(
      "FOLLOW_UP",
    );
    expect(resolveTransitionAfterRun("ai_coding", "WA", "CODING")).toBe(
      "CODING",
    );
    expect(resolveTransitionAfterRun("syntax_drill", "AC", "CODING")).toBe(
      "DEBRIEF",
    );
  });

  it("advances Bagu theory flow through probes to checklist diff", () => {
    expect(resolveTransitionAfterSubmit("bagu", "PROMPT", 1, 2)).toBe(
      "DRILL_DOWN",
    );
    expect(resolveTransitionAfterSubmit("bagu", "DRILL_DOWN", 1, 2)).toBe(
      "DRILL_DOWN",
    );
    expect(resolveTransitionAfterSubmit("bagu", "DRILL_DOWN", 2, 2)).toBe(
      "CHECKLIST_DIFF",
    );
    expect(resolveTransitionAfterSubmit("bagu", "CHECKLIST_DIFF", 2, 2)).toBe(
      "DEBRIEF",
    );
  });

  it("validates optimistic concurrency (stage, version, deadline)", () => {
    const base = {
      stage: "CODING" as const,
      version: 3,
      startedAt: "2026-12-28T00:00:00.000Z",
      endedAt: null,
    };

    expect(() =>
      validateCommandGuard({
        session: base,
        expectedStage: "CODING",
        expectedVersion: 3,
        deadlineAtMs: 2000,
        nowMs: 1000,
      }),
    ).not.toThrow();

    expect(() =>
      validateCommandGuard({ session: base, expectedVersion: 2 }),
    ).toThrow(/version conflict/i);

    expect(() =>
      validateCommandGuard({ session: base, expectedStage: "DEBRIEF" }),
    ).toThrow(/Expected stage/i);

    expect(() =>
      validateCommandGuard({
        session: base,
        deadlineAtMs: 1000,
        nowMs: 1500,
      }),
    ).toThrow(/deadline/i);
  });

  it("detects stale async replies by operation_id or draft_version", () => {
    expect(
      isOperationReplyFresh({
        currentPendingOperationId: "op_1",
        currentVersion: 4,
        replyOperationId: "op_1",
        replyDraftVersion: 4,
      }),
    ).toEqual({ fresh: true });

    expect(
      isOperationReplyFresh({
        currentPendingOperationId: "op_2",
        currentVersion: 4,
        replyOperationId: "op_1",
        replyDraftVersion: 4,
      }),
    ).toEqual({ fresh: false, reason: "operation_mismatch" });

    expect(
      isOperationReplyFresh({
        currentPendingOperationId: "op_1",
        currentVersion: 5,
        replyOperationId: "op_1",
        replyDraftVersion: 4,
      }),
    ).toEqual({ fresh: false, reason: "draft_version_mismatch" });
  });

  it("handles pause/resume timeout and crash recovery snapshot", () => {
    const paused = {
      stage: "PAUSED" as const,
      pausedFromStage: "CODING" as const,
    };
    expect(resolveResumeStage(paused, "ai_coding", 2000, 1000)).toEqual({
      nextStage: "CODING",
      timedOut: false,
      endReason: null,
    });
    expect(resolveResumeStage(paused, "ai_coding", 1000, 2000)).toEqual({
      nextStage: "DEBRIEF",
      timedOut: true,
      endReason: "timeout",
    });

    const recovered = computeCrashRecoveryState(
      {
        id: "s1",
        cardId: "attention.self",
        snapshotDigest: "d1",
        reviewItemId: null,
        parentSessionId: null,
        mode: "practice",
        strictness: "standard",
        assistLevel: "L2",
        stage: "CODING",
        pausedFromStage: null,
        endReason: null,
        version: 4,
        draftCode: "def attn(): pass",
        draftAnswer: "",
        solutionExposed: false,
        pendingOperationId: "op_dangling",
        elapsedSeconds: 42,
        aiSuggestedRating: null,
        userFinalRating: null,
        debriefSummaryJson: null,
        startedAt: "2026-12-28T00:00:00.000Z",
        endedAt: null,
        updatedAt: "2026-12-28T00:00:42.000Z",
      } satisfies SessionRecord,
      "ai_coding",
    );
    expect(recovered.clearedStaleOperationId).toBe("op_dangling");
    expect(recovered.draftCode).toBe("def attn(): pass");
    expect(recovered.shouldResumeToStage).toBe("CODING");

    expect(canRevealSolution("learning", "CODING", null)).toBe(true);
    expect(canRevealSolution("practice", "CODING", null)).toBe(false);
    expect(canRevealSolution("practice", "GUIDED_REVIEW", "gave_up")).toBe(true);
  });
});

describe("Assessment & Weakness Rules (pure domain)", () => {
  it("rejects fabricated or out-of-session evidence_ids and keeps omitted required criteria unassessed", () => {
    let seq = 0;
    const result = validateAssessmentsAgainstRubric({
      sessionId: "sess_1",
      cardId: "attention.self",
      rubricRevision: 1,
      rubric: SAMPLE_RUBRIC,
      validEvidenceIds: new Set(["obs_1"]),
      outputs: [
        {
          criterion_id: "scaling",
          skill_id: "attention.scaling",
          verdict: "pass",
          evidence_ids: ["obs_other_session"],
          assistance_used: [],
          confidence: 0.9,
          rationale: "Claimed pass with foreign evidence.",
        },
      ],
      evaluatorType: "llm",
      evaluatorModel: "test-model",
      promptVersion: "v1",
      createdAt: "2026-12-28T00:00:00.000Z",
      nextId: (p) => `${p}_${++seq}`,
    });

    expect(result.valid).toBe(false);
    expect(result.rejectedReasons[0]).toMatch(/invalid or out-of-session/i);
    expect(result.coverageComplete).toBe(false);

    const partialValid = validateAssessmentsAgainstRubric({
      sessionId: "sess_1",
      cardId: "attention.self",
      rubricRevision: 1,
      rubric: SAMPLE_RUBRIC,
      validEvidenceIds: new Set(["obs_1"]),
      outputs: [
        {
          criterion_id: "mask",
          skill_id: "tensor.mask_broadcast",
          verdict: "pass",
          evidence_ids: ["obs_1"],
          assistance_used: [],
          confidence: 0.85,
          rationale: "Handled mask broadcast properly.",
        },
      ],
      evaluatorType: "llm",
      evaluatorModel: "test-model",
      promptVersion: "v1",
      createdAt: "2026-12-28T00:00:00.000Z",
      nextId: (p) => `${p}_${++seq}`,
    });

    expect(partialValid.valid).toBe(true);
    expect(partialValid.coverageComplete).toBe(false);
    expect(partialValid.requiredUnassessedIds).toEqual(["scaling"]);
  });

  it("deduplicates weakness findings max 1 per skill per session and ignores lookup-only sessions", () => {
    const lookups: ObservationRecord[] = [
      {
        id: "obs_l1",
        sessionId: "s1",
        cardId: "attention.self",
        eventType: "syntax_lookup",
        payloadJson: '{"topic":"numpy.expand_dims"}',
        createdAt: "2026-12-28T00:00:01.000Z",
        deletedAt: null,
      },
      {
        id: "obs_l2",
        sessionId: "s1",
        cardId: "attention.self",
        eventType: "syntax_lookup",
        payloadJson: '{"topic":"numpy.where"}',
        createdAt: "2026-12-28T00:00:02.000Z",
        deletedAt: null,
      },
    ];

    expect(isSyntaxLookupOnly(lookups, [], "tensor.mask_broadcast")).toBe(true);
    expect(
      extractWeaknessCandidatesFromSession({
        assessments: [],
        observations: lookups,
        defaultTaskKey: "attention.self",
        solutionExposed: false,
        hadAssistance: false,
      }),
    ).toEqual([]);

    const candidates = extractWeaknessCandidatesFromSession({
      assessments: [
        {
          id: "a1",
          sessionId: "s1",
          cardId: "attention.self",
          rubricRevision: 1,
          criterionId: "mask_1",
          skillId: "tensor.mask_broadcast",
          verdict: "fail",
          evidenceIds: ["obs_run"],
          assistanceUsed: [],
          confidence: 0.9,
          rationale: "Wrong broadcast axis.",
          evaluatorType: "llm",
          evaluatorModel: "m",
          promptVersion: "v1",
          required: true,
          evidenceInvalidated: false,
          createdAt: "2026-12-28T00:00:05.000Z",
        },
        {
          id: "a2",
          sessionId: "s1",
          cardId: "attention.self",
          rubricRevision: 1,
          criterionId: "mask_2",
          skillId: "tensor.mask_broadcast",
          verdict: "partial",
          evidenceIds: ["obs_run"],
          assistanceUsed: [],
          confidence: 0.8,
          rationale: "Causal shape edge case.",
          evaluatorType: "llm",
          evaluatorModel: "m",
          promptVersion: "v1",
          required: true,
          evidenceInvalidated: false,
          createdAt: "2026-12-28T00:00:06.000Z",
        },
      ],
      observations: lookups,
      defaultTaskKey: "attention.self",
      solutionExposed: false,
      hadAssistance: false,
    });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]!.supportingAssessmentIds).toEqual(["a1", "a2"]);

    // Non-targeted failure creates "proposed"; targeted independent failure confirms it
    const proposed = applyWeaknessCandidate({
      existing: null,
      candidate: candidates[0]!,
      sessionId: "s1",
      isTargetedCheckForSkill: false,
      nowIso: "2026-12-28T00:00:10.000Z",
      nextId: () => "w1",
    });
    expect(proposed.status).toBe("proposed");

    const confirmed = applyWeaknessCandidate({
      existing: proposed,
      candidate: candidates[0]!,
      sessionId: "s2",
      isTargetedCheckForSkill: true,
      nowIso: "2026-12-29T00:00:10.000Z",
      nextId: () => "w1",
    });
    expect(confirmed.status).toBe("confirmed");
    expect(confirmed.distinctAttemptCount).toBe(2);
  });

  it("reports Insufficient data on 0-denominator transfer metric", () => {
    const empty = computeTransferMetric([]);
    expect(empty.insufficientData).toBe(true);
    expect(empty.passRate).toBeNull();
    expect(empty.displayPassRate).toBe("Insufficient data");

    const withAssistedOnly = computeTransferMetric([
      {
        skillId: "tensor.mask_broadcast",
        confirmedAt: "2026-12-28T00:00:00.000Z",
        firstEligibleAttempt: {
          variantCardId: "attention.multi_head",
          isDifferentVariant: true,
          hadHints: true, // ineligible
          hadLookups: false,
          hadAutocomplete: false,
          solutionExposed: false,
          verdict: "pass",
          evidenceInvalidated: false,
        },
      },
    ]);
    expect(withAssistedOnly.checkedGapsCount).toBe(0);
    expect(withAssistedOnly.insufficientData).toBe(true);

    const eligible = computeTransferMetric([
      {
        skillId: "tensor.mask_broadcast",
        confirmedAt: "2026-12-28T00:00:00.000Z",
        firstEligibleAttempt: {
          variantCardId: "attention.multi_head",
          isDifferentVariant: true,
          hadHints: false,
          hadLookups: false,
          hadAutocomplete: false,
          solutionExposed: false,
          verdict: "pass",
          evidenceInvalidated: false,
        },
      },
    ]);
    expect(eligible.insufficientData).toBe(false);
    expect(eligible.passRate).toBe(1);
    expect(eligible.displayPassRate).toBe("1/1 (100%)");
  });

  it("builds static offline debrief and conservative suggested rating", () => {
    let i = 0;
    const debrief = buildStaticRubricDebrief({
      sessionId: "s1",
      cardId: "attention.self",
      rubricRevision: 1,
      rubric: SAMPLE_RUBRIC,
      manualAssessments: [
        { criterionId: "scaling", verdict: "pass", rationale: "Explained variance." },
      ],
      validEvidenceIds: new Set(["o1"]),
      assistanceUsed: [],
      latestRunVerdict: "AC",
      solutionExposed: false,
      mode: "practice",
      hasTargetReviewItem: true,
      createdAt: "2026-12-28T00:00:00.000Z",
      nextId: (p) => `${p}_${++i}`,
    });

    expect(debrief.coverageComplete).toBe(false);
    expect(debrief.requiredUnassessedIds).toEqual(["mask"]);
    expect(debrief.suggestedRating).toBe("good");

    const learningRating = deriveConservativeSuggestedRating({
      mode: "learning",
      hasTargetReviewItem: true,
      solutionExposed: false,
      assistanceUsed: [],
      latestRunVerdict: "AC",
      assessments: [],
    });
    expect(learningRating.rating).toBeNull();
  });
});
