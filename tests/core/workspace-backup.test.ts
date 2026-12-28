import { expect, it } from "vitest";
import { setupHarness } from "./harness";

it("does not turn a fresh card into an overdue review after four hours", async () => {
  const { app, clock, wholeCardItem } = await setupHarness();
  clock.advanceMinutes(240);
  expect((await app.getCommandCenter()).dueQueue).toHaveLength(0);
  const { session } = await app.startSession({ cardId: wholeCardItem.cardId });
  const review = await app.evaluateSession({ sessionId: session.id, preferManual: true });
  await app.completeSession({
    sessionId: session.id, rating: "good", expectedSessionVersion: review.session.version,
  });
  clock.advanceDays(30);
  expect((await app.getCommandCenter()).dueQueue[0]?.reviewItem.id).toBe(wholeCardItem.id);
});

it("exports beyond both old caps and rolls back an invalid replacement", async () => {
  const { app, dbHandle, wholeCardItem } = await setupHarness();
  const { session } = await app.startSession({ cardId: wholeCardItem.cardId });
  const review = await app.evaluateSession({ sessionId: session.id, preferManual: true });
  await app.completeSession({
    sessionId: session.id, rating: "hard", expectedSessionVersion: review.session.version,
  });
  const original = await app.exportWorkspaceData();
  const log = original.fsrsReviewLogs[0]!;
  const many = Array.from({ length: 5001 }, (_, i) => ({
    ...original.sessions[0]!, id: "practice_" + i,
  }));
  await app.restoreWorkspaceData({
    ...original, sessions: many, observations: [], messages: [], assessments: [], weaknesses: [],
    fsrsReviewLogs: many.map(s => ({ ...log, id: "log_" + s.id, sessionId: s.id })),
  });
  const all = await app.exportWorkspaceData();
  expect(all.sessions).toHaveLength(5001);
  expect(all.fsrsReviewLogs).toHaveLength(5001);
  await expect(app.restoreWorkspaceData({
    ...original, fsrsReviewLogs: [log, log],
  })).rejects.toThrow();
  expect((await dbHandle.client.execute("SELECT count(*) FROM sessions")).rows[0]![0]).toBe(5001);
  await app.restoreWorkspaceData(original);
  expect((await app.exportWorkspaceData()).fsrsReviewLogs).toEqual([log]);
}, 30_000);
