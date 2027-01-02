import { describe, expect, it, vi } from "vitest";
import { differentTask, extractAssistanceTags, skillVerdict } from "@/core/assessment";
import { computeWorkspaceTransferMetric } from "@/application/transfer";
import { setupHarness } from "./harness";

describe("Independent practice evidence", () => {
  it("does not infer successful recall from a lookup with no assessed answer", async () => {
    const { app } = await setupHarness();
    const { session } = await app.startSession({ cardId: "attention.self", mode: "practice" });
    await app.recordObservation({ sessionId: session.id, eventType: "syntax_lookup", payload: {} });
    const { debrief } = await app.evaluateSession({ sessionId: session.id, preferManual: true });
    expect(debrief?.suggestedRating).toBeNull();
  });

  it.each(["static", "model"] as const)("limits %s suggestions after L1 without restricting manual ratings", async source => {
    const { app, repos } = await setupHarness();
    const { session } = await app.startSession({ cardId: "attention.self", mode: "practice", assistLevel: "L1" });
    const sessionId = session.id;
    await app.checkpointDraft({ sessionId, assistLevel: "L2" });
    await app.runCode({ sessionId, code: "pass" });
    const result = await app.evaluateSession({ sessionId, ...(source === "model" ? {} : {
      preferManual: true,
      manualAssessments: ["scaling", "mask"].map(criterionId => ({
        criterionId, verdict: "pass" as const, rationale: "Reviewed",
      })),
    }) });
    expect(result.debrief?.suggestedRating).toBe("hard");
    expect(extractAssistanceTags(await repos.observations.listBySessionId(sessionId))).toContain("L1");
    const saved = await app.completeSession({ sessionId, expectedSessionVersion: result.session.version, rating: "easy" });
    expect(saved.reviewLog?.rating).toBe("easy");
  });

  it("excludes a previously revealed variant and its immediate retry, even after clearing raw evidence", async () => {
    const { app, repos, clock } = await setupHarness();
    const first = await app.startSession({ cardId: "attention.self", mode: "practice" });
    const failed = await app.evaluateSession({ sessionId: first.session.id, manualAssessments: [
      { criterionId: "mask", verdict: "fail", rationale: "Mask dimensions" },
    ] });
    await app.completeSession({ sessionId: first.session.id, expectedSessionVersion: failed.session.version, rating: null });
    const [gap] = (await app.getHistory()).weaknesses;
    await app.manageWeakness({ weaknessId: gap!.id, action: "confirm" });

    clock.advanceMinutes(1);
    const cardId = "attention.multi_head";
    const seen = await app.startSession({ cardId, mode: "learning" });
    await app.recordObservation({ sessionId: seen.session.id, eventType: "solution_reveal", payload: {} });
    await repos.observations.softDeleteBySession(seen.session.id);
    clock.advanceMinutes(1);
    const retry = await app.startSession({ cardId, mode: "practice", assistLevel: "L2", parentSessionId: seen.session.id });
    const sessionId = retry.session.id;
    await app.runCode({ sessionId, code: "pass" });
    const evaluated = await app.evaluateSession({ sessionId, manualAssessments: [
      { criterionId: "mask_variant", verdict: "pass", rationale: "Mask dimensions" },
    ] });
    await app.completeSession({ sessionId, expectedSessionVersion: evaluated.session.version, rating: null });
    expect((await app.getHistory()).transferMetric.checkedGapsCount).toBe(0);
    expect((await repos.weaknesses.findBySkillId(gap!.skillId))?.status).toBe("confirmed");
    expect(await app.passedCardIds()).toEqual([]);

    // A fresh standalone attempt is still a seen variant, even without a parent link.
    clock.advanceDays(2);
    const independent = await app.startSession({ cardId, mode: "practice", assistLevel: "L2" });
    const next = await app.evaluateSession({ sessionId: independent.session.id, manualAssessments: [
      { criterionId: "mask_variant", verdict: "pass", rationale: "Mask dimensions" },
    ] });
    await app.completeSession({
      sessionId: independent.session.id, expectedSessionVersion: next.session.version, rating: null,
    });
    expect((await app.getCommandCenter()).transferMetric.checkedGapsCount).toBe(0);
  });
  it.each(["clean", "again", "hint", "lookup", "autocomplete", "changed", "deleted"] as const)(
    "counts only completed, unaided practice with active run evidence (%s)", async kind => {
      const { app, repos } = await setupHarness();
      const { session } = await app.startSession({
        cardId: "attention.self", mode: "practice", assistLevel: kind === "autocomplete" ? "L1" : "L2",
      });
      const sessionId = session.id;
      if (kind === "changed") {
        await app.checkpointDraft({ sessionId, assistLevel: "L1" });
        await app.checkpointDraft({ sessionId, assistLevel: "L2" });
      }
      if (kind === "hint" || kind === "lookup") {
        await repos.observations.insert({
          id: "support", sessionId, cardId: session.cardId, createdAt: session.startedAt,
          eventType: kind === "hint" ? "hint_request" : "syntax_lookup", payloadJson: "{}", deletedAt: null,
        });
      }
      await app.runCode({ sessionId, code: "pass" });
      expect(await app.passedCardIds()).toEqual([]);
      const result = await app.evaluateSession({ sessionId, preferManual: true });
      await app.completeSession({ sessionId, expectedSessionVersion: result.session.version, rating: kind === "again" ? "again" : "good" });
      if (kind === "deleted") {
        await repos.observations.softDeleteBySession(sessionId);
      }
      expect(await app.passedCardIds()).toEqual(kind === "clean" ? [session.cardId] : []);
      const { activity } = await app.getCommandCenter();
      expect(activity).toMatchObject([{ sessionId, independentPass: kind === "clean" }]);
    },
  );

  it("skips same-task and assisted retries, then keeps the first independent failure", async () => {
    const { app, clock, repos, dbHandle } = await setupHarness();
    const attempt = async (variant: boolean, verdict: "fail" | "pass", assisted = false) => {
      clock.advanceMinutes(1);
      const { session } = await app.startSession({
        cardId: variant ? "attention.multi_head" : "attention.self", mode: "practice",
        assistLevel: assisted ? "L1" : "L2",
      });
      const sessionId = session.id;
      const result = await app.evaluateSession({ sessionId, preferManual: true, manualAssessments: [
        { criterionId: variant ? "mask_variant" : "mask", verdict, rationale: "Mask dimensions" },
      ] });
      await app.completeSession({ sessionId, expectedSessionVersion: result.session.version, rating: null });
      return repos.assessments.listBySessionId(sessionId);
    };
    const rows = await attempt(false, "fail");
    const [gap] = (await app.getHistory()).weaknesses;
    await app.manageWeakness({ weaknessId: gap!.id, action: "confirm" });
    await attempt(false, "fail");
    await attempt(true, "pass", true);
    expect((await app.getHistory()).transferMetric.checkedGapsCount).toBe(0);
    expect((await repos.weaknesses.findBySkillId(gap!.skillId))?.status).toBe("confirmed");
    await attempt(true, "fail");
    const passed = await attempt(true, "pass");
    // A later reveal must not retroactively erase the first eligible result.
    clock.advanceMinutes(1);
    const future = await app.startSession({ cardId: "attention.multi_head", mode: "learning" });
    await app.recordObservation({ sessionId: future.session.id, eventType: "solution_reveal", payload: {} });
    const reads = vi.spyOn(dbHandle.client, "execute");
    await computeWorkspaceTransferMetric(repos);
    expect(reads.mock.calls.length).toBeGreaterThan(0);
    expect(reads.mock.calls.length).toBeLessThanOrEqual(3);
    reads.mockRestore();
    expect((await app.getHistory()).transferMetric).toMatchObject({
      checkedGapsCount: 1, passedChecksCount: 0, passRate: 0,
    });
    expect(skillVerdict([...passed, ...rows])).toBe("fail");
    expect(skillVerdict([...passed, { ...passed[0]!, verdict: "unassessed" }])).toBe("unassessed");
    expect(skillVerdict([{ ...passed[0]!, evidenceInvalidated: true }])).toBe("unassessed");
  });

  it("treats the guided and interview forms of Two Sum as one task family", () => {
    expect(differentTask("pycourse.04_dicts_lookup", "algo.two_sum")).toBe(false);
    expect(differentTask("algo.two_sum", "drill.python_count_pairs")).toBe(true);
  });
});

it("freezes practice evidence on completion, including older attempts with a later lookup", async () => {
  const { app, repos, clock } = await setupHarness();
  const { session } = await app.startSession({ cardId: "attention.self", mode: "practice", assistLevel: "L2" });
  const sessionId = session.id;
  await app.runCode({ sessionId, code: "pass" });
  const reviewed = await app.evaluateSession({ sessionId, preferManual: true });
  await app.completeSession({ sessionId, expectedSessionVersion: reviewed.session.version, rating: "good" });
  clock.advanceMinutes(1);
  await expect(app.recordObservation({ sessionId, eventType: "syntax_lookup" }))
    .rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  await repos.observations.insert({
    id: "previous-version-lookup", sessionId, cardId: session.cardId,
    eventType: "syntax_lookup", payloadJson: "{}", createdAt: clock.nowIso(), deletedAt: null,
  });
  expect(await app.passedCardIds()).toEqual([session.cardId]);
});
