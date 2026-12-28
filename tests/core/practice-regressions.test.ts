import { describe, expect, it } from "vitest";
import { adaptSessionDetail, sessionSnapshot } from "@/app/api/_lib/adapters";
import { RunnerResultSchema } from "@/core/contracts";
import { setupHarness } from "./harness";

const practice = { mode: "practice", cardId: "attention.self" } as const;
const ui = { privacyPolicy: "local_only" as const, vimEnabled: false, cheatsheets: [] };
const privateOutput = "private stdout marker";

function failedRun() {
  return RunnerResultSchema.parse({
    verdict: "WA", startup_ms: 1, import_ms: 2, execution_ms: 3, validation_ms: 4,
    stdout: privateOutput, stderr: "diagnostics",
    cases: [{
      id: "mask", name: "mask", passed: false, verdict: "WA",
      execution_ms: 3, message: "shape mismatch", details: { actual: [2, 1] },
    }],
  });
}

describe("practice session read and write consistency", () => {
  it("restores failed cases and streams, without adding them to the evaluator request", async () => {
    let request = "";
    const { app } = await setupHarness({
      runner: { execute: async () => failedRun() },
      evaluator: {
        async evaluate(req) {
          request = JSON.stringify(req);
          throw new Error("offline");
        },
      },
    });
    const { session: { id } } = await app.startSession(practice);
    const run = await app.runCode({ sessionId: id, code: "pass" });
    const detail = await app.getSessionDetail(id);
    expect(adaptSessionDetail(detail, ui)?.latestRun).toEqual(run.runnerResult);
    await app.evaluateSession({ sessionId: id });
    expect(request).toContain("WA");
    expect(request).not.toContain(privateOutput);
    expect(request).not.toContain("shape mismatch");
  });

  it("hides the solution in both session responses until reveal and preserves the shared snapshot", async () => {
    const { app } = await setupHarness();
    const { session, snapshot } = await app.startSession(practice);
    const solution = snapshot.payload.solution_code;
    expect(solution).toContain("# reference");
    expect(JSON.stringify(sessionSnapshot(session, snapshot))).not.toContain("# reference");
    const detail = async () => adaptSessionDetail(await app.getSessionDetail(session.id), ui)!;
    expect((await detail()).snapshot.payload.solution_code).toBe("");
    await app.pauseSession({ sessionId: session.id });
    expect((await detail()).snapshot.payload.solution_code).toBe("");
    await app.resumeSession({ sessionId: session.id });
    await app.giveUp({ sessionId: session.id });
    expect((await detail()).snapshot.payload.solution_code).toBe(solution);
    const learning = await app.startSession({ ...practice, mode: "learning" });
    expect(sessionSnapshot(learning.session, learning.snapshot).payload.solution_code).toBe(solution);
    expect(snapshot.payload.solution_code).toBe(solution);
  });

  it("attaches the default whole-card item for Starter and respects explicit opt-out", async () => {
    const { app, wholeCardItem } = await setupHarness();
    const { session } = await app.startSession(practice);
    expect(session.reviewItemId).toBe(wholeCardItem.id);
    const evalResult = await app.evaluateSession({ sessionId: session.id, preferManual: true });
    const completed = await app.completeSession({
      sessionId: session.id, expectedSessionVersion: evalResult.session.version, rating: "good",
    });
    expect(completed.reviewLog?.reviewItemId).toBe(wholeCardItem.id);
    const ungraded = await app.startSession({ ...practice, reviewItemId: null });
    expect(ungraded.session.reviewItemId).toBeNull();
  });

  it("saves manual grades, rationales and coverage in both the summary and assessment rows", async () => {
    const { app, repos } = await setupHarness();
    const { session: { id } } = await app.startSession(practice);
    const result = await app.evaluateSession({ sessionId: id, preferManual: true });
    expect(result.debrief?.coverageComplete).toBe(false);
    const { session } = await app.completeSession({
      sessionId: id, expectedSessionVersion: result.session.version, rating: null,
      manualAssessments: [
        { criterionId: "mask", verdict: "pass", rationale: "broadcasts correctly", evidenceIds: [] },
        { criterionId: "scaling", verdict: "partial", rationale: "incomplete", evidenceIds: [] },
      ],
    });
    const completed = await app.getSessionDetail(id);
    expect(completed.debrief?.assessments).toEqual(completed.assessments);
    expect(completed.debrief).toMatchObject({
      evaluatorType: "manual", coverageComplete: true, requiredUnassessedIds: [], warnings: [],
    });
    expect(JSON.parse(session.debriefSummaryJson!)).toEqual(completed.debrief);
    expect(completed.debrief?.assessments.find(a => a.criterionId === "mask"))
      .toMatchObject({ verdict: "pass", rationale: "broadcasts correctly" });

    // Existing databases can contain the earlier unconfirmed summary.
    await repos.sessions.update({ ...session, debriefSummaryJson: result.session.debriefSummaryJson }, session.version);
    const legacy = await app.getSessionDetail(id);
    expect(legacy.debrief?.assessments).toEqual(completed.assessments);
    expect(legacy.debrief?.coverageComplete).toBe(true);
    expect(legacy.debrief?.warnings).toEqual([]);
    expect(legacy.debrief?.evaluatorType).toBe("manual");
  });

  it("clears drafts, cached debrief and run output in storage, detail and export", async () => {
    const { app, repos } = await setupHarness({ runner: { execute: async () => failedRun() } });
    const { session: { id } } = await app.startSession(practice);
    await app.runCode({ sessionId: id, code: "# private-code" });
    await app.checkpointDraft({ sessionId: id, draftAnswer: "private-answer" });
    const result = await app.evaluateSession({ sessionId: id, preferManual: true });
    await app.completeSession({ sessionId: id, rating: "hard", expectedSessionVersion: result.session.version });
    await app.deleteRawEvidence({ sessionId: id });
    const detail = await app.getSessionDetail(id);
    expect(detail.session).toMatchObject({ draftCode: "", draftAnswer: "", debriefSummaryJson: null });
    expect(detail.debrief).toBeNull();
    expect(adaptSessionDetail(detail, ui)?.latestRun).toBeNull();
    expect(await repos.observations.listBySessionId(id, { includeDeleted: true }))
      .toMatchObject([{ payloadJson: "{}" }]);
    const exported = await app.exportWorkspaceData();
    expect(JSON.stringify(exported)).not.toMatch(/private-code|private-answer|private stdout/);
    expect(exported.fsrsReviewLogs).toHaveLength(1);
    await app.deleteRawEvidence({ sessionId: id, deleteFsrsHistory: true });
    expect((await app.exportWorkspaceData()).fsrsReviewLogs).toHaveLength(0);
  });

  it("invalidates pending work on deletion so a late run cannot recreate evidence", async () => {
    let start!: () => void;
    let finish!: () => void;
    const started = new Promise<void>(resolve => { start = resolve; });
    const gate = new Promise<void>(resolve => { finish = resolve; });
    const { app } = await setupHarness({
      runner: { async execute() { start(); await gate; return failedRun(); } },
    });
    const { session: { id } } = await app.startSession(practice);
    const pending = app.runCode({ sessionId: id, code: "private" });
    await started;
    await app.deleteRawEvidence({ sessionId: id });
    finish();
    expect((await pending).stale).toBe(true);
    const detail = await app.getSessionDetail(id);
    expect(detail.observations).toEqual([]);
    expect(detail.session).toMatchObject({ draftCode: "", pendingOperationId: null });
  });

  it("keeps both drafts through pause/resume, rejects stale writes and moves a submitted answer to the transcript", async () => {
    const { app } = await setupHarness();
    const { session: { id } } = await app.startSession(practice);
    const draft = { draftCode: "print(1)", draftAnswer: "scaling" };
    const saved = await app.checkpointDraft({ sessionId: id, ...draft });
    const paused = await app.pauseSession({ sessionId: id, expectedVersion: saved.version });
    expect(paused).toMatchObject(draft);
    await expect(app.checkpointDraft({ sessionId: id, expectedVersion: saved.version, draftAnswer: "old" }))
      .rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(app.checkpointDraft({ sessionId: id, draftAnswer: "late" }))
      .rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    const resumed = await app.resumeSession({ sessionId: id, expectedVersion: paused.version });
    expect(resumed).toMatchObject(draft);
    await app.submitAnswer({ sessionId: id, answer: draft.draftAnswer, expectedVersion: resumed.version });
    const detail = await app.getSessionDetail(id);
    expect(detail.session).toMatchObject({ draftCode: draft.draftCode, draftAnswer: "" });
    expect(detail.messages.filter(m => m.role === "user").map(m => m.content)).toEqual(["scaling"]);
  });
});

it("keeps a live coding follow-up visible until the second answer", async () => {
  const { app } = await setupHarness();
  const { session: { id } } = await app.startSession(practice);
  await app.runCode({ sessionId: id, code: "pass" });
  const first = await app.submitAnswer({ sessionId: id, answer: "Here is my invariant." });
  expect(first.session.stage).toBe("FOLLOW_UP");
  expect(first.examinerMessage?.content).toContain("Examiner probe");
  const detail = await app.getSessionDetail(id);
  expect(detail.messages.at(-1)?.id).toBe(first.examinerMessage?.id);
  expect(detail.solutionCodeVisible).toBeNull();
  const second = await app.submitAnswer({ sessionId: id, answer: "Here is the cost." });
  expect(second.session.stage).toBe("DEBRIEF");
  expect(second.examinerMessage).toBeNull();
  expect((await app.getSessionDetail(id)).messages.at(-1)?.content).toBe("Here is the cost.");
});
