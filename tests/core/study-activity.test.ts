import { expect, it } from "vitest";
import { setupHarness } from "./harness";

it("keeps a dated entry per completion and counts each studied card once across all time", async () => {
  const { app, clock, repos } = await setupHarness();
  const cardId = "attention.self";
  const draft = await app.startSession({ cardId, mode: "learning" });
  expect(await app.getCommandCenter()).toMatchObject({
    firstActivityAt: null, lastActivityAt: null, activity: [],
  });
  const first = await app.startSession({ cardId, mode: "learning" });
  clock.advanceDays(1);
  const firstActivityAt = clock.nowIso();
  const completion = { sessionId: first.session.id, expectedSessionVersion: first.session.version, rating: null };
  await app.completeSession(completion);
  await app.completeSession(completion);
  await repos.cards.upsert({ ...first.card, title: "Updated catalog title" });
  clock.advanceDays(187);
  const previous = await app.getCommandCenter({ budgetMinutes: 60 });
  expect(previous).toMatchObject({ firstActivityAt, lastActivityAt: firstActivityAt, activity: [] });
  expect(previous.dailyPlan.tasks).toContainEqual(expect.objectContaining({ id: cardId, reason: "new" }));
  const other = await app.startSession({ cardId: "attention.multi_head", mode: "learning" });
  await app.completeSession({ sessionId: other.session.id, expectedSessionVersion: other.session.version, rating: null });
  const center = await app.getCommandCenter();
  expect(center).toMatchObject({ firstActivityAt, lastActivityAt: clock.nowIso(), totalCompletedSessions: 2 });
  expect(center.activity.map(s => s.sessionId)).toEqual([other.session.id]);
  expect(center.tracks.find(t => t.tab === "ai-coding")).toMatchObject({ studied: 2, passed: 0 });
  expect(center.activeSession?.session.id).toBe(draft.session.id);
  await repos.cards.setArchived(cardId, clock.nowIso());
  const nextDay = new Date(Date.parse(firstActivityAt) + 86_400_000).toISOString();
  expect(await app.getStudyActivity(firstActivityAt, nextDay)).toEqual([{
    sessionId: first.session.id, cardId, cardTitle: first.snapshot.payload.title, cardType: "ai_coding",
    endedAt: firstActivityAt, elapsedSeconds: 0, mode: "learning", independentPass: false, solutionExposed: false,
  }]);
  expect(await app.getStudyActivity(first.session.startedAt, firstActivityAt)).toEqual([]);
});

it("distinguishes repeated attempts and rechecks independent passes after deletion and restore", async () => {
  const { app, clock } = await setupHarness();
  const cardId = "attention.self";
  const practice = async (parentSessionId?: string) => {
    clock.advanceMinutes(1);
    const { session } = await app.startSession({ cardId, mode: "practice", assistLevel: "L2", parentSessionId });
    const sessionId = session.id;
    await app.runCode({ sessionId, code: "pass" });
    const { session: reviewed } = await app.evaluateSession({ sessionId, preferManual: true });
    await app.completeSession({ sessionId, expectedSessionVersion: reviewed.version, rating: null });
    return sessionId;
  };
  const { session } = await app.startSession({ cardId, mode: "practice" });
  const exposed = await app.giveUp({ sessionId: session.id, expectedVersion: session.version });
  await app.completeSession({ sessionId: session.id, expectedSessionVersion: exposed.session.version, rating: null });
  const retry = await practice(session.id);
  const clean = await practice();
  const again = await practice();
  const center = await app.getCommandCenter({ budgetMinutes: 60 });
  expect(center.activity.map(s => [s.sessionId, s.solutionExposed, s.independentPass])).toEqual([
    [again, false, true], [clean, false, true], [retry, false, false], [session.id, true, false],
  ]);
  expect(center.tracks.find(t => t.tab === "ai-coding")).toMatchObject({ studied: 1, passed: 1 });
  expect(center.dailyPlan.tasks.some(t => t.id === cardId && t.reason === "new")).toBe(false);
  const backup = await app.exportWorkspaceData();
  await app.deleteRawEvidence({ sessionId: clean });
  const after = await app.getCommandCenter();
  expect(after.activity).toEqual(center.activity.map(s =>
    s.sessionId === clean ? { ...s, independentPass: false } : s,
  ));
  await app.restoreWorkspaceData(backup);
  expect((await app.getCommandCenter()).activity).toEqual(center.activity);
});

it("does not truncate simultaneous completions to the recent-session or history limits", async () => {
  const { app, repos, clock } = await setupHarness();
  const { session } = await app.startSession({ cardId: "attention.self", mode: "learning" });
  const ids = Array.from({ length: 55 }, (_, i) => "completed_" + i);
  for (const id of ids) {
    await repos.sessions.insert({ ...session, id, stage: "COMPLETED", endedAt: clock.nowIso() });
  }
  const center = await app.getCommandCenter();
  expect(center.activity.map(s => s.sessionId)).toEqual(ids.sort().reverse());
  expect(center.totalCompletedSessions).toBe(ids.length);
  expect(center.tracks.find(t => t.tab === "ai-coding")?.studied).toBe(1);
});
