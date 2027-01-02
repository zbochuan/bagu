import { expect, it, vi } from "vitest";
import { BackupSchema } from "@/core/contracts/backup";
import { assistanceFlags } from "@/core/assessment";
import { canonicalizeJson } from "@/core/content/hash";
import { ensureSchema } from "@/infrastructure/db/client";
import { setupHarness } from "../core/harness";
import { extractCookiePair, LOCAL_ORIGIN, makeRequest } from "./request-helpers";
import { GET as getCsrf } from "@/app/api/csrf/route";
import { POST as deleteEvidence } from "@/app/api/evidence/delete/route";

let workspace: Awaited<ReturnType<typeof setupHarness>>;
vi.mock("@/application", async importOriginal => ({
  ...await importOriginal<typeof import("@/application")>(),
  getAppContainer: () => workspace,
}));

const card = { cardId: "attention.self", mode: "practice", assistLevel: "L2" } as const;

async function clear(body: { sessionId?: string; olderThanDays?: number }) {
  const csrf = await getCsrf(makeRequest("/api/csrf"));
  const response = await deleteEvidence(makeRequest("/api/evidence/delete", {
    method: "POST", origin: LOCAL_ORIGIN, cookie: extractCookiePair(csrf.headers.get("set-cookie")),
    csrf: (await csrf.json()).csrfToken, body,
  }));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ fsrsHistoryPreserved: true });
}

it.each(["session", "all", "retention"])("retains L1 eligibility rules after %s clearing and backup", async scope => {
  workspace = await setupHarness();
  const { app, clock, repos } = workspace;
  const previous = await app.startSession(card);
  const prior = await app.evaluateSession({ sessionId: previous.session.id, preferManual: true });
  await app.completeSession({ sessionId: previous.session.id, expectedSessionVersion: prior.session.version, rating: "good" });
  const { session: { id: sessionId } } = await app.startSession({ ...card, assistLevel: "L1" });
  await app.checkpointDraft({ sessionId, assistLevel: "L2", draftCode: "# private" });
  await app.pauseSession({ sessionId });
  const before = await app.exportWorkspaceData();
  clock.advanceDays(31);
  const now = vi.spyOn(Date, "now").mockReturnValue(clock.now().getTime());
  try {
    await clear(scope === "session" ? { sessionId } : scope === "all" ? {} : { olderThanDays: 30 });
  } finally {
    now.mockRestore();
  }
  const cleared = await app.exportWorkspaceData();
  expect(cleared.fsrsStates).toEqual(before.fsrsStates);
  expect(cleared.fsrsReviewLogs).toEqual(before.fsrsReviewLogs);
  expect(cleared.observations.filter(o => o.sessionId === sessionId)).toMatchObject([
    { eventType: "assist_change", payloadJson: "{}", deletedAt: expect.any(String) },
  ]);
  expect(JSON.stringify(cleared)).not.toContain("# private");
  await app.restoreWorkspaceData(BackupSchema.parse(cleared));
  await app.deleteRawEvidence({ sessionId });
  expect((await app.startSession({ ...card, reuseDraft: true })).session.id).toBe(sessionId);
  expect((await app.startSession({ ...card, reuseDraft: "independent" })).session.id).not.toBe(sessionId);
  const resumed = await app.resumeSession({ sessionId });
  expect(resumed.assistLevel).toBe("L2");
  expect(assistanceFlags(resumed, []).hadAutocomplete).toBe(true);
  await app.runCode({ sessionId, code: "pass" });
  const result = await app.evaluateSession({ sessionId, preferManual: true });
  expect(result.debrief?.assessments[0]?.assistanceUsed).toContain("L1");
  await app.completeSession({ sessionId, expectedSessionVersion: result.session.version, rating: null });
  expect(await app.passedCardIds()).toEqual([]);
  const today = await app.getCommandCenter();
  expect(today.activity).toContainEqual(expect.objectContaining({ sessionId, independentPass: false }));
  expect(today.tracks.find(t => t.tab === "ai-coding")).toMatchObject({ studied: 1, passed: 0 });
  expect(await repos.sessions.listUnassistedTransferEvidence(["attention.scaling"]))
    .not.toContainEqual(expect.objectContaining({ sessionId }));
});

it.each(["manual", "model"])("keeps %s suggestions assisted and respects the final rating", async source => {
  const { app } = await setupHarness();
  const { session: { id: sessionId } } = await app.startSession({ ...card, assistLevel: "L1" });
  await app.checkpointDraft({ sessionId, assistLevel: "L2" });
  await app.deleteRawEvidence({ sessionId });
  await app.runCode({ sessionId, code: "pass" });
  const manualAssessments = ["scaling", "mask"].map(criterionId => ({
    criterionId, verdict: "pass" as const, rationale: "Reviewed", evidenceIds: [],
  }));
  const result = await app.evaluateSession({
    sessionId, manualAssessments: source === "manual" ? manualAssessments : undefined,
  });
  expect(result.debrief?.suggestedRating).toBe("hard");
  const saved = await app.completeSession({
    sessionId, expectedSessionVersion: result.session.version, manualAssessments, rating: "easy",
  });
  expect(saved.reviewLog?.rating).toBe("easy");
  expect((await app.getSessionDetail(sessionId)).assessments[0]?.assistanceUsed).toContain("L1");
  expect(await app.passedCardIds()).toEqual([]);
});

it.each(["L2", "L3", "L3 to L2"] as const)("keeps %s draft reuse and passes independent after deletion", async mode => {
  const { app } = await setupHarness();
  const assistLevel = mode === "L3" ? "L3" : "L2";
  const { session: { id: sessionId } } = await app.startSession({ ...card, assistLevel: mode === "L2" ? "L2" : "L3" });
  await app.checkpointDraft({ sessionId, assistLevel });
  await app.deleteRawEvidence({ sessionId });
  expect((await app.startSession({ ...card, assistLevel, reuseDraft: "independent" })).session.id).toBe(sessionId);
  await app.runCode({ sessionId, code: "pass" });
  const result = await app.evaluateSession({ sessionId, preferManual: true });
  await app.completeSession({ sessionId, expectedSessionVersion: result.session.version, rating: null });
  expect(await app.passedCardIds()).toEqual([card.cardId]);
});

it("retains known L1 changes from older databases and backups without guessing erased values", async () => {
  const { app, repos, dbHandle, clock } = await setupHarness();
  const { session: { id: sessionId } } = await app.startSession(card);
  await app.checkpointDraft({ sessionId, assistLevel: "L1" });
  await app.checkpointDraft({ sessionId, assistLevel: "L2" });
  const legacy = await app.exportWorkspaceData();
  for (const row of legacy.sessions) delete row.clearedL1;
  expect(canonicalizeJson(BackupSchema.parse(legacy))).toBe(canonicalizeJson(legacy));
  await dbHandle.client.execute("ALTER TABLE sessions DROP COLUMN cleared_l1");
  await Promise.all([ensureSchema(dbHandle.db), ensureSchema(dbHandle.db)]);
  const independent = async () => (await app.startSession({ ...card, reuseDraft: "independent" })).session.id;
  expect(await independent()).not.toBe(sessionId);
  await app.restoreWorkspaceData(legacy);
  const stale = (await repos.sessions.findById(sessionId))!;
  clock.advanceMinutes(1);
  expect(await repos.observations.softDeleteBefore(clock.nowIso())).toBe(2);
  expect(await repos.sessions.update({ ...stale, version: stale.version + 1 }, stale.version)).toBe(true);
  expect(await independent()).not.toBe(sessionId);
  for (const event of legacy.observations) {
    event.deletedAt = clock.nowIso();
    event.payloadJson = "{}";
  }
  await app.restoreWorkspaceData(legacy);
  expect(await independent()).toBe(sessionId);
});
