import { describe, expect, it } from "vitest";
import type { StudyEntry } from "@/core/ports";
import { activityWindow, dayKey, groupActivity, pageForDate } from "@/components/command-center/activity-calendar";

describe("activity calendar", () => {
  it("uses local dates around midnight and keeps future cells outside the query", () => {
    const today = new Date(2025, 0, 1, 23, 59);
    const { start, end, days } = activityWindow(today, 0);
    expect(dayKey(today)).toBe("2025-01-01");
    expect(dayKey(new Date(2025, 0, 2, 0, 1))).toBe("2025-01-02");
    expect(days).toHaveLength(26 * 7);
    expect(start).toEqual(new Date(2024, 6, 7));
    expect(days[0]).toEqual(start);
    expect(days.at(-1)).toEqual(new Date(2025, 0, 4));
    expect(end).toEqual(new Date(2025, 0, 2));
    expect(today).toEqual(new Date(2025, 0, 1, 23, 59));
    expect(pageForDate(today, start)).toBe(0);
    expect(pageForDate(today, new Date(2024, 6, 6, 23, 59))).toBe(1);
    expect(pageForDate(today, new Date(2026, 0, 1))).toBe(0);
  });

  it.each([new Date(2024, 2, 10), new Date(2024, 10, 3)])(
    "keeps consecutive weeks at local midnight across clock changes near %s",
    (sunday) => {
      const today = new Date(2024, sunday.getMonth(), sunday.getDate() + 13, 17);
      const current = activityWindow(today, 0, 2);
      expect(current.start).toEqual(sunday);
      expect(current.days).toEqual(Array.from({ length: 14 }, (_, i) =>
        new Date(2024, sunday.getMonth(), sunday.getDate() + i)));
      expect(current.end).toEqual(new Date(2024, sunday.getMonth(), sunday.getDate() + 14));
      const previous = activityWindow(today, 1, 2);
      expect(previous.end).toEqual(current.start);
      expect(activityWindow(today, 2, 2).end).toEqual(previous.start);
      for (const day of current.days) expect(pageForDate(today, day, 2)).toBe(0);
      for (const day of previous.days) expect(pageForDate(today, day, 2)).toBe(1);
    },
  );

  it("starts a new column on Sunday and includes leap days", () => {
    const today = new Date(2024, 2, 3, 10);
    const { start, end, days } = activityWindow(today, 0, 1);
    expect(start).toEqual(new Date(2024, 2, 3));
    expect(end).toEqual(new Date(2024, 2, 4));
    expect(days.at(-1)).toEqual(new Date(2024, 2, 9));
    expect(pageForDate(today, new Date(2024, 1, 29), 1)).toBe(1);
    expect(activityWindow(today, 1, 1).days.map(dayKey)).toContain("2024-02-29");
  });

  it("groups by local completion day, newest first, keeping separate attempts at the same card", () => {
    const entry = (sessionId: string, endedAt: Date): StudyEntry => ({
      sessionId, endedAt: endedAt.toISOString(), cardId: "python", cardTitle: "Python", cardType: "syntax_drill",
      elapsedSeconds: 60, mode: "learning", independentPass: false, solutionExposed: false,
    });
    const start = new Date(2025, 0, 1);
    const end = new Date(2025, 0, 3);
    const first = entry("first", start);
    const last = entry("last", new Date(2025, 0, 1, 23, 59));
    const nextDay = entry("next", new Date(2025, 0, 2));
    const entries = Object.freeze([
      entry("before", new Date(start.getTime() - 1)), first, nextDay, last, { ...first }, entry("after", end),
    ]);
    const groups = groupActivity(entries, start, end);
    expect([...groups]).toEqual([["2025-01-02", [nextDay]], ["2025-01-01", [last, first]]]);
    expect(groupActivity([], start, end).size).toBe(0);
  });
});
