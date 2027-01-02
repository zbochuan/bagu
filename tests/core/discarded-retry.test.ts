import { expect, it } from "vitest";
import { BackupSchema } from "@/core/contracts/backup";
import { canonicalizeJson } from "@/core/content/hash";
import { ensureSchema } from "@/infrastructure/db/client";
import { setupHarness } from "./harness";

const practice = { cardId: "attention.self", mode: "practice", assistLevel: "L2" } as const;

it("rejects starting a linked retry after its source draft was already discarded", async () => {
  const { app } = await setupHarness();
  const { session } = await app.startSession(practice);
  await app.giveUp({ sessionId: session.id });
  await app.discardDraft({ sessionId: session.id });
  await expect(app.startSession({ ...practice, parentSessionId: session.id })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  expect(await app.listActiveDrafts()).toEqual([]);
});

it.each(["before completion", "after completion"])(
  "preserves the assisted status of a hidden-answer retry when its parent is discarded %s", async when => {
    const { app, clock, repos } = await setupHarness();
    const { session: original } = await app.startSession(practice);
    const parentSessionId = original.id;
    await app.giveUp({ sessionId: parentSessionId });
    clock.advanceMinutes(1);
    const { session: retry } = await app.startSession({ ...practice, parentSessionId });
    const sessionId = retry.id;
    if (when === "before completion") await app.discardDraft({ sessionId: parentSessionId });
    await app.runCode({ sessionId, code: "pass" });
    const { session: reviewed, debrief } = await app.evaluateSession({ sessionId, preferManual: true });
    expect(debrief?.assessments[0]?.assistanceUsed).toContain("retry after reveal");
    await app.completeSession({ sessionId, expectedSessionVersion: reviewed.version, rating: null });
    const before = await app.getCommandCenter();
    expect(before.activity).toMatchObject([{ sessionId, solutionExposed: false, independentPass: false }]);
    if (when === "after completion") await app.discardDraft({ sessionId: parentSessionId });
    expect(await repos.sessions.findById(parentSessionId)).toBeNull();
    expect(await repos.observations.listBySessionId(parentSessionId, { includeDeleted: true })).toEqual([]);
    expect(await repos.messages.listBySessionId(parentSessionId, { includeDeleted: true })).toEqual([]);
    expect((await app.getCommandCenter()).activity).toEqual(before.activity);
    expect(await app.passedCardIds()).toEqual([]);
    expect(await repos.sessions.listUnassistedTransferEvidence(["tensor.mask_broadcast"])).toEqual([]);
    await app.restoreWorkspaceData(await app.exportWorkspaceData());
    expect((await app.getCommandCenter()).activity).toEqual(before.activity);
    const legacy = await app.exportWorkspaceData();
    for (const row of legacy.sessions) delete row.retryAfterReveal;
    await app.restoreWorkspaceData(legacy);
    expect((await app.getCommandCenter()).activity).toEqual(before.activity);
  },
);

it("keeps genuine independent work before the parent reveal and after the parent is discarded", async () => {
  const { app, clock } = await setupHarness();
  const { session: original } = await app.startSession({ ...practice, mode: "learning" });
  const parentSessionId = original.id;
  const { session: blind } = await app.startSession({ ...practice, parentSessionId });
  clock.advanceMinutes(1);
  await app.recordObservation({ sessionId: parentSessionId, eventType: "solution_reveal" });
  const { session: guided } = await app.startSession({ ...practice, parentSessionId });
  await app.discardDraft({ sessionId: parentSessionId });
  const { session: fresh } = await app.startSession(practice);
  for (const sessionId of [blind.id, guided.id, fresh.id]) {
    clock.advanceMinutes(1);
    await app.runCode({ sessionId, code: "pass" });
    const { session: reviewed } = await app.evaluateSession({ sessionId, preferManual: true });
    await app.completeSession({ sessionId, expectedSessionVersion: reviewed.version, rating: null });
  }
  const center = await app.getCommandCenter();
  expect(center.activity.map(s => [s.sessionId, s.independentPass])).toEqual([
    [fresh.id, true], [guided.id, false], [blind.id, true],
  ]);
  expect(await app.passedCardIds()).toEqual([practice.cardId]);
});

it("upgrades existing sessions and older backups only from reveals at or before each retry", async () => {
  const { app, clock, dbHandle, repos } = await setupHarness();
  const { session: parent } = await app.startSession(practice);
  const linked = { ...practice, parentSessionId: parent.id };
  const { session: blind } = await app.startSession(linked);
  clock.advanceMinutes(1);
  await app.giveUp({ sessionId: parent.id });
  await app.deleteRawEvidence({ sessionId: parent.id });
  const { session: guided } = await app.startSession(linked);
  await app.checkpointDraft({ sessionId: guided.id, draftCode: "# keep this draft" });
  const { session: reviewed } = await app.evaluateSession({ sessionId: blind.id, preferManual: true });
  await app.completeSession({ sessionId: blind.id, expectedSessionVersion: reviewed.version, rating: null });
  await app.updateSettings({ retentionDays: 30 });
  const current = await app.exportWorkspaceData();
  const legacy = {
    ...current,
    assessments: structuredClone(current.assessments),
    sessions: current.sessions.map(row => {
      const copy = { ...row };
      delete copy.retryAfterReveal;
      return copy;
    }),
  };
  // An older evaluation could use the parent's state at evaluation instead of at start.
  expect(legacy.assessments.length).toBeGreaterThan(0);
  for (const row of legacy.assessments) {
    if (row.sessionId === blind.id) row.assistanceUsed = ["retry after reveal"];
  }
  expect(canonicalizeJson(BackupSchema.parse(legacy))).toBe(canonicalizeJson(legacy));

  // Simulate the pre-upgrade schema on the harness's isolated in-memory database.
  await dbHandle.client.execute("ALTER TABLE sessions DROP COLUMN retry_after_reveal");
  await Promise.all([ensureSchema(dbHandle.db), ensureSchema(dbHandle.db)]);
  await ensureSchema(dbHandle.db);
  expect(await app.exportWorkspaceData()).toEqual(current);

  await app.restoreWorkspaceData(legacy);
  await app.discardDraft({ sessionId: parent.id });
  expect((await repos.sessions.findById(blind.id))?.retryAfterReveal).toBe(false);
  expect(await repos.sessions.findById(guided.id)).toMatchObject({
    retryAfterReveal: true, draftCode: "# keep this draft",
  });

  // Older exports with no remaining parent evidence cannot establish a reveal.
  await app.restoreWorkspaceData({
    ...legacy, sessions: legacy.sessions.filter(s => s.id !== parent.id), observations: [], messages: [],
  });
  expect((await repos.sessions.findById(guided.id))?.retryAfterReveal).toBe(false);
});
