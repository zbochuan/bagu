import { describe, expect, it } from "vitest";
import { setupHarness } from "./harness";

async function setupPlan() {
  const harness = await setupHarness();
  const { app, wholeCardItem, repos, clock } = harness;
  const cardId = wholeCardItem.cardId;
  async function markDue() {
    const latest = await repos.fsrs.getState(wholeCardItem.id);
    await repos.fsrs.upsertState({
      ...latest!, state: "review", reps: 1, scheduledDays: 3, due: clock.nowIso(),
    });
  }
  async function completeSingle(rating: "good" | null, mode: "learning" | "practice" = "practice") {
    clock.advanceMinutes(1);
    const { session } = await app.startSession({ cardId, mode });
    await app.runCode({ sessionId: session.id, code: "return 42" });
    await app.submitAnswer({
      sessionId: session.id, answer: "The scale controls variance.", skipRemainingProbes: true,
    });
    const evaluation = await app.evaluateSession({ sessionId: session.id, preferManual: true });
    await app.completeSession({
      sessionId: session.id, expectedSessionVersion: evaluation.session.version, rating,
    });
    return app.getSessionDetail(session.id);
  }
  return { ...harness, cardId, markDue, completeSingle };
}

describe("A launched daily plan owns the exact practice draft until completion", () => {
  it("resumes a single review even if the plan and an unrelated target were edited later", async () => {
    const { app, cardId, wholeCardItem, clock } = await setupPlan();
    const review = { cardId, mode: "practice", reviewItemId: wholeCardItem.id } as const;
    const { session: plan } = await app.startSession(review);
    const single = () => app.startSession({ ...review, reuseDraft: true, excludedDraftId: plan.id });
    const { session: separate } = await single();
    expect(separate.id).not.toBe(plan.id);
    clock.advanceMinutes(1);
    const { session: untargeted } = await app.startSession({ ...review, reviewItemId: null });
    clock.advanceMinutes(1);
    await app.checkpointDraft({ sessionId: plan.id, draftCode: "# plan" });
    expect((await single()).session.id).toBe(separate.id);
    expect((await app.startSession({ ...review, reviewItemId: null, reuseDraft: true })).session.id)
      .toBe(untargeted.id);
  });

  it("keeps a course handoff separate from the active plan while reusing other independent work", async () => {
    const { app, cardId, clock } = await setupPlan();
    const options = { cardId, mode: "practice", assistLevel: "L2" } as const;
    const { session: plan } = await app.startSession(options);
    const handoff = () => app.startSession({
      ...options, reuseDraft: "independent", excludedDraftId: plan.id,
    });
    clock.advanceMinutes(1);
    const { session: independent } = await handoff();
    expect(independent.id).not.toBe(plan.id);
    expect((await handoff()).session.id).toBe(independent.id);
    clock.advanceMinutes(1);
    await app.checkpointDraft({ sessionId: plan.id, draftCode: "# plan only" });
    expect((await handoff()).session.id).toBe(independent.id);
    const resumed = await app.getCommandCenter({ resumeIds: [cardId], resumeSessionId: plan.id });
    expect(resumed.dailyPlan.tasks[0]?.draftId).toBe(plan.id);
    expect(resumed.dailyPlan.tasks[0]?.hasSeparateDraft).toBe(true);
    expect((await app.getSessionDetail(plan.id)).session.draftCode).toBe("# plan only");
  });

  it("preserves an unfinished follow-up and its saved order across a separate completed attempt", async () => {
    const { app, cardId, completeSingle } = await setupPlan();
    const { session } = await app.startSession({ cardId, mode: "practice" });
    const options = {
      resumeIds: [cardId, "attention.multi_head"],
      resumeSessionId: session.id,
      budgetMinutes: 45,
    };
    const run = await app.runCode({ sessionId: session.id, code: "return 42" });
    expect(run.session.stage).toBe("FOLLOW_UP");
    expect((await app.getCommandCenter(options)).dailyPlan.tasks[0]?.draftId).toBe(session.id);
    await completeSingle(null);
    const { dailyPlan } = await app.getCommandCenter(options);
    expect(dailyPlan.tasks.map(task => task.id)).toEqual(options.resumeIds);
    expect(dailyPlan.tasks[0]?.draftId).toBe(session.id);
    expect(dailyPlan.totalEstimatedMinutes).toBe(40);
    const deferred = await app.getCommandCenter({ ...options, excludeIds: [cardId] });
    expect(deferred.dailyPlan.tasks.map(task => task.id)).toEqual(["attention.multi_head"]);
    for (const mode of ["learning", "practice"] as const) {
      const unrelated = await app.startSession({ cardId, mode, reviewItemId: null });
      const other = await app.getCommandCenter({ ...options, resumeSessionId: unrelated.session.id });
      expect(other.dailyPlan.tasks.map(task => task.id)).toEqual(["attention.multi_head"]);
    }
  });

  it("keeps a bound review draft when an independent rating moves the target out of the due queue", async () => {
    const { app, wholeCardItem, cardId, markDue, completeSingle } = await setupPlan();
    await markDue();
    const { session } = await app.startSession({ cardId, mode: "practice", reviewItemId: wholeCardItem.id });
    await completeSingle("good");
    const options = { resumeIds: [wholeCardItem.id], resumeSessionId: session.id };
    const result = await app.getCommandCenter(options);
    expect(result.dueQueue).toHaveLength(0);
    expect(result.dailyPlan.tasks).toMatchObject([{
      id: wholeCardItem.id, reviewItemId: wholeCardItem.id, draftId: session.id,
    }]);
    await app.startSession({ cardId, mode: "practice", reviewItemId: null });
    expect((await app.getCommandCenter(options)).dailyPlan.tasks[0]?.hasSeparateDraft).toBeFalsy();
    await app.startSession({ cardId, mode: "practice", reviewItemId: wholeCardItem.id });
    expect((await app.getCommandCenter(options)).dailyPlan.tasks[0]).toMatchObject({
      draftId: session.id, hasSeparateDraft: true,
    });
    expect((await app.getCommandCenter({ ...options, excludeIds: [wholeCardItem.id] })).dailyPlan.tasks).toEqual([]);
    await app.discardDraft({ sessionId: session.id, expectedVersion: session.version });
    expect((await app.getCommandCenter(options)).dailyPlan.tasks).toEqual([]);
  });

  it.each(["learning", "practice"] as const)("counts an unchanged due item after %s without repeating it as Next", async mode => {
    const { app, markDue, completeSingle } = await setupPlan();
    await markDue();
    const detail = await completeSingle(null, mode);
    expect((await app.getCommandCenter()).dueQueue).toHaveLength(1);
    expect(detail.queueProgress?.dueRemaining).toBe(1);
    expect(detail.nextDue).toBeNull();
  });
});
