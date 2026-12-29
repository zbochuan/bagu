import { describe, expect, it } from "vitest";
import { fsrsStates } from "@/infrastructure/db/schema";
import type { DebriefSummary, EvaluatorResponse, RubricCriterion } from "@/core/contracts";
import {
  buildOutstandingProposals,
  classifyWeaknessCandidates,
} from "@/components/lib/weakness-helpers";
import { setupHarness } from "./harness";

describe("PR #14 review regression tests", () => {
  it("[P1] scopes non-drill targeted checks to the selected skill and refuses unrelated cards[0] fallback", async () => {
    let evaluatedRubricSkills: string[] = [];
    let evaluatedPrompt = "";
    const { app, repos, clock } = await setupHarness({
      evaluator: {
        async evaluate(req): Promise<EvaluatorResponse> {
          evaluatedRubricSkills = req.rubric.map((r) => r.skill_id);
          evaluatedPrompt = req.promptMarkdown;
          const ev = req.validEvidenceIds[0] ?? "";
          return {
            assessments: req.rubric.map((c) => ({
              criterion_id: c.id,
              skill_id: c.skill_id,
              verdict: "pass",
              evidence_ids: ev ? [ev] : [],
              assistance_used: [],
              confidence: 0.9,
              rationale: "Focused scaling pass.",
            })),
            interview_feedback: {
              correctness: "Passed scaling.",
              independence: "No hints.",
              reasoning: "Variance grows linearly with d_k.",
              expression: "Clear.",
            },
            suggested_rating: "good",
            suggested_rating_reason: "Passed targeted check.",
            proposed_tasks: [],
            model: "fake-eval",
            prompt_version: "v1",
          };
        },
      },
    });

    // Fail ONLY attention.scaling on attention.self (no syntax_drill exists for attention.scaling)
    const s1 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    const eval1 = await app.evaluateSession({
      sessionId: s1.session.id,
      preferManual: true,
      manualAssessments: [
        { criterionId: "scaling", verdict: "fail", rationale: "Forgot sqrt(d_k) variance proof." },
        { criterionId: "mask", verdict: "pass", rationale: "Mask broadcast ok." },
      ],
    });
    const done1 = await app.completeSession({
      sessionId: s1.session.id,
      expectedSessionVersion: eval1.session.version,
      rating: "good",
      enrollWeaknesses: [
        {
          skillId: "attention.scaling",
          title: "Explain 1/sqrt(d_k) variance scaling",
          prompt: "Derive why Var(q·k) = d_k for unit-variance entries.",
          successCondition: "Explain variance growth and softmax saturation.",
        },
      ],
    });
    const targetedItemId = done1.weaknessTransitions[0]!.reviewItemId!;

    // Launching targeted check shows ONLY the scoped prompt, 3-min budget, and scaling rubric
    const s2 = await app.startSession({
      cardId: "attention.self",
      reviewItemId: targetedItemId,
      mode: "practice",
      assistLevel: "L2",
    });
    expect(s2.snapshot.payload.title).toContain("attention.scaling");
    expect(s2.snapshot.payload.time_budget_min).toBeLessThanOrEqual(3);
    expect(s2.snapshot.payload.prompt_markdown).toContain("Derive why Var(q·k) = d_k");
    expect(s2.snapshot.payload.rubric.map((r) => r.skill_id)).toEqual(["attention.scaling"]);
    expect(s2.snapshot.payload.follow_up_prompts).toEqual([]);

    const detail = await app.getSessionDetail(s2.session.id);
    expect(detail.snapshot?.payload.rubric.map((r) => r.skill_id)).toEqual(["attention.scaling"]);

    await app.recordObservation({
      sessionId: s2.session.id,
      eventType: "answer_submit",
      payload: { text: "Variance scales with d_k so we divide by sqrt(d_k)." },
    });
    const eval2 = await app.evaluateSession({ sessionId: s2.session.id });
    expect(evaluatedRubricSkills).toEqual(["attention.scaling"]);
    expect(evaluatedPrompt).toContain("Derive why Var(q·k) = d_k");
    expect(eval2.debrief?.assessments.map((a) => a.skillId)).toEqual(["attention.scaling"]);

    // Skill in catalog with NO matching card must NOT attach to unrelated cards[0]
    await repos.skills.upsert({
      id: "orphan.skill",
      name: "Orphan Skill",
      domain: "misc",
      description: "No card covers this skill.",
      createdAt: clock.nowIso(),
    });
    await expect(
      app.enrollSkillWeakness({
        skillId: "orphan.skill",
        title: "Orphan check",
      }),
    ).rejects.toThrow(/No card covers skill "orphan\.skill"/);
  });

  it("[P1] filters unknown examiner-proposed skills in evaluateSession and rejects them cleanly at completion", async () => {
    const { app } = await setupHarness({
      evaluator: {
        async evaluate(req): Promise<EvaluatorResponse> {
          const ev = req.validEvidenceIds[0] ?? "";
          return {
            assessments: req.rubric.map((c) => ({
              criterion_id: c.id,
              skill_id: c.skill_id,
              verdict: "pass",
              evidence_ids: ev ? [ev] : [],
              assistance_used: [],
              confidence: 0.9,
              rationale: "ok",
            })),
            interview_feedback: {
              correctness: "ok",
              independence: "ok",
              reasoning: "ok",
              expression: "ok",
            },
            suggested_rating: "good",
            suggested_rating_reason: "ok",
            proposed_tasks: [
              {
                skill_id: "attention.missing",
                task_key: "attention.missing.drill",
                title: "Unknown skill drill",
                prompt: "Should be ignored.",
                success_condition: "N/A",
              },
              {
                skill_id: "attention.scaling",
                task_key: "attention.scaling.drill",
                title: "Valid scaling drill",
                prompt: "Explain 1/sqrt(d_k).",
                success_condition: "Pass without hints.",
              },
            ],
            model: "fake-eval",
            prompt_version: "v1",
          };
        },
      },
    });

    const s1 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    await app.runCode({ sessionId: s1.session.id, code: "def scaled_dot_product_attention(q,k,v,mask=None): return q" });
    const eval1 = await app.evaluateSession({ sessionId: s1.session.id });
    expect(eval1.debrief?.proposedWeaknesses.map((p) => p.skillId)).toEqual(["attention.scaling"]);
    expect(eval1.debrief?.warnings.some((w) => w.includes("attention.missing"))).toBe(true);

    // Calling completeSession directly with a stale/unknown skillId fails cleanly (not FK error)
    await expect(
      app.completeSession({
        sessionId: s1.session.id,
        expectedSessionVersion: eval1.session.version,
        rating: "good",
        enrollWeaknesses: [
          { skillId: "attention.missing", title: "Invalid skill" },
        ],
      }),
    ).rejects.toThrow(/unknown skill "attention\.missing"/i);
  });

  it("[P2] preserves Learning mode FSRS invariant when enrollWeaknesses is passed", async () => {
    const { app, dbHandle } = await setupHarness();
    const beforeRows = await dbHandle.db.select().from(fsrsStates);
    const queueBefore = (await app.getCommandCenter()).dueQueue;
    expect(beforeRows).toHaveLength(1);

    const s1 = await app.startSession({ cardId: "attention.self", mode: "learning" });
    const eval1 = await app.evaluateSession({
      sessionId: s1.session.id,
      preferManual: true,
      manualAssessments: [
        { criterionId: "scaling", verdict: "fail", rationale: "Missed scaling." },
      ],
    });

    // Attempting to enroll during learning completion must be rejected without creating fsrs_states rows
    await expect(
      app.completeSession({
        sessionId: s1.session.id,
        expectedSessionVersion: eval1.session.version,
        rating: null,
        enrollWeaknesses: [
          { skillId: "attention.scaling", title: "Scaling gap" },
        ],
      }),
    ).rejects.toThrow(/Learning mode cannot enroll FSRS-scheduled review items/i);

    const afterRejectRows = await dbHandle.db.select().from(fsrsStates);
    expect(afterRejectRows).toEqual(beforeRows);

    // Normal learning completion leaves fsrs_states untouched
    await app.completeSession({
      sessionId: s1.session.id,
      expectedSessionVersion: eval1.session.version,
      rating: null,
    });
    const afterNormalRows = await dbHandle.db.select().from(fsrsStates);
    expect(afterNormalRows).toEqual(beforeRows);
    expect((await app.getCommandCenter()).dueQueue).toEqual(queueBefore);
    expect((await app.exportWorkspaceData()).fsrsReviewLogs).toEqual([]);
  });

  it("[P2] rejects enrolling a dismissed skill instead of silently dropping it, and filters it from selectable candidates", async () => {
    const { app } = await setupHarness();

    const s1 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    const eval1 = await app.evaluateSession({
      sessionId: s1.session.id,
      preferManual: true,
      manualAssessments: [{ criterionId: "scaling", verdict: "fail", rationale: "Gap" }],
    });
    await app.completeSession({
      sessionId: s1.session.id,
      expectedSessionVersion: eval1.session.version,
      rating: "good",
    });

    const history = await app.getHistory();
    const w = history.weaknesses.find((x) => x.skillId === "attention.scaling")!;
    await app.manageWeakness({ weaknessId: w.id, action: "dismiss" });

    // Second session fails same skill: completeSession must reject enrolling dismissed skill
    const s2 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    const eval2 = await app.evaluateSession({
      sessionId: s2.session.id,
      preferManual: true,
      manualAssessments: [{ criterionId: "scaling", verdict: "fail", rationale: "Gap again" }],
    });
    await expect(
      app.completeSession({
        sessionId: s2.session.id,
        expectedSessionVersion: eval2.session.version,
        rating: "good",
        enrollWeaknesses: [{ skillId: "attention.scaling", title: "Scaling gap" }],
      }),
    ).rejects.toThrow(/dismissed in History/i);

    // UI classifier excludes dismissed and unknown skills
    const rubric: RubricCriterion[] = [
      {
        id: "scaling",
        skill_id: "attention.scaling",
        required: true,
        title: "Scaling",
        description: "",
        criteria: [],
      },
    ];
    const debrief: DebriefSummary = {
      sessionId: s2.session.id,
      cardId: "attention.self",
      rubricRevision: 1,
      coverageComplete: true,
      requiredUnassessedIds: [],
      assessments: [],
      interviewFeedback: { correctness: "", independence: "", reasoning: "", expression: "" },
      suggestedRating: "good",
      suggestedRatingReason: null,
      proposedWeaknesses: [
        {
          skillId: "attention.missing",
          taskKey: "missing.task",
          title: "Unknown",
          prompt: "",
          successCondition: "",
        },
      ],
      evaluatorType: "llm",
      warnings: [],
    };
    const classified = classifyWeaknessCandidates({
      rubric,
      debrief,
      verdictByCriterionId: new Map([["scaling", { verdict: "fail", rationale: "" }]]),
      drillMatches: {},
      existingWeaknesses: [{ ...w, status: "dismissed" }],
      knownSkillIds: ["attention.scaling", "tensor.mask_broadcast"],
    });
    expect(classified.items).toHaveLength(0);
    expect(classified.dismissedSkillIds).toEqual(["attention.scaling"]);
    expect(classified.unknownSkillIds).toEqual(["attention.missing"]);
  });

  it("[P2] keeps unselected examiner suggestions visible after completion and enrollable via enrollSkillWeakness", async () => {
    const { app } = await setupHarness();

    const debrief: DebriefSummary = {
      sessionId: "sess_1",
      cardId: "attention.self",
      rubricRevision: 1,
      coverageComplete: true,
      requiredUnassessedIds: [],
      assessments: [],
      interviewFeedback: { correctness: "", independence: "", reasoning: "", expression: "" },
      suggestedRating: "good",
      suggestedRatingReason: null,
      proposedWeaknesses: [
        {
          skillId: "attention.scaling",
          taskKey: "attention.scaling.drill",
          title: "Review sqrt(d_k) proof",
          prompt: "Derive dot-product variance.",
          successCondition: "Explain variance growth.",
        },
        {
          skillId: "attention.missing",
          taskKey: "missing.drill",
          title: "Unknown suggestion",
          prompt: "Hidden.",
          successCondition: "N/A",
        },
      ],
      evaluatorType: "llm",
      warnings: [],
    };

    const outstanding = buildOutstandingProposals({
      debrief,
      weaknesses: [],
      knownSkillIds: ["attention.scaling", "tensor.mask_broadcast"],
    });
    expect(outstanding.map((p) => p.skillId)).toEqual(["attention.scaling"]);

    // Enrolling the proposal directly creates the weakness row + active skill_task ReviewItem
    const enrolled = await app.enrollSkillWeakness({
      skillId: "attention.scaling",
      title: "Review sqrt(d_k) proof",
      prompt: "Derive dot-product variance.",
      successCondition: "Explain variance growth.",
    });
    expect(enrolled.weakness.status).toBe("confirmed");
    expect(enrolled.createdReviewItem?.targetType).toBe("skill_task");

    // Now deduplicated from outstanding proposals
    const afterEnroll = buildOutstandingProposals({
      debrief,
      weaknesses: [enrolled.weakness],
      knownSkillIds: ["attention.scaling", "tensor.mask_broadcast"],
    });
    expect(afterEnroll).toHaveLength(0);
  });
});
