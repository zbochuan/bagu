import { describe, expect, it } from "vitest";
import { adaptHistory, adaptSessionDetail } from "@/app/api/_lib/adapters";
import { formatReviewInterval } from "@/components/lib/ui-types";
import type { FsrsRating } from "@/core/contracts";
import { setupHarness } from "./harness";

const options = { privacyPolicy: "local_only" as const, vimEnabled: false, cheatsheets: [] };

async function workspace() {
  const { app, clock, dbHandle } = await setupHarness();
  async function attempt(rating: FsrsRating | null, mode: "practice" | "learning" = "practice") {
    const { session } = await app.startSession({ cardId: "attention.self", mode });
    const sessionId = session.id;
    const evaluation = await app.evaluateSession({ sessionId, preferManual: true });
    const detail = await app.getSessionDetail(sessionId);
    clock.advanceMinutes(2);
    const preview = adaptSessionDetail(detail, options)!.fsrsPreview;
    await app.completeSession({ sessionId, rating, expectedSessionVersion: evaluation.session.version });
    return { sessionId, preview };
  }
  return { app, clock, dbHandle, attempt };
}

describe("review intervals", () => {
  it("keeps the original delay in both views after a later review changes the card schedule", async () => {
    const { app, clock, dbHandle, attempt } = await workspace();
    try {
      const first = await attempt("hard");
      expect(first.preview).toMatchObject({
        again: { intervalSeconds: 60 },
        hard: { intervalSeconds: 330 },
        good: { intervalSeconds: 600 },
      });
      expect(first.preview!.easy.scheduledDays).toBeGreaterThan(0);
      clock.advanceMinutes(20);
      const second = await attempt("easy");
      clock.advanceDays(40);

      const older = adaptSessionDetail(await app.getSessionDetail(first.sessionId), options)!;
      const newer = adaptSessionDetail(await app.getSessionDetail(second.sessionId), options)!;
      expect(older.fsrsPreview).toBeNull();
      expect(older.completionSummary).toMatchObject({
        priorReps: 0, priorIntervalSeconds: null, nextScheduledDays: 0, nextIntervalSeconds: 330, rating: "hard",
      });
      expect(newer.completionSummary).toMatchObject({
        priorScheduledDays: 0, priorIntervalSeconds: 330, nextIntervalSeconds: null, rating: "easy",
      });
      expect(newer.completionSummary!.nextScheduledDays).toBeGreaterThan(0);
      const history = adaptHistory(await app.getHistory());
      expect(history.sessions.find(row => row.session.id === first.sessionId)).toMatchObject({
        reviewLog: { rating: "hard" }, reviewIntervalSeconds: 330,
      });
    } finally {
      dbHandle.close();
    }
  });

  it("uses the review log timestamp and tolerates invalid legacy fields without inventing a delay", async () => {
    const { app, dbHandle, attempt } = await workspace();
    try {
      const { sessionId } = await attempt("again");
      const detail = await app.getSessionDetail(sessionId);
      const history = await app.getHistory();
      const log = detail.latestReviewLog!;
      const reviewedAt = "2026-12-28T23:58:30.000Z";
      const withDue = (due: unknown) => JSON.stringify({ due });
      const valid = withDue("2026-12-29T00:04:00.000Z");
      for (const [start, nextStateJson, seconds] of [
        [reviewedAt, valid, 330],
        ["nonsense", valid, null],
        [reviewedAt, "{", null],
        [reviewedAt, "null", null],
        [reviewedAt, "{}", null],
        [reviewedAt, withDue(1234), null],
        [reviewedAt, withDue("2026-12-28T23:52:00.000Z"), null],
        [reviewedAt, withDue("2026-12-30T23:59:00.000Z"), null],
      ] as const) {
        const latestReviewLog = { ...log, reviewedAt: start, priorStateJson: "{", nextStateJson };
        const summary = adaptSessionDetail({ ...detail, latestReviewLog }, options)!.completionSummary!;
        expect(summary).toMatchObject({
          priorReps: null, priorScheduledDays: null, priorIntervalSeconds: null,
          nextScheduledDays: 0, nextIntervalSeconds: seconds,
        });
        const row = adaptHistory({ ...history, reviewLogs: [latestReviewLog] }).sessions[0]!;
        expect(row.reviewIntervalSeconds).toBe(seconds);
      }
    } finally {
      dbHandle.close();
    }
  });

  it("omits saved intervals for unrated Practice and Learning", async () => {
    const { app, dbHandle, attempt } = await workspace();
    try {
      for (const mode of ["practice", "learning"] as const) {
        const { preview, sessionId } = await attempt(null, mode);
        expect(preview === null).toBe(mode === "learning");
        const detail = adaptSessionDetail(await app.getSessionDetail(sessionId), options)!;
        expect(detail.fsrsPreview).toBeNull();
        expect(detail.completionSummary).toMatchObject({
          nextIntervalSeconds: null, nextScheduledDays: null, rating: null,
        });
      }
      expect((await app.getHistory()).reviewLogs).toEqual([]);
    } finally {
      dbHandle.close();
    }
  });

  it("keeps the exact number of days on historical badges, even for multi-month intervals", () => {
    expect(formatReviewInterval(43, null, "days")).toBe("43d");
    expect(formatReviewInterval(365, null, "days")).toBe("365d");
    expect(formatReviewInterval(0, 330, "days")).toBe("5m30s");
    expect(formatReviewInterval(0, null, "days")).toBe("<1d");
  });

  it.each([
    [0, 30, "30s"], [0, 60, "1m"], [0, 330, "5m30s"], [0, 600, "10m"],
    [0, 3600, "1h"], [0, 5400, "1h30m"], [0, null, "<1d"], [0, -45, "<1d"],
    [1, null, "1d"], [6, 60, "6d"], [30, null, "1.0mo"], [365, null, "1.0y"],
  ] as const)("formats scheduled days %s and delay %s as %s", (days, seconds, label) => {
    expect(formatReviewInterval(days, seconds)).toBe(label);
  });
});
