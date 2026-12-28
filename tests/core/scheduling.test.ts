import { describe, expect, it } from "vitest";
import {
  evaluateRatingPolicy,
  orderDueQueue,
  selectStarterExercise,
} from "@/core/scheduling";
import { PINNED_SCHEDULER_VERSION, TsFsrsAdapter } from "@/infrastructure/fsrs";
import type { CardRecord, FsrsStateRecord, ReviewItem } from "@/core/contracts";

describe("Scheduling Policy & TsFsrsAdapter", () => {
  it("blocks Learning mode ratings and warns when solution was exposed", () => {
    expect(
      evaluateRatingPolicy({
        mode: "learning",
        targetReviewItemId: "ri_1",
        requestedRating: "good",
        solutionExposed: false,
      }).shouldGrade,
    ).toBe(false);

    expect(
      evaluateRatingPolicy({
        mode: "practice",
        targetReviewItemId: "ri_1",
        requestedRating: null,
        solutionExposed: false,
      }).shouldGrade,
    ).toBe(false);

    const exposed = evaluateRatingPolicy({
      mode: "practice",
      targetReviewItemId: "ri_1",
      requestedRating: "good",
      solutionExposed: true,
    });
    expect(exposed.shouldGrade).toBe(true);
    expect(exposed.warning).toMatch(/revealed/i);
  });

  it("orders due queue oldest-first (skill_task ahead on tie) and picks attention.self starter", () => {
    const mkItem = (id: string, targetType: "card" | "skill_task"): ReviewItem => ({
      id,
      cardId: "attention.self",
      skillId: targetType === "skill_task" ? "tensor.mask_broadcast" : null,
      taskKey: id,
      targetType,
      prompt: "p",
      successCondition: "s",
      compatibleSnapshotDigest: null,
      status: "active",
      version: 1,
      createdAt: "2026-12-28T00:00:00.000Z",
      updatedAt: "2026-12-28T00:00:00.000Z",
    });
    const mkState = (id: string, due: string): FsrsStateRecord => ({
      reviewItemId: id,
      state: "new",
      due,
      stability: 0,
      difficulty: 0,
      elapsedDays: 0,
      scheduledDays: 0,
      learningSteps: 0,
      reps: 0,
      lapses: 0,
      lastReview: null,
      schedulerVersion: PINNED_SCHEDULER_VERSION,
      schedulerConfigJson: "{}",
      version: 1,
      updatedAt: due,
    });

    const ordered = orderDueQueue([
      {
        reviewItem: mkItem("card_tie", "card"),
        fsrsState: mkState("card_tie", "2026-12-28T01:00:00.000Z"),
        card: null,
      },
      {
        reviewItem: mkItem("skill_tie", "skill_task"),
        fsrsState: mkState("skill_tie", "2026-12-28T01:00:00.000Z"),
        card: null,
      },
      {
        reviewItem: mkItem("oldest", "card"),
        fsrsState: mkState("oldest", "2026-12-27T01:00:00.000Z"),
        card: null,
      },
    ]);
    expect(ordered.map((x) => x.reviewItem.id)).toEqual([
      "oldest",
      "skill_tie",
      "card_tie",
    ]);

    const cards: CardRecord[] = [
      {
        id: "softmax.stable",
        slug: "softmax-stable",
        type: "ai_coding",
        title: "Stable Softmax",
        domain: "ml",
        difficulty: "easy",
        tags: [],
        source: "seed",
        taskKey: "softmax.stable",
        contentPath: "content/ai-coding/softmax.md",
        contentRevision: 1,
        rubricRevision: 1,
        contentHash: "h",
        rubricHash: "h",
        fixturesHash: "h",
        activeSnapshotDigest: "d",
        timeBudgetMin: 15,
        skillIds: ["math.softmax"],
        cheatsheetRefs: [],
        archivedAt: null,
        compatibilityFlag: false,
        updatedAt: "2026-12-28T00:00:00.000Z",
      },
      {
        id: "attention.self",
        slug: "self-attention",
        type: "ai_coding",
        title: "Self-Attention",
        domain: "transformers",
        difficulty: "medium",
        tags: [],
        source: "seed",
        taskKey: "attention.self",
        contentPath: "content/ai-coding/self-attention.md",
        contentRevision: 1,
        rubricRevision: 1,
        contentHash: "h",
        rubricHash: "h",
        fixturesHash: "h",
        activeSnapshotDigest: "d",
        timeBudgetMin: 20,
        skillIds: ["tensor.mask_broadcast"],
        cheatsheetRefs: [],
        archivedAt: null,
        compatibilityFlag: false,
        updatedAt: "2026-12-28T00:00:00.000Z",
      },
    ];
    expect(selectStarterExercise(cards)?.id).toBe("attention.self");
  });

  it("pins ts-fsrs@6.0.1 deterministically and previews all 4 ratings", () => {
    const adapter = new TsFsrsAdapter({ enableFuzz: false });
    expect(adapter.schedulerVersion).toBe("ts-fsrs@6.0.1");

    const now = new Date("2026-12-28T00:00:00.000Z");
    const init = adapter.createInitialState("ri_1", now);
    expect(init.state).toBe("new");
    expect(init.schedulerVersion).toBe("ts-fsrs@6.0.1");

    const previews = adapter.previewRatings(init, now);
    expect(previews.again.nextState.reps).toBe(1);
    expect(previews.easy.nextState.due > previews.good.nextState.due).toBe(true);
    expect(previews.good.nextState.due > previews.again.nextState.due).toBe(true);

    const run1 = adapter.schedule(init, "good", now);
    const run2 = adapter.schedule(init, "good", now);
    expect(run1.nextState.due).toBe(run2.nextState.due);
    expect(run1.nextState.stability).toBe(run2.nextState.stability);
  });
});
