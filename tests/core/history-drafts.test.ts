import { expect, it, vi } from "vitest";
import { setupHarness } from "./harness";

it("adds every older draft once to the latest 50 sessions without widening explicit limits", async () => {
  const { app, clock, repos, wholeCardItem } = await setupHarness();
  const cardId = wholeCardItem.cardId;
  const { session: original } = await app.startSession({ cardId });
  await app.checkpointDraft({ sessionId: original.id, draftCode: "# first approach" });
  clock.advanceMinutes(1);
  const { session: paused } = await app.startSession({ cardId, mode: "learning" });
  await app.pauseSession({ sessionId: paused.id });

  const completedIds: string[] = [];
  for (let i = 0; i < 51; i++) {
    clock.advanceMinutes(1);
    const id = "completed-" + i;
    completedIds.push(id);
    await repos.sessions.insert({
      ...original, id, startedAt: clock.nowIso(), updatedAt: clock.nowIso(),
      stage: "COMPLETED", endedAt: clock.nowIso(),
    });
  }
  clock.advanceMinutes(1);
  const { session: latest } = await app.startSession({ cardId });
  await app.checkpointDraft({ sessionId: latest.id, draftCode: "# another approach" });

  const history = await app.getHistory();
  const ids = history.sessions.map(({ session }) => session.id);
  expect(ids).toEqual([latest.id, ...completedIds.slice(-49).reverse(), paused.id, original.id]);
  expect(history.sessions.at(-2)?.session.stage).toBe("PAUSED");
  expect(history.sessions.at(-1)?.session.draftCode).toBe("# first approach");
  expect(history.sessions[0]?.session.draftCode).toBe("# another approach");
  for (const limit of [1, 50]) {
    const limited = await app.getHistory({ limit });
    expect(limited.sessions.map(({ session }) => session.id)).toEqual(ids.slice(0, limit));
  }
  await app.discardDraft({ sessionId: original.id });
  const remaining = (await app.getHistory()).sessions.filter(s => s.session.stage !== "COMPLETED");
  expect(remaining.map(({ session }) => session.id)).toEqual([latest.id, paused.id]);
});

it("uses one assessment list for history and Cram Mode, retaining recovered evidence status", async () => {
  const { app, clock, repos, wholeCardItem } = await setupHarness();
  const cardId = wholeCardItem.cardId;
  const { session } = await app.startSession({ cardId });
  const sessionId = session.id;
  const evaluated = await app.evaluateSession({ sessionId, preferManual: true });
  await app.completeSession({
    sessionId, expectedSessionVersion: evaluated.session.version, rating: "hard",
    manualAssessments: [{ criterionId: "scaling", verdict: "partial", rationale: "Missing scaling", evidenceIds: [] }],
  });
  await app.deleteRawEvidence({ sessionId });
  clock.advanceMinutes(1);
  await app.startSession({ cardId });

  const all = vi.spyOn(repos.assessments, "listAll");
  const individual = vi.spyOn(repos.assessments, "listBySessionId");
  const history = await app.getHistory();
  expect(all).toHaveBeenCalledOnce();
  expect(individual).not.toHaveBeenCalled();
  expect(history.sessions[0]).toMatchObject({ assessmentsCount: 0, hasInvalidatedEvidence: false });
  expect(history.sessions[1]).toMatchObject({
    assessmentsCount: history.assessments.length, hasInvalidatedEvidence: true,
  });
  expect(history.cram.weakCriteria[0]?.criterionTitle).toBe("Dot-product scaling");
  const limited = await app.getHistory({ limit: 1 });
  expect(limited.assessments).toEqual([]);
  expect(limited.cram.weakCriteria).toEqual(history.cram.weakCriteria);
});
