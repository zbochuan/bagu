import { describe, expect, it } from "vitest";
import type { CardRecord, CardSnapshotRecord, ReviewItem, WeaknessItemRecord } from "@/core/contracts";
import { buildDailyPlan, type DueQueueEntry } from "@/core/scheduling";
import { TsFsrsAdapter } from "@/infrastructure/fsrs";
import {
  consumePlanStepForSession,
  clearPlan,
  fitResumedPlan,
  markPlanStepLaunched,
  readActivePlanState,
  resumePlanStepIds,
  readDeferred, saveDeferred,
  saveActivePlanSession,
  savePlanBudget,
  updateRemainingPlan,
  type StorageLike,
} from "@/components/lib/daily-plan-queue";
import { setupHarness } from "./harness";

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

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe("buildDailyPlan (ADR-0010 §2.4)", () => {
  const ai1 = makeCard("attention.self", "ai_coding", 15, ["attention.scaling"]);
  const lc1 = makeCard("algo.two_sum", "leetcode", 10, ["algo.hash"]);
  const bagu1 = makeCard("bagu.flash", "bagu", 8, ["flash.tiling"]);
  const drill1 = makeCard("drill.mask", "syntax_drill", 3, ["attention.mask"]);
  const drill2 = makeCard("drill.heap", "syntax_drill", 3, ["algo.heap"]);
  const allCards = [ai1, lc1, bagu1, drill1, drill2];

  it("rehydrates only eligible remaining tasks in saved order, including swapped rows", () => {
    const review = makeDue("ri_ai", ai1, "2026-12-20T00:00:00.000Z");
    const input = {
      cards: allCards,
      dueQueue: [review],
      weaknesses: [],
      budgetMinutes: 15,
    };
    expect(buildDailyPlan(input).tasks.map(t => t.id)).toEqual(["ri_ai"]);
    const plan = buildDailyPlan({
      ...input,
      resumeIds: [drill2.id, lc1.id, "missing", drill1.id, "ri_ai", lc1.id, bagu1.id],
      passedIds: [bagu1.id],
      deferredIds: [drill1.id, "ri_ai"],
    });
    expect(plan.tasks.map(t => t.id)).toEqual([drill2.id, lc1.id]);
    expect(plan.totalEstimatedMinutes).toBe(13);
    expect(buildDailyPlan({ ...input, resumeIds: ["removed"] }).tasks).toEqual([]);
  });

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

  it("uses overflow fallback only when nothing fits the budget", () => {
    const oversizedAi = makeCard("ai.long", "ai_coding", 20);
    const bagu12 = makeCard("bagu.twelve", "bagu", 12);
    const drill3 = makeCard("drill.three", "syntax_drill", 3);

    const fitted = buildDailyPlan({
      budgetMinutes: 15,
      dueQueue: [],
      weaknesses: [],
      cards: [oversizedAi, bagu12, drill3],
      passedIds: [],
    });
    expect(fitted.tasks.map((t) => t.card.id)).toEqual(["bagu.twelve", "drill.three"]);
    expect(fitted.totalEstimatedMinutes).toBe(15);

    const singleOversized = buildDailyPlan({
      budgetMinutes: 15,
      dueQueue: [],
      weaknesses: [],
      cards: [makeCard("ai.only", "ai_coding", 25)],
      passedIds: [],
    });
    expect(singleOversized.tasks.map((t) => t.card.id)).toEqual(["ai.only"]);
    expect(singleOversized.remainingCandidatesCount).toBe(0);
  });

  it("excludes deferred reviews from lower-priority pools without mutating FSRS due timestamps", () => {
    const originalDue = "2026-12-28T00:00:00.000Z";
    const bagu12 = makeCard("bagu.ddp", "bagu", 12, ["dist.ddp"]);
    const drill3 = makeCard("drill.gather", "syntax_drill", 3, ["torch.gather"]);
    const dueEntry = makeDue("ri_bagu_ddp", bagu12, originalDue);
    const weakness: WeaknessItemRecord = {
      id: "wk_ddp",
      skillId: "dist.ddp",
      taskKey: null,
      title: "DDP bucket size",
      description: "Missed grad bucketing",
      status: "confirmed",
      severityScore: 0.7,
      evidenceCount: 1,
      distinctAttemptCount: 1,
      supportingAssessmentIds: [],
      latestSessionId: "sess_x",
      proposedReviewItemId: null,
      firstSeenAt: "2026-12-20T00:00:00.000Z",
      lastSeenAt: "2026-12-28T00:00:00.000Z",
      updatedAt: "2026-12-28T00:00:00.000Z",
    };

    const plan = buildDailyPlan({
      budgetMinutes: 15,
      dueQueue: [dueEntry],
      weaknesses: [weakness],
      cards: [bagu12, drill3],
      deferredIds: ["ri_bagu_ddp"],
    });

    expect(plan.tasks.map((t) => t.card.id)).toEqual(["drill.gather"]);
    expect(dueEntry.fsrsState.due).toBe(originalDue);
  });

  it("excludes previously graded theory cards from New cards while keeping hotPassed AC-based", async () => {
    const { app, repos, clock } = await setupHarness();
    const fsrs = new TsFsrsAdapter({ enableFuzz: false });
    const nowIso = clock.nowIso();

    const baguCard: CardRecord = makeCard("bagu.kv_cache", "bagu", 10, ["kv.memory"]);
    const snapshot: CardSnapshotRecord = {
      digest: baguCard.activeSnapshotDigest,
      cardId: baguCard.id,
      contentRevision: 1,
      rubricRevision: 1,
      contentHash: "h1",
      rubricHash: "r1",
      fixturesHash: "f1",
      payload: {
        card_id: baguCard.id,
        content_revision: 1,
        rubric_revision: 1,
        type: "bagu",
        title: baguCard.title,
        domain: baguCard.domain,
        difficulty: baguCard.difficulty,
        task_key: baguCard.taskKey,
        skill_ids: baguCard.skillIds,
        prompt_markdown: "Explain KV cache memory footprint.",
        starter_code: "",
        solution_code: "",
        fixtures: [],
        rubric: [
          {
            id: "c1",
            skill_id: "kv.memory",
            required: true,
            title: "Memory formula",
            description: "Derive 2*L*B*S*H*d",
            criteria: ["States factor of 2 for K and V"],
          },
        ],
        follow_up_prompts: ["How does GQA reduce KV cache size?"],
        cheatsheet_refs: [],
        hints: [],
        time_budget_min: 10,
      },
      createdAt: nowIso,
    };
    const item: ReviewItem = {
      id: "ri_bagu_kv",
      cardId: baguCard.id,
      skillId: null,
      taskKey: baguCard.taskKey,
      targetType: "card",
      prompt: baguCard.title,
      successCondition: "Explains KV cache",
      compatibleSnapshotDigest: baguCard.activeSnapshotDigest,
      status: "active",
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await repos.skills.upsert({ id: "kv.memory", name: "KV Memory", domain: "transformers", description: "", createdAt: nowIso });
    await repos.cards.upsert(baguCard);
    await repos.snapshots.insertIfAbsent(snapshot);
    await repos.reviewItems.upsert(item);
    await repos.fsrs.upsertState(fsrs.createInitialState(item.id, clock.now()));

    const { session } = await app.startSession({ cardId: baguCard.id, mode: "practice", reviewItemId: item.id });
    const manualAssessments = [{ criterionId: "c1", verdict: "pass" as const, rationale: "Explained K and V.", evidenceIds: [] }];
    const givenUp = await app.giveUp({ sessionId: session.id, expectedVersion: session.version });
    const evaluated = await app.evaluateSession({
      sessionId: session.id,
      expectedVersion: givenUp.session.version,
      preferManual: true,
      manualAssessments,
    });
    await app.completeSession({
      sessionId: session.id,
      expectedSessionVersion: evaluated.session.version,
      rating: "good",
      manualAssessments,
    });

    const cc = await app.getCommandCenter({ budgetMinutes: 30 });
    expect(cc.dailyPlan.tasks.some((t) => t.card.id === baguCard.id && t.reason === "new")).toBe(false);
    expect(cc.hotPassed).toBe(0);
  });
});

describe("daily-plan-queue session binding", () => {
  const cardA = makeCard("card.a", "ai_coding", 10);
  const taskWhole = { id: "ri_whole_a", card: cardA, reviewItemId: "ri_whole_a", reason: "due" as const, estimatedMinutes: 10 };
  const taskSkill = { id: "ri_skill_a", card: cardA, reviewItemId: "ri_skill_a", reason: "due" as const, estimatedMinutes: 3 };
  const taskB = { id: "card.b", card: makeCard("card.b", "bagu", 8), reason: "new" as const, estimatedMinutes: 8 };

  for (const started of [false, true]) {
    it(`keeps progress when deferring the last ${started ? "started" : "unstarted"} task`, () => {
      const storage = createMemoryStorage();
      savePlanBudget(15, storage);
      saveActivePlanSession([taskWhole, taskSkill], taskWhole.id, "first", storage);
      consumePlanStepForSession("first", storage);
      if (started) markPlanStepLaunched(taskSkill.id, "second", storage);
      saveDeferred([taskSkill.id], new Date(), storage);
      updateRemainingPlan([], storage);
      const completed = [{ id: taskWhole.id, estimatedMinutes: 10 }];
      expect(readActivePlanState(storage)).toMatchObject({
        completed, budgetMinutes: 15, steps: [], activeStepId: null, activeSessionId: null,
      });
      expect(readActivePlanState(storage)?.completedDay).toBeUndefined();
      expect(consumePlanStepForSession("second", storage).isPlanSession).toBe(false);
      expect(consumePlanStepForSession("first", storage).isPlanSession).toBe(false);
      saveDeferred([], new Date(), storage);
      updateRemainingPlan([taskSkill], storage);
      expect(readActivePlanState(storage)).toMatchObject({ completed, steps: [{ id: taskSkill.id }] });
      saveActivePlanSession([taskSkill], taskSkill.id, "second", storage);
      consumePlanStepForSession("second", storage);
      expect(readActivePlanState(storage)).toMatchObject({
        completed: [...completed, { id: taskSkill.id, estimatedMinutes: 3 }],
        completedDay: new Date().toDateString(), steps: [],
      });
    });
  }

  it("uses remaining time when undoing multiple deferrals after a swap", () => {
    const storage = createMemoryStorage();
    const other = { ...taskB, id: "other", estimatedMinutes: 5 };
    saveActivePlanSession([taskWhole, taskB, taskSkill, other], taskWhole.id, "one", storage);
    consumePlanStepForSession("one", storage);
    saveDeferred([taskSkill.id, other.id, "unrelated"], new Date(), storage);
    updateRemainingPlan([taskB], storage);
    const swapped = { ...taskB, id: "swapped", estimatedMinutes: 17 };
    updateRemainingPlan([swapped], storage);
    const queue = readActivePlanState(storage)!;
    expect(resumePlanStepIds(queue)).toEqual([swapped.id, taskSkill.id, other.id]);
    const restored = fitResumedPlan({
      budgetMinutes: 30, totalEstimatedMinutes: 25, tasks: [swapped, taskSkill, other], remainingCandidatesCount: 0,
    }, queue);
    expect(restored.tasks.map(task => task.id)).toEqual([swapped.id, taskSkill.id]);
    expect(restored.totalEstimatedMinutes).toBe(20);
  });

  it("tracks only plan work through a return to Today, a swap, and a new budget", () => {
    const storage = createMemoryStorage();
    saveActivePlanSession([taskWhole, taskSkill, taskB], taskWhole.id, "first", storage);
    consumePlanStepForSession("first", storage);
    consumePlanStepForSession("first", storage);
    saveActivePlanSession([taskSkill, taskB], taskSkill.id, "second", storage);
    expect(readActivePlanState(storage)?.completed).toEqual([{ id: taskWhole.id, estimatedMinutes: 10 }]);
    updateRemainingPlan([taskB], storage);
    expect(readActivePlanState(storage)?.activeSessionId).toBeNull();
    expect(consumePlanStepForSession("second", storage).isPlanSession).toBe(false);
    expect(readActivePlanState(storage)?.steps.map(t => t.id)).toEqual([taskB.id]);
    savePlanBudget(60, storage);
    expect(readActivePlanState(storage)).toBeNull();
    saveActivePlanSession([taskB], taskB.id, "third", storage);
    expect(readActivePlanState(storage)?.completed).toEqual([]);
    consumePlanStepForSession("third", storage);
    clearPlan(storage);
    expect(readActivePlanState(storage)).toBeNull();
  });

  it("ignores expired, invalid, undated and empty queues without inventing a completion", () => {
    const storage = createMemoryStorage();
    saveActivePlanSession([taskB], taskB.id, "draft", storage);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(readActivePlanState(storage, tomorrow)).toBeNull();
    const state = readActivePlanState(storage)!;
    for (const entry of [{ ...state, day: undefined }, { ...state, steps: [null] }]) {
      storage.setItem("bagu.daily_plan.active_queue.v2", JSON.stringify(entry));
      expect(readActivePlanState(storage)).toBeNull();
    }
    saveActivePlanSession([taskB], taskB.id, "draft", storage);
    updateRemainingPlan([], storage);
    expect(readActivePlanState(storage)).toBeNull();
  });

  it("leaves the queue untouched for unrelated History views and consumes only the matching step ID", () => {
    const storage = createMemoryStorage();
    saveActivePlanSession([taskWhole, taskSkill, taskB], "ri_whole_a", "sess_plan_1", storage);

    // Unrelated session (e.g., opening old History item for card.b)
    expect(consumePlanStepForSession("sess_history_old", storage)).toEqual({
      isPlanSession: false,
      nextStep: null,
    });
    expect(readActivePlanState(storage)?.steps.map((s) => s.id)).toEqual([
      "ri_whole_a",
      "ri_skill_a",
      "card.b",
    ]);

    // Completing launched step removes ONLY ri_whole_a, preserving ri_skill_a on the same card
    const first = consumePlanStepForSession("sess_plan_1", storage);
    expect(first.isPlanSession).toBe(true);
    expect(first.nextStep?.id).toBe("ri_skill_a");
    expect(readActivePlanState(storage)?.steps.map((s) => s.id)).toEqual(["ri_skill_a", "card.b"]);

    // Re-mounting on the same completed session is idempotent
    const remount = consumePlanStepForSession("sess_plan_1", storage);
    expect(remount).toEqual(first);
    expect(readActivePlanState(storage)?.steps.map((s) => s.id)).toEqual(["ri_skill_a", "card.b"]);

    // Launching and completing step 2 -> step 3 -> complete
    markPlanStepLaunched("card.b", "skipped", storage);
    markPlanStepLaunched("ri_skill_a", "stale", storage, "other_session");
    expect(readActivePlanState(storage)?.activeSessionId).toBeNull();
    markPlanStepLaunched("ri_skill_a", "sess_plan_2", storage, "sess_plan_1");
    markPlanStepLaunched("ri_skill_a", "duplicate", storage);
    expect(readActivePlanState(storage)?.activeSessionId).toBe("sess_plan_2");
    const second = consumePlanStepForSession("sess_plan_2", storage);
    expect(second.isPlanSession).toBe(true);
    expect(second.nextStep?.id).toBe("card.b");

    markPlanStepLaunched("card.b", "sess_plan_3", storage);
    const third = consumePlanStepForSession("sess_plan_3", storage);
    expect(third.isPlanSession).toBe(true);
    expect(third.nextStep).toBeNull();
    expect(readActivePlanState(storage)?.completedDay).toBe(new Date().toDateString());
  });
});

describe("plan entry and day boundaries", () => {
  it("restores the latest matching practice draft without mixing modes or targets", async () => {
    const {app,clock,wholeCardItem} = await setupHarness();
    const cardId = wholeCardItem.cardId;
    const original = await app.startSession({cardId,mode:"practice"});
    clock.advanceMinutes(1);
    const newest = await app.startSession({cardId,mode:"practice"});
    await app.checkpointDraft({sessionId:newest.session.id,draftCode:"# existing answer"});
    clock.advanceMinutes(1);
    await app.startSession({cardId,mode:"learning"});
    await app.startSession({cardId,mode:"practice",reviewItemId:null});
    const plan = (await app.getCommandCenter({budgetMinutes:60})).dailyPlan;
    expect(plan.tasks.find(t=>t.card.id===cardId)?.draftId).toBe(newest.session.id);
    const queued = await app.getCommandCenter({
      budgetMinutes: 60,
      resumeIds: [plan.tasks.find(t => t.card.id === cardId)!.id],
      resumeSessionId: original.session.id,
    });
    expect(queued.dailyPlan.tasks.map(t => t.draftId)).toEqual([original.session.id]);
    for(let click=0;click<2;click++){
      const resumed = await app.startSession({cardId,mode:"practice",reviewItemId:wholeCardItem.id,reuseDraft:true});
      expect(resumed.session.id).toBe(newest.session.id);
      expect(resumed.session.draftCode).toBe("# existing answer");
    }
    expect((await app.listActiveDrafts()).map(d=>d.id)).toContain(original.session.id);
    expect(await app.listActiveDrafts()).toHaveLength(4);
  });

  it("keeps deferrals until local midnight and supports undo",()=>{
    const storage=createMemoryStorage();
    const today=new Date(2026,11,31,23,59);
    saveDeferred(["ri"],today,storage);
    expect(readDeferred(today,storage)).toEqual(["ri"]);
    expect(readDeferred(new Date(2027,0,1),storage)).toEqual([]);
    saveDeferred([],today,storage);
    expect(readDeferred(today,storage)).toEqual([]);
  });
});
