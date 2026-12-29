import { describe, expect, it } from "vitest";
import { computeDeterministicPrefills } from "@/core/assessment";
import type { ReviewItem, RubricCriterion, RunnerResult } from "@/core/contracts";
import { TsFsrsAdapter } from "@/infrastructure/fsrs";
import { adaptSessionDetail } from "@/app/api/_lib/adapters";
import { setupHarness } from "./harness";

const SAMPLE_RUBRIC: RubricCriterion[] = [
  {
    id: "scaling",
    skill_id: "attention.scaling",
    required: true,
    title: "Dot-product scaling",
    description: "Scale QK^T by 1/sqrt(d_k).",
    criteria: ["Divide dot product by sqrt(d_k)."],
  },
  {
    id: "mask",
    skill_id: "tensor.mask_broadcast",
    required: true,
    title: "Mask broadcast",
    description: "Align key padding mask across heads and queries.",
    criteria: ["Broadcast (B, K) mask to (B, 1, 1, K)."],
  },
];

function makeRun(
  verdict: RunnerResult["verdict"],
  cases: RunnerResult["cases"],
  error: string | null = null,
): RunnerResult {
  return {
    verdict,
    phase: "complete",
    error,
    startup_ms: 1,
    import_ms: 1,
    execution_ms: 2,
    validation_ms: 1,
    stdout: "",
    stderr: "",
    truncated: false,
    stdout_truncated: false,
    stderr_truncated: false,
    cases,
  };
}

describe("Deterministic debrief pre-fill suggestions (#10)", () => {
  it("returns empty suggestions when neither test run nor solution reveal exists", () => {
    const result = computeDeterministicPrefills({
      rubric: SAMPLE_RUBRIC,
      latestRun: null,
      latestRunObservationId: null,
      assistanceUsed: [],
      solutionExposed: false,
      existingAssessments: [],
    });
    expect(result).toEqual({});
  });

  it("suggests pass for unassisted AC and partial for hinted AC", () => {
    const acRun = makeRun("AC", [
      {
        id: "fx_1",
        name: "Scaled attention",
        verdict: "AC",
        passed: true,
        phase: "complete",
        execution_ms: 2,
        validation_ms: 1,
        message: "ok",
        details: {},
      },
    ]);

    const unassisted = computeDeterministicPrefills({
      rubric: SAMPLE_RUBRIC,
      latestRun: acRun,
      latestRunObservationId: "obs_ac_1",
      assistanceUsed: [],
      solutionExposed: false,
      existingAssessments: [],
    });
    expect(unassisted.scaling).toMatchObject({
      verdict: "pass",
      source: "ac_unassisted",
      evidenceIds: ["obs_ac_1"],
    });
    expect(unassisted.mask).toMatchObject({
      verdict: "pass",
      source: "ac_unassisted",
      evidenceIds: ["obs_ac_1"],
    });

    const assisted = computeDeterministicPrefills({
      rubric: SAMPLE_RUBRIC,
      latestRun: acRun,
      latestRunObservationId: "obs_ac_2",
      assistanceUsed: ["hint:intuition"],
      solutionExposed: false,
      existingAssessments: [],
    });
    expect(assisted.scaling?.verdict).toBe("partial");
    expect(assisted.scaling?.source).toBe("ac_assisted");
  });

  it("targets failed criteria on explicit test failure and never overwrites verified verdicts", () => {
    const waRun = makeRun("WA", [
      {
        id: "fx_mask_b11k",
        name: "Key padding mask broadcast",
        verdict: "WA",
        passed: false,
        phase: "complete",
        execution_ms: 2,
        validation_ms: 1,
        message: "mask shape mismatch",
        details: {},
      },
    ]);

    const prefills = computeDeterministicPrefills({
      rubric: SAMPLE_RUBRIC,
      latestRun: waRun,
      latestRunObservationId: "obs_wa_1",
      assistanceUsed: [],
      solutionExposed: false,
      existingAssessments: [],
    });
    expect(prefills.mask).toMatchObject({
      verdict: "fail",
      source: "test_failure",
      evidenceIds: ["obs_wa_1"],
    });
    expect(prefills.scaling).toBeUndefined();

    // Verified LLM/manual verdicts are never overwritten
    const untouched = computeDeterministicPrefills({
      rubric: SAMPLE_RUBRIC,
      latestRun: waRun,
      latestRunObservationId: "obs_wa_1",
      assistanceUsed: [],
      solutionExposed: false,
      existingAssessments: [{ criterionId: "mask", verdict: "pass" }],
    });
    expect(untouched.mask).toBeUndefined();
  });

  it("marks criteria fail when solution was revealed before AC and handles syntax error runs", () => {
    const revealed = computeDeterministicPrefills({
      rubric: SAMPLE_RUBRIC,
      latestRun: null,
      latestRunObservationId: null,
      assistanceUsed: ["solution_reveal"],
      solutionExposed: true,
      existingAssessments: [],
    });
    expect(revealed.scaling).toMatchObject({
      verdict: "fail",
      source: "solution_revealed",
    });

    const syntaxErr = makeRun("SYNTAX_ERROR", [], "SyntaxError: invalid syntax");
    const errPrefill = computeDeterministicPrefills({
      rubric: SAMPLE_RUBRIC,
      latestRun: syntaxErr,
      latestRunObservationId: "obs_syn",
      assistanceUsed: [],
      solutionExposed: false,
      existingAssessments: [],
    });
    expect(errPrefill.scaling?.verdict).toBe("fail");
    expect(errPrefill.mask?.verdict).toBe("fail");
  });
});

describe("Draft management and Next-in-Queue progression (#10)", () => {
  it("lists multiple active drafts newest-first and safely discards only incomplete drafts", async () => {
    const { app, repos, clock } = await setupHarness();

    const s1 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    await app.runCode({ sessionId: s1.session.id, code: "pass" });
    clock.advanceMinutes(5);
    const s2 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    clock.advanceMinutes(5);
    const s3 = await app.startSession({ cardId: "attention.multi_head", mode: "learning" });

    const drafts = await app.listActiveDrafts();
    expect(drafts.map((d) => d.id)).toEqual([s3.session.id, s2.session.id, s1.session.id]);

    // Version conflict guard
    await expect(
      app.discardDraft({ sessionId: s2.session.id, expectedVersion: 99 }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });

    // Discard s1 (has observations & messages)
    const discarded = await app.discardDraft({ sessionId: s1.session.id });
    expect(discarded).toEqual({
      sessionId: s1.session.id,
      cardId: "attention.self",
      discarded: true,
    });
    expect(await repos.sessions.findById(s1.session.id)).toBeNull();
    expect(await repos.observations.listBySessionId(s1.session.id, { includeDeleted: true })).toEqual([]);
    expect(await repos.messages.listBySessionId(s1.session.id, { includeDeleted: true })).toEqual([]);

    // Remaining drafts untouched
    const afterDiscard = await app.listActiveDrafts();
    expect(afterDiscard.map((d) => d.id)).toEqual([s3.session.id, s2.session.id]);

    // Complete s2 and verify completed sessions cannot be discarded
    const evalRes = await app.evaluateSession({ sessionId: s2.session.id, preferManual: true });
    await app.completeSession({
      sessionId: s2.session.id,
      expectedSessionVersion: evalRes.session.version,
      rating: "good",
    });
    await expect(app.discardDraft({ sessionId: s2.session.id })).rejects.toMatchObject({
      code: "INVALID_TRANSITION",
    });
  });

  it("populates completionSummary with FSRS interval delta, queue progress, and next due item", async () => {
    const { app, repos, clock } = await setupHarness();
    const fsrs = new TsFsrsAdapter({ enableFuzz: false });

    // Add a second due review item so queue has 2 items today
    const secondItem: ReviewItem = {
      id: "ri_mha_card",
      cardId: "attention.multi_head",
      skillId: null,
      taskKey: "attention.multi_head",
      targetType: "card",
      prompt: "Implement Multi-Head Attention mask variant.",
      successCondition: "Pass fixtures.",
      compatibleSnapshotDigest: "snap_mha_v1",
      status: "active",
      version: 1,
      createdAt: clock.nowIso(),
      updatedAt: clock.nowIso(),
    };
    await repos.reviewItems.upsert(secondItem);
    await repos.fsrs.upsertState({
      ...fsrs.createInitialState(secondItem.id, clock.now()),
      reps: 1,
      state: "review",
      scheduledDays: 3,
      due: clock.nowIso(),
    });

    // Complete first due card
    const s1 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    const eval1 = await app.evaluateSession({ sessionId: s1.session.id, preferManual: true });
    await app.completeSession({
      sessionId: s1.session.id,
      expectedSessionVersion: eval1.session.version,
      rating: "good",
    });

    const detail1 = await app.getSessionDetail(s1.session.id);
    const adapted1 = adaptSessionDetail(detail1, {
      privacyPolicy: "local_only",
      vimEnabled: false,
      cheatsheets: [],
    });
    expect(adapted1?.completionSummary).not.toBeNull();
    expect(adapted1?.completionSummary?.priorReps).toBe(0);
    expect(adapted1?.completionSummary?.nextScheduledDays).toBeGreaterThanOrEqual(0);
    expect(adapted1?.completionSummary?.rating).toBe("good");
    expect(adapted1?.completionSummary?.queueProgress).toEqual({
      completedToday: 1,
      dueRemaining: 1,
      totalToday: 2,
    });
    expect(adapted1?.completionSummary?.nextDue).toMatchObject({
      reviewItemId: secondItem.id,
      cardId: "attention.multi_head",
      cardType: "ai_coding",
    });

    // Complete second due card -> queue is clear
    const s2 = await app.startSession({
      cardId: "attention.multi_head",
      reviewItemId: secondItem.id,
      mode: "practice",
    });
    const eval2 = await app.evaluateSession({ sessionId: s2.session.id, preferManual: true });
    await app.completeSession({
      sessionId: s2.session.id,
      expectedSessionVersion: eval2.session.version,
      rating: "easy",
    });

    const detail2 = await app.getSessionDetail(s2.session.id);
    expect(detail2.queueProgress).toEqual({
      completedToday: 2,
      dueRemaining: 0,
      totalToday: 2,
    });
    expect(detail2.nextDue).toBeNull();
  });
});
