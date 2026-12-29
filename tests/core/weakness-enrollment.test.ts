import { describe, expect, it } from "vitest";
import type { CardRecord, CardSnapshotRecord, DebriefSummary, RubricCriterion } from "@/core/contracts";
import { buildEnrollableWeaknessItems, isActiveWeaknessStatus } from "@/components/lib/weakness-helpers";
import { adaptSessionDetail } from "@/app/api/_lib/adapters";
import { setupHarness } from "./harness";

async function seedBroadcastMaskDrill(
  repos: Awaited<ReturnType<typeof setupHarness>>["repos"],
  nowIso: string,
) {
  const drillSnap: CardSnapshotRecord = {
    digest: "snap_drill_mask_v1",
    cardId: "drill.numpy_broadcast_mask",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "ch_drill",
    rubricHash: "rh_drill",
    fixturesHash: "fh_drill",
    createdAt: nowIso,
    payload: {
      card_id: "drill.numpy_broadcast_mask",
      content_revision: 1,
      rubric_revision: 1,
      type: "syntax_drill",
      title: "Hide padding tokens in attention scores",
      domain: "ai_coding",
      difficulty: "easy",
      task_key: "drill.numpy_broadcast_mask",
      skill_ids: ["tensor.mask_broadcast"],
      entrypoint: "apply_key_padding_mask",
      prompt_markdown: "Expand (B, Sk) mask to (B, 1, 1, Sk).",
      starter_code: "def apply_key_padding_mask(scores, key_mask, mask_value=-1e9): pass\n",
      solution_code: "def apply_key_padding_mask(scores, key_mask, mask_value=-1e9): return scores\n",
      fixtures: [
        {
          id: "bmask_4d",
          name: "Broadcast (2, 3) key mask",
          args: [],
          kwargs: {},
          comparator_id: "tensor_allclose",
          comparator_config: { atol: 1e-5 },
          requires_torch: false,
          is_hidden: false,
        },
      ],
      rubric: [
        {
          id: "key_axis_expand",
          skill_id: "tensor.mask_broadcast",
          required: true,
          title: "Expand (B, Sk) to (B, 1, 1, Sk)",
          description: "Align mask axis.",
          criteria: ["Use None/newaxis along heads and queries."],
        },
      ],
      follow_up_prompts: [],
      cheatsheet_refs: [],
      hints: [],
      time_budget_min: 3,
    },
  };

  const drillCard: CardRecord = {
    id: "drill.numpy_broadcast_mask",
    slug: "drill-numpy-broadcast-mask",
    type: "syntax_drill",
    title: "Hide padding tokens in attention scores",
    domain: "ai_coding",
    difficulty: "easy",
    tags: ["syntax-drill"],
    source: "seed",
    taskKey: "drill.numpy_broadcast_mask",
    contentPath: "content/syntax-drills/numpy-broadcast-mask.md",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "ch_drill",
    rubricHash: "rh_drill",
    fixturesHash: "fh_drill",
    activeSnapshotDigest: drillSnap.digest,
    timeBudgetMin: 3,
    skillIds: ["tensor.mask_broadcast"],
    cheatsheetRefs: [],
    archivedAt: null,
    compatibilityFlag: false,
    updatedAt: nowIso,
  };

  await repos.cards.upsert(drillCard);
  await repos.skills.replaceCardSkills(drillCard.id, drillCard.skillIds);
  await repos.snapshots.insertIfAbsent(drillSnap);
  return drillCard;
}

describe("Atomic weakness drills & targeted check progression (#5)", () => {
  it("prefers linking a matching 3-minute syntax_drill on create_review_item and promotes proposed -> confirmed on reuse", async () => {
    const { app, repos, clock } = await setupHarness();
    const drill = await seedBroadcastMaskDrill(repos, clock.nowIso());

    const s1 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    const eval1 = await app.evaluateSession({
      sessionId: s1.session.id,
      preferManual: true,
      manualAssessments: [
        { criterionId: "scaling", verdict: "pass", rationale: "Good scaling." },
        { criterionId: "mask", verdict: "fail", rationale: "Wrong mask axis." },
      ],
    });
    await app.completeSession({
      sessionId: s1.session.id,
      expectedSessionVersion: eval1.session.version,
      rating: "good",
    });

    const history = await app.getHistory();
    const weakness = history.weaknesses.find((w) => w.skillId === "tensor.mask_broadcast")!;
    expect(weakness.status).toBe("proposed");

    const first = await app.manageWeakness({
      weaknessId: weakness.id,
      action: "create_review_item",
    });
    expect(first.createdReviewItem?.cardId).toBe(drill.id);
    expect(first.createdReviewItem?.targetType).toBe("skill_task");
    expect(first.weakness.status).toBe("confirmed");
    expect(first.weakness.proposedReviewItemId).toBe(first.createdReviewItem!.id);

    // Calling create_review_item again reuses the same ReviewItem idempotently
    // and still promotes a proposed weakness back to confirmed if needed.
    await repos.weaknesses.upsert({ ...first.weakness, status: "proposed" });
    const second = await app.manageWeakness({
      weaknessId: weakness.id,
      action: "create_review_item",
    });
    expect(second.createdReviewItem?.id).toBe(first.createdReviewItem!.id);
    expect(second.weakness.status).toBe("confirmed");

    // Immediately appears in Command Center Due Review Queue
    const cc = await app.getCommandCenter();
    expect(cc.dueQueue.some((d) => d.reviewItem.id === first.createdReviewItem!.id)).toBe(true);
  });

  it("enrolls weak sub-points during completeSession and tracks confirmed -> improving -> resolved progression", async () => {
    const { app, repos, clock } = await setupHarness();
    const drill = await seedBroadcastMaskDrill(repos, clock.nowIso());

    // Session 1: fail mask criterion on attention.self, enroll as 3m targeted item while rating Good
    const s1 = await app.startSession({ cardId: "attention.self", mode: "practice" });
    const eval1 = await app.evaluateSession({
      sessionId: s1.session.id,
      preferManual: true,
      manualAssessments: [
        { criterionId: "scaling", verdict: "pass", rationale: "Clean scaling." },
        { criterionId: "mask", verdict: "partial", rationale: "Missed (B, 1, 1, Sk)." },
      ],
    });

    const preDetail = await app.getSessionDetail(s1.session.id);
    expect(preDetail.drillMatches["tensor.mask_broadcast"]?.cardId).toBe(drill.id);

    const done1 = await app.completeSession({
      sessionId: s1.session.id,
      expectedSessionVersion: eval1.session.version,
      rating: "good",
      enrollWeaknesses: [
        {
          skillId: "tensor.mask_broadcast",
          title: "Gap in tensor.mask_broadcast: Mask broadcast",
          prompt: "Expand (B, Sk) to (B, 1, 1, Sk) cleanly.",
        },
      ],
    });

    expect(done1.weaknessTransitions).toHaveLength(1);
    expect(done1.weaknessTransitions[0]).toMatchObject({
      skillId: "tensor.mask_broadcast",
      previousStatus: null,
      nextStatus: "confirmed",
      targetCardId: drill.id,
      targetCardType: "syntax_drill",
      enrolled: true,
    });
    const targetedItemId = done1.weaknessTransitions[0]!.reviewItemId!;
    expect(targetedItemId).toBeTruthy();

    // Reloading session detail preserves weaknessTransitions and weaknesses
    const reloadedS1 = await app.getSessionDetail(s1.session.id);
    expect(reloadedS1.debrief?.weaknessTransitions).toHaveLength(1);
    expect(reloadedS1.weaknesses.some((w) => w.skillId === "tensor.mask_broadcast")).toBe(true);
    const adapted = adaptSessionDetail(reloadedS1, {
      privacyPolicy: "local_only",
      vimEnabled: false,
      cheatsheets: [],
    });
    expect(adapted?.weaknesses).toHaveLength(1);
    expect(adapted?.drillMatches["tensor.mask_broadcast"]?.cardId).toBe(drill.id);

    // Session 2: launch targeted check bound to the syntax_drill ReviewItem and pass independently
    clock.advanceDays(1);
    const s2 = await app.startSession({
      cardId: drill.id,
      reviewItemId: targetedItemId,
      mode: "practice",
      assistLevel: "L2",
    });
    const eval2 = await app.evaluateSession({
      sessionId: s2.session.id,
      preferManual: true,
      manualAssessments: [
        { criterionId: "key_axis_expand", verdict: "pass", rationale: "Clean broadcast." },
      ],
    });
    const done2 = await app.completeSession({
      sessionId: s2.session.id,
      expectedSessionVersion: eval2.session.version,
      rating: "good",
    });
    expect(done2.weaknessTransitions).toHaveLength(1);
    expect(done2.weaknessTransitions[0]).toMatchObject({
      skillId: "tensor.mask_broadcast",
      previousStatus: "confirmed",
      nextStatus: "improving",
    });

    // Session 3: pass independently on another variant -> resolved!
    clock.advanceDays(1);
    const s3 = await app.startSession({
      cardId: "attention.multi_head",
      mode: "practice",
      assistLevel: "L2",
    });
    const eval3 = await app.evaluateSession({
      sessionId: s3.session.id,
      preferManual: true,
      manualAssessments: [
        { criterionId: "mask_variant", verdict: "pass", rationale: "Handled (B, K) cleanly." },
      ],
    });
    const done3 = await app.completeSession({
      sessionId: s3.session.id,
      expectedSessionVersion: eval3.session.version,
      rating: null,
    });
    expect(done3.weaknessTransitions).toHaveLength(1);
    expect(done3.weaknessTransitions[0]).toMatchObject({
      skillId: "tensor.mask_broadcast",
      previousStatus: "improving",
      nextStatus: "resolved",
    });

    const reloadedS3 = await app.getSessionDetail(s3.session.id);
    expect(reloadedS3.debrief?.weaknessTransitions?.[0]?.nextStatus).toBe("resolved");
  });

  it("deduplicates enrollable weak sub-points across proposedWeaknesses and rubric verdicts", () => {
    const rubric: RubricCriterion[] = [
      {
        id: "scaling",
        skill_id: "attention.scaling",
        required: true,
        title: "Dot-product scaling",
        description: "Scale by 1/sqrt(d_k).",
        criteria: [],
      },
      {
        id: "mask",
        skill_id: "tensor.mask_broadcast",
        required: true,
        title: "Mask broadcasting",
        description: "Align mask.",
        criteria: [],
      },
    ];
    const debrief: DebriefSummary = {
      sessionId: "sess_1",
      cardId: "attention.self",
      rubricRevision: 1,
      coverageComplete: true,
      requiredUnassessedIds: [],
      assessments: [],
      interviewFeedback: {
        correctness: "",
        independence: "",
        reasoning: "",
        expression: "",
      },
      suggestedRating: "hard",
      suggestedRatingReason: null,
      proposedWeaknesses: [
        {
          skillId: "tensor.mask_broadcast",
          taskKey: "tensor.mask_broadcast.drill",
          title: "Mask broadcast drill",
          prompt: "Practice key padding mask alignment.",
          successCondition: "Pass without hints.",
        },
      ],
      evaluatorType: "llm",
      warnings: [],
    };
    const items = buildEnrollableWeaknessItems({
      rubric,
      debrief,
      verdictByCriterionId: new Map([
        ["scaling", { verdict: "pass", rationale: "Great" }],
        ["mask", { verdict: "fail", rationale: "Wrong shape" }],
      ]),
      drillMatches: {
        "tensor.mask_broadcast": {
          cardId: "drill.numpy_broadcast_mask",
          title: "Hide padding tokens in attention scores",
          type: "syntax_drill",
        },
      },
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      skillId: "tensor.mask_broadcast",
      source: "proposed",
      targetCardId: "drill.numpy_broadcast_mask",
    });
    expect(isActiveWeaknessStatus("proposed")).toBe(true);
    expect(isActiveWeaknessStatus("confirmed")).toBe(true);
    expect(isActiveWeaknessStatus("improving")).toBe(true);
    expect(isActiveWeaknessStatus("resolved")).toBe(false);
    expect(isActiveWeaknessStatus("dismissed")).toBe(false);
  });
});
