import { describe, expect, it } from "vitest";
import { differentTask, skillVerdict } from "@/core/assessment";
import { setupHarness } from "./harness";

describe("Independent practice evidence", () => {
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
    },
  );

  it("skips same-task and assisted retries, then keeps the first independent failure", async () => {
    const { app, clock, repos } = await setupHarness();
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
