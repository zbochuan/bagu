import { describe, expect, it } from "vitest";
import type { CardRecord, WeaknessItemRecord } from "@/core/contracts";
import { buildDailyPlan, type DueQueueEntry } from "@/core/scheduling";

function makeCard(
  id: string,
  type: CardRecord["type"],
  timeBudgetMin: number,
  skillIds: string[] = [`skill.${id}`],
): CardRecord {
  return {
    id,
    slug: id.replace(/[^a-z0-9]+/gi, "-").toLowerCase(),
    type,
    title: `Card ${id}`,
    domain: type === "leetcode" ? "algorithms" : "transformers",
    difficulty: "medium",
    tags: [],
    source: "seed",
    taskKey: id,
    contentPath: `content/${id}.md`,
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "h1",
    rubricHash: "r1",
    fixturesHash: "f1",
    activeSnapshotDigest: "s1",
    timeBudgetMin,
    skillIds,
    cheatsheetRefs: [],
    archivedAt: null,
    compatibilityFlag: false,
    updatedAt: "2026-12-29T00:00:00.000Z",
  };
}

function makeDue(id: string, card: CardRecord, due: string): DueQueueEntry {
  return {
    reviewItem: {
      id,
      cardId: card.id,
      skillId: null,
      taskKey: card.taskKey,
      targetType: "card",
      prompt: card.title,
      successCondition: "Pass fixtures and follow-up",
      compatibleSnapshotDigest: card.activeSnapshotDigest,
      status: "active",
      version: 1,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    fsrsState: {
      reviewItemId: id,
      due,
      stability: 2,
      difficulty: 5,
      elapsedDays: 1,
      scheduledDays: 2,
      learningSteps: 0,
      reps: 1,
      lapses: 0,
      state: "review",
      lastReview: "2026-12-27T00:00:00.000Z",
      schedulerVersion: "ts-fsrs@6",
      schedulerConfigJson: "{}",
      version: 1,
      updatedAt: "2026-12-27T00:00:00.000Z",
    },
    card,
  };
}

describe("buildDailyPlan (ADR-0010 §2.4)", () => {
  const ai1 = makeCard("attention.self", "ai_coding", 15, ["attention.scaling"]);
  const lc1 = makeCard("algo.two_sum", "leetcode", 10, ["algo.hash"]);
  const bagu1 = makeCard("bagu.flash", "bagu", 8, ["flash.tiling"]);
  const drill1 = makeCard("drill.mask", "syntax_drill", 3, ["attention.mask"]);
  const drill2 = makeCard("drill.heap", "syntax_drill", 3, ["algo.heap"]);
  const allCards = [ai1, lc1, bagu1, drill1, drill2];

  it("prioritizes due items, then confirmed weaknesses, then interleaved new cards within budget", () => {
    const dueEntry = makeDue("ri_lc1", lc1, "2026-12-28T00:00:00.000Z");
    const weakness: WeaknessItemRecord = {
      id: "wk_1",
      skillId: "attention.mask",
      taskKey: null,
      title: "Causal mask broadcasting",
      description: "Missed upper-triangular broadcast shape",
      status: "confirmed",
      severityScore: 0.8,
      evidenceCount: 2,
      distinctAttemptCount: 2,
      supportingAssessmentIds: ["a1"],
      latestSessionId: "sess_1",
      proposedReviewItemId: null,
      firstSeenAt: "2026-12-20T00:00:00.000Z",
      lastSeenAt: "2026-12-28T00:00:00.000Z",
      updatedAt: "2026-12-28T00:00:00.000Z",
    };

    const plan = buildDailyPlan({
      budgetMinutes: 30,
      dueQueue: [dueEntry],
      weaknesses: [weakness],
      cards: allCards,
      passedIds: [],
    });

    expect(plan.budgetMinutes).toBe(30);
    expect(plan.totalEstimatedMinutes).toBeLessThanOrEqual(30);
    expect(plan.tasks[0]?.reason).toBe("due");
    expect(plan.tasks[0]?.card.id).toBe("algo.two_sum");
    expect(plan.tasks[1]?.reason).toBe("weakness");
    expect(plan.tasks[1]?.card.id).toBe("drill.mask");
    expect(plan.tasks[2]?.reason).toBe("new");
  });

  it("interleaves new card types when the due queue is empty", () => {
    const plan = buildDailyPlan({
      budgetMinutes: 45,
      dueQueue: [],
      weaknesses: [],
      cards: allCards,
      passedIds: [],
    });

    const types = plan.tasks.map((t) => t.card.type);
    expect(types.slice(0, 4)).toEqual(["ai_coding", "leetcode", "bagu", "syntax_drill"]);
    expect(plan.totalEstimatedMinutes).toBeLessThanOrEqual(45);
  });

  it("always includes at least one task even if its budget exceeds the selected preset", () => {
    const longCard = makeCard("ai.long", "ai_coding", 25);
    const plan = buildDailyPlan({
      budgetMinutes: 15,
      dueQueue: [],
      weaknesses: [],
      cards: [longCard],
      passedIds: [],
    });
    expect(plan.tasks).toHaveLength(1);
    expect(plan.tasks[0]?.card.id).toBe("ai.long");
  });

  it("excludes deferred or swapped tasks without mutating dueQueue FSRS due timestamps", () => {
    const originalDue = "2026-12-28T00:00:00.000Z";
    const dueEntry = makeDue("ri_lc1", lc1, originalDue);

    const plan = buildDailyPlan({
      budgetMinutes: 30,
      dueQueue: [dueEntry],
      weaknesses: [],
      cards: allCards,
      deferredIds: ["ri_lc1"],
      swappedIds: ["attention.self"],
    });

    expect(plan.tasks.some((t) => t.id === "ri_lc1")).toBe(false);
    expect(plan.tasks.some((t) => t.card.id === "attention.self")).toBe(false);
    expect(dueEntry.fsrsState.due).toBe(originalDue);
  });
});
